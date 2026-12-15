import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  checkoutTransfers,
  PERSONAL_CHECKOUT,
  TREASURY,
} from "../matching/checkout.ts";
import { InputError } from "../matching/model.ts";
import { Conflict, Denied, Store } from "../server/store.ts";
import type { Agreement } from "../server/store.ts";
import { scriptBytes, type FiberAsset } from "./assets.ts";
import { invoiceAllowsRouteHints, invoiceExpiry, normalizePubkey, verifyInvoice } from "./rpc.ts";
import type { Channel, FiberAdapter, Invoice, Wallet } from "./rpc.ts";
import { paymentHash } from "./observe.ts";

type Row = {
  agreement: string;
  leg: string;
  hash: string;
  secret: string | null;
  invoice: string | null;
  pubkey: string;
  state: string;
  expires: number;
  disclosed: number;
  verified: string | null;
};
type Run = "active" | "collecting" | "complete" | "cancelling" | "cancelled";
export type PayoutRouteCheck = {
  hash: string;
  expiresAt: string;
  acceptsHints: boolean | null;
  peerStatus: "ready" | "disconnected" | "no-channel" | "insufficient" | "unavailable" | "expired";
};

function readyReceivingChannel(channel: Channel, pubkey: string, asset: FiberAsset) {
  const script = channel.funding_udt_type_script;
  return normalizePubkey(channel.pubkey) === pubkey && channel.state.state_name === "ChannelReady" &&
    channel.enabled && (script ? scriptBytes(script) : null) === (asset.typeScript ? scriptBytes(asset.typeScript) : null);
}

function canForwardPayout(channel: Channel, quantity: number): channel is Channel & { channel_outpoint: string; tlc_expiry_delta: string } {
  return channel.tlc_fee_proportional_millionths === "0x0" &&
    !!channel.channel_outpoint && /^0x[0-9a-f]{72}$/i.test(channel.channel_outpoint) &&
    !!channel.tlc_expiry_delta && /^0x[0-9a-f]+$/i.test(channel.tlc_expiry_delta) &&
    BigInt(channel.local_balance) - BigInt(channel.offered_tlc_balance) >= BigInt(quantity);
}
const hashBytes = (bytes: Buffer | string) =>
  "0x" + createHash("sha256").update(bytes).digest("hex");
function invoiceReference(agreement: string, leg: string) {
  return "IF-" + hashBytes(agreement + "/" + leg).slice(2, 34);
}

export class PersonalPayments {
  private resumeCursor = 0;
  private readonly locks = new Map<string, Promise<unknown>>();
  private readonly store: Store;
  private readonly assets: FiberAsset[];
  private readonly treasury: Wallet | undefined;
  private readonly fiber: FiberAdapter;
  private readonly managedKeys: Set<string>;
  constructor(
    store: Store,
    assets: FiberAsset[],
    treasury: Wallet | undefined,
    fiber: FiberAdapter,
    managed: Wallet[] = [],
  ) {
    this.store = store;
    this.assets = assets;
    this.treasury = treasury;
    this.fiber = fiber;
    this.managedKeys = new Set(managed.map((w) => normalizePubkey(w.pubkey)));
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS checkout_runs(agreement TEXT PRIMARY KEY, state TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS checkout_invoices(agreement TEXT NOT NULL, leg TEXT NOT NULL,
        hash TEXT UNIQUE NOT NULL, secret TEXT, invoice TEXT, pubkey TEXT NOT NULL, state TEXT NOT NULL,
        expires INTEGER NOT NULL DEFAULT 0, disclosed INTEGER NOT NULL DEFAULT 0, verified TEXT,
        PRIMARY KEY(agreement,leg));
      CREATE TABLE IF NOT EXISTS checkout_retired(hash TEXT PRIMARY KEY, agreement TEXT NOT NULL, leg TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS checkout_replacements(agreement TEXT NOT NULL, leg TEXT NOT NULL, hash TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(agreement,leg,hash,actor));
      CREATE TABLE IF NOT EXISTS checkout_confirmations(agreement TEXT NOT NULL, actor TEXT NOT NULL, PRIMARY KEY(agreement,actor));
      CREATE INDEX IF NOT EXISTS verified_checkout_receipts ON checkout_invoices(verified DESC, hash)
        WHERE verified IS NOT NULL AND state IN ('paid','proven');
    `);
  }
  private agreement(id: string, actor?: string): Agreement {
    const row = this.store.db
      .prepare("SELECT record FROM deals WHERE id=?")
      .get(id);
    if (!row)
      throw new Conflict("Everyone must approve these terms before checkout.");
    const a = JSON.parse(String(row.record)) as Agreement;
    if (actor && !a.members.some((m) => m.actor === actor))
      throw new Denied("Only the participants can open this checkout.");
    if (a.fit.checkout !== PERSONAL_CHECKOUT)
      throw new Conflict(
        "Open the original agreement for its payment instructions.",
      );
    return a;
  }
  private legs(a: Agreement) {
    const members = new Map(a.members.map((m) => [m.id, m]));
    return checkoutTransfers(a.fit).flatMap((t) => {
      const asset = this.assets.find((v) => v.resource === t.resource);
      if (!asset) {
        if (this.store.isMonetary(t.resource))
          throw new Conflict(
            "The original payment asset must be configured to settle this Fit.",
          );
        return [];
      }
      const payer = members.get(t.from)!,
        receiver = members.get(t.to);
      return [
        {
          ...t,
          asset,
          payer: payer.actor,
          receiver: t.kind === "protocol-fee" ? TREASURY : receiver!.actor,
          payerName: payer.name,
          receiverName:
            t.kind === "protocol-fee" ? "I’m In If treasury" : receiver!.name,
          reference: invoiceReference(a.fit.id, t.key),
        },
      ];
    });
  }
  private row(id: string, key: string) {
    return this.store.db
      .prepare("SELECT * FROM checkout_invoices WHERE agreement=? AND leg=?")
      .get(id, key) as Row | undefined;
  }
  private state(id: string): Run {
    const row = this.store.db
      .prepare("SELECT state FROM checkout_runs WHERE agreement=?")
      .get(id);
    return row ? (row.state as Run) : "active";
  }
  private stateTo(id: string, state: Run) {
    this.store.db
      .prepare(
        "INSERT INTO checkout_runs VALUES(?,?) ON CONFLICT(agreement) DO UPDATE SET state=excluded.state",
      )
      .run(id, state);
  }
  private confirmations(id: string) {
    return this.store.db
      .prepare("SELECT actor FROM checkout_confirmations WHERE agreement=?")
      .all(id)
      .map((r) => String(r.actor));
  }
  private async exclusive<T>(id: string, work: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(id) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(work);
    this.locks.set(id, current);
    try {
      return await current;
    } finally {
      if (this.locks.get(id) === current) this.locks.delete(id);
    }
  }
  private node() {
    if (!this.treasury)
      throw new Conflict(
        "The testnet treasury is offline. Your funds stay in your wallet.",
      );
    return this.treasury;
  }
  private setObserved(row: Row, network: Invoice) {
    const treasury = this.node();
    const leg = this.legs(this.agreement(row.agreement)).find(
      (l) => l.key === row.leg,
    )!;
    verifyInvoice(
      network.invoice,
      {
        hash: row.hash,
        amount: leg.quantity,
        recipient: treasury,
        asset: leg.asset,
      },
      true,
    );
    const status = network.status;
    if (
      !status ||
      !["Open", "Received", "Paid", "Cancelled", "Expired"].includes(status)
    )
      throw new Conflict("Fiber has not returned a final fee status.");
    const mapped: Record<string, string> = {
      Open: "open",
      Received: "held",
      Paid: "paid",
      Cancelled: "cancelled",
      Expired: "expired",
    };
    this.store.db
      .prepare(
        "UPDATE checkout_invoices SET invoice=?, state=?, expires=?, verified=CASE WHEN ?='paid' THEN coalesce(verified,?) ELSE verified END WHERE hash=?",
      )
      .run(
        network.invoice_address ?? row.invoice,
        mapped[status],
        invoiceExpiry(network.invoice),
        mapped[status],
        new Date().toISOString(),
        row.hash,
      );
  }
  private async refreshHolds(a: Agreement) {
    for (const leg of this.legs(a).filter((l) => l.kind === "protocol-fee")) {
      const row = this.row(a.fit.id, leg.key);
      if (!row || ["paid", "cancelled", "expired"].includes(row.state))
        continue;
      const treasury = this.node();
      await this.fiber.check(treasury);
      const result = await this.fiber.invoice(treasury, row.hash);
      if (result) this.setObserved(row, result);
      else if (row.invoice)
        throw new Conflict(
          "The treasury could not recover the saved hold. Check again before paying.",
        );
    }
  }
  private holdsReady(a: Agreement) {
    return this.legs(a)
      .filter((l) => l.kind === "protocol-fee")
      .every((l) =>
        ["held", "paid"].includes(this.row(a.fit.id, l.key)?.state ?? ""),
      );
  }
  completed(id: string) {
    return this.state(id) === "complete";
  }
  isClosed(id: string) {
    const state = this.state(id);
    return state === "complete" || state === "cancelled";
  }
  payoutsProven(id: string) {
    const a = this.agreement(id);
    return this.legs(a)
      .filter((l) => l.kind === "payout")
      .every((l) => this.row(id, l.key)?.state === "proven");
  }
  private snapshotView(a: Agreement, actor: string, current: boolean) {
    const id = a.fit.id,
      state = this.state(id),
      confirmed = this.confirmations(id),
      held = current && this.holdsReady(a);
    const legs = this.legs(a).map((leg) => {
      const row = this.row(id, leg.key);
      const feeLeg = leg.kind === "protocol-fee";
      const payable = feeLeg
        ? state === "active" || state === "collecting"
        : state === "active" && held;
      const payableNow =
        !!row?.invoice &&
        leg.payer === actor &&
        current &&
        payable &&
        row.state === "open" &&
        row.expires > Date.now();
      const canShow = payableNow && (feeLeg || !!row?.disclosed);
      return {
        key: leg.key,
        kind: leg.kind,
        asset: leg.asset,
        amount: leg.quantity,
        from: leg.payerName,
        to: leg.receiverName,
        payer: leg.payer === actor,
        recipient: leg.receiver === actor,
        receivingNode: !feeLeg && leg.receiver === actor && row?.pubkey ? normalizePubkey(row.pubkey) : null,
        reference: leg.reference,
        state: row?.state ?? "waiting",
        hash: row?.hash ?? null,
        invoice: canShow ? row!.invoice : null,
        expiresAt: row?.expires ? new Date(row.expires).toISOString() : null,
        verifiedAt: row?.verified ?? null,
        payable: payableNow,
        disclosed: !!row?.disclosed,
        replacementApproved: row
          ? !!this.store.db
              .prepare(
                "SELECT 1 FROM checkout_replacements WHERE agreement=? AND leg=? AND hash=? AND actor=?",
              )
              .get(id, leg.key, row.hash, actor)
          : false,
      };
    });
    const payoutsComplete = this.payoutsProven(id);
    return {
      id,
      state,
      current,
      configured: !!this.treasury,
      legs,
      fee: a.fit.fee ?? null,
      holdsReady: held,
      payoutsComplete,
      confirmed: confirmed.includes(actor),
      confirmations: confirmed.length,
      participants: a.members.length,
      completed: state === "complete",
      canCancel: state === "active" && !this.anyPayoutDisclosed(id),
    };
  }
  async snapshot(actor: string, id: string) {
    return this.exclusive(id, async () => {
      const a = this.agreement(id, actor);
      let current = true;
      try {
        await this.refreshHolds(a);
      } catch {
        current = false;
      }
      return this.snapshotView(a, actor, current);
    });
  }
  private anyPayoutDisclosed(id: string) {
    return !!this.store.db
      .prepare(
        "SELECT 1 FROM checkout_invoices WHERE agreement=? AND secret IS NULL AND (disclosed=1 OR state='proven') LIMIT 1",
      )
      .get(id);
  }
  async prepareHold(actor: string, id: string, key: string) {
    return this.exclusive(id, async () => {
      const a = this.agreement(id, actor),
        leg = this.legs(a).find((l) => l.key === key);
      if (!leg || leg.kind !== "protocol-fee" || leg.payer !== actor)
        throw new Denied("Only this contributor can reserve their fee share.");
      if (!["active", "collecting"].includes(this.state(id)))
        throw new Conflict("This checkout is closed.");
      const treasury = this.node();
      await this.fiber.check(treasury);
      if (!this.fiber.hold)
        throw new Conflict("Fee reservations are unavailable.");
      let row = this.row(id, key);
      if (row) {
        const observed = await this.fiber.invoice(treasury, row.hash);
        if (observed) this.setObserved(row, observed);
        else if (row.invoice)
          throw new Conflict(
            "The earlier fee invoice is unconfirmed. Keep its reference.",
          );
        row = this.row(id, key)!;
        if (!["expired", "cancelled", "preparing"].includes(row.state)) return;
      }
      if (!row || row.state !== "preparing") {
        const bytes = randomBytes(32),
          hash = hashBytes(bytes);
        this.store.transaction(() => {
          if (row) {
            this.store.db
              .prepare("INSERT INTO checkout_retired VALUES(?,?,?)")
              .run(row.hash, id, key);
            this.store.db
              .prepare(
                "DELETE FROM checkout_invoices WHERE agreement=? AND leg=?",
              )
              .run(id, key);
          }
          this.store.db
            .prepare(
              "INSERT INTO checkout_invoices(agreement,leg,hash,secret,pubkey,state) VALUES(?,?,?,?,?,'preparing')",
            )
            .run(
              id,
              key,
              hash,
              "0x" + bytes.toString("hex"),
              normalizePubkey(treasury.pubkey),
            );
        });
        row = this.row(id, key)!;
      }
      // Persist the secret before RPC. A lost creation reply is recovered by the original hash.
      const created = await this.fiber.hold(
        treasury,
        row.hash,
        leg.quantity,
        leg.reference,
      );
      this.setObserved(row, { ...created, status: created.status ?? "Open" });
    });
  }
  async inspectPayoutRoute(actor: string, id: string, key: string, hash: string): Promise<PayoutRouteCheck> {
    return this.exclusive(id, async () => {
      const leg = this.legs(this.agreement(id, actor)).find(item => item.key === key);
      if (leg?.kind !== "payout" || (leg.payer !== actor && leg.receiver !== actor))
        throw new Denied("Only the payer and recipient can check this payout.");
      const row = this.row(id, key);
      if (this.state(id) !== "active" || !row?.invoice || row.state !== "open" || row.hash !== hash)
        throw new Conflict("This payout changed. Reopen the current payment record.");
      const result: PayoutRouteCheck = { hash, expiresAt: new Date(row.expires).toISOString(), acceptsHints: null, peerStatus: "unavailable" };
      if (row.expires <= Date.now()) return { ...result, peerStatus: "expired" };
      const peer = this.node();
      const parsed = await this.fiber.parse(peer, row.invoice).catch(() => null);
      if (!parsed) return result;
      const recipient = normalizePubkey(row.pubkey);
      if (!parsed.invoice.signature || invoiceExpiry(parsed.invoice) !== row.expires)
        throw new Conflict("The stored invoice could not be verified. Keep the original payment record.");
      verifyInvoice(parsed.invoice, { hash, amount: leg.quantity, asset: leg.asset, recipient: { ...peer, pubkey: recipient } }, true);
      result.acceptsHints = invoiceAllowsRouteHints(parsed.invoice);
      if (!this.fiber.channels || !this.fiber.isPeerConnected) return result;
      const network = await Promise.all([
        this.fiber.channels(peer), this.fiber.isPeerConnected(peer, recipient),
      ]).catch(() => null);
      if (row.expires <= Date.now()) return { ...result, peerStatus: "expired" };
      if (!network) return result;
      const [channels, connected] = network;
      const ready = channels.filter(c => readyReceivingChannel(c, recipient, leg.asset));
      if (!ready.length) result.peerStatus = "no-channel";
      else if (!connected) result.peerStatus = "disconnected";
      else result.peerStatus = ready.some(c => canForwardPayout(c, leg.quantity)) ? "ready" : "insufficient";
      return result;
    });
  }
  private async payoutRouteHint(row: Row, asset: FiberAsset, quantity: number) {
    const peer = this.node();
    const pubkey = normalizePubkey(row.pubkey);
    const channels = await this.fiber.channels?.(peer);
    for (const channel of channels ?? []) {
      if (!readyReceivingChannel(channel, pubkey, asset) || !canForwardPayout(channel, quantity)) continue;

      const parsed = await this.fiber.parse(peer, row.invoice!);
      // In v0.11 the signed minimum defaults to 24 hours when the attribute is absent.
      const expiry = parsed.invoice.data.attrs.find(attr => "final_htlc_minimum_expiry_delta" in attr)?.final_htlc_minimum_expiry_delta ?? "0x5265c00";
      if (typeof expiry !== "string" || !/^0x[0-9a-f]+$/i.test(expiry))
        throw new Conflict("Fiber could not read the signed invoice’s final expiry.");
      return {
        pubkey: peer.pubkey,
        recipient: pubkey,
        acceptsHints: invoiceAllowsRouteHints(parsed.invoice),
        finalExpiryDelta: expiry,
        channel_outpoint: channel.channel_outpoint,
        fee_rate: "0x0",
        tlc_expiry_delta: channel.tlc_expiry_delta,
      };
    }
    throw new Conflict("Fiber found no route, and our testnet peer has no ready zero-fee channel with enough balance toward this receiving wallet.");
  }

  async releaseInvoice(actor: string, id: string, key: string, reviewedHash: string, useRouteHint = false) {
    return this.exclusive(id, async () => {
      const agreement = this.agreement(id, actor),
        leg = this.legs(agreement).find((l) => l.key === key);
      if (!leg || leg.kind !== "payout" || leg.payer !== actor)
        throw new Denied("Only this payer can request the payment invoice.");
      if (this.state(id) !== "active")
        throw new Conflict("This checkout is closed.");
      await this.refreshHolds(agreement);
      const row = this.row(id, key);
      if (
        !this.holdsReady(agreement) ||
        !row?.invoice ||
        row.state !== "open" ||
        row.expires <= Date.now()
      )
        throw new Conflict(
          "Check the fee reservation and invoice expiry before paying.",
        );
      if (row.hash !== reviewedHash)
        throw new Conflict("The receiving invoice changed. Review the updated payment before continuing.");
      const routeHint = useRouteHint
        ? await this.payoutRouteHint(row, leg.asset, leg.quantity)
        : undefined;
      if (row.expires <= Date.now())
        throw new Conflict("The original payment invoice has expired.");
      this.store.db
        .prepare(
          "UPDATE checkout_invoices SET disclosed=1 WHERE agreement=? AND leg=?",
        )
        .run(id, key);
      const payment = this.snapshotView(agreement, actor, true).legs.find(
        (l) => l.key === key,
      )!;
      return { ...payment, routeHint };
    });
  }
  async agreeToReplace(actor: string, id: string, key: string, hash: string) {
    return this.exclusive(id, async () => {
      const a = this.agreement(id, actor),
        leg = this.legs(a).find((l) => l.key === key),
        row = this.row(id, key);
      if (
        !leg ||
        leg.kind !== "payout" ||
        (actor !== leg.payer && actor !== leg.receiver)
      )
        throw new Denied(
          "Only the original payer and recipient can replace their invoice.",
        );
      if (
        this.state(id) !== "active" ||
        !row ||
        row.hash !== hash ||
        !row.disclosed ||
        row.state !== "open" ||
        row.expires > Date.now()
      )
        throw new Conflict(
          "Only the original expired, unproven payout can be replaced.",
        );
      this.store.transaction(() => {
        this.store.db
          .prepare(
            "INSERT OR IGNORE INTO checkout_replacements VALUES(?,?,?,?)",
          )
          .run(id, key, hash, actor);
        const agreed = this.store.db
          .prepare(
            "SELECT count(*) AS n FROM checkout_replacements WHERE agreement=? AND leg=? AND hash=?",
          )
          .get(id, key, hash);
        if (Number(agreed?.n) !== 2) return;
        this.store.db
          .prepare("INSERT INTO checkout_retired VALUES(?,?,?)")
          .run(hash, id, key);
        this.store.db
          .prepare(
            "DELETE FROM checkout_invoices WHERE agreement=? AND leg=? AND hash=?",
          )
          .run(id, key, hash);
      });
    });
  }
  async registerInvoice(
    actor: string,
    id: string,
    key: string,
    encoded: string,
  ) {
    return this.exclusive(id, async () => {
      const a = this.agreement(id, actor),
        leg = this.legs(a).find((l) => l.key === key);
      if (!leg || leg.kind !== "payout" || leg.receiver !== actor)
        throw new Denied("Only the recipient can supply this invoice.");
      if (this.state(id) !== "active")
        throw new Conflict("This checkout is closed.");
      const existing = this.row(id, key);
      if (existing?.invoice === encoded) return;
      if (existing?.disclosed || existing?.state === "proven")
        throw new Conflict(
          "The payer already received this invoice. Reuse its payment hash.",
        );
      if (
        typeof encoded !== "string" ||
        !/^fibt[0-9a-z]+$/.test(encoded) ||
        encoded.length > 8192
      )
        throw new InputError("Enter a complete Fiber testnet invoice.");
      const treasury = this.node();
      await this.fiber.check(treasury);
      const parsed = await this.fiber.parse(treasury, encoded).catch(() => {
        throw new InputError(
          "This Fiber invoice could not be decoded. Check the complete invoice and try again.",
        );
      });
      const { invoice } = parsed,
        attrs = invoice.data.attrs;
      const memo = attrs.filter((v) => Object.hasOwn(v, "description")),
        payees = attrs.filter((v) => Object.hasOwn(v, "payee_public_key"));
      if (
        memo.length !== 1 ||
        memo[0].description !== leg.reference ||
        payees.length !== 1 ||
        !invoice.signature
      )
        throw new InputError(
          "Create a signed invoice with this checkout’s payment reference.",
        );
      const pubkey = normalizePubkey(String(payees[0].payee_public_key));
      if (
        !/^(02|03)[0-9a-f]{64}$/.test(pubkey) ||
        this.managedKeys.has(pubkey) ||
        pubkey === normalizePubkey(treasury.pubkey)
      )
        throw new InputError("Choose your own receiving Fiber wallet.");
      const hash = paymentHash(invoice.data.payment_hash);
      try {
        verifyInvoice(invoice, {
          hash,
          amount: leg.quantity,
          asset: leg.asset,
          recipient: { ...treasury, pubkey },
        });
      } catch {
        throw new InputError(
          "Use an unexpired testnet invoice for the exact amount, asset and SHA-256 reference shown.",
        );
      }
      this.store.transaction(() => {
        if (
          this.store.db
            .prepare(
              "SELECT 1 FROM checkout_retired WHERE hash=? UNION SELECT 1 FROM checkout_invoices WHERE hash=?",
            )
            .get(hash, hash)
        )
          throw new Conflict(
            "This invoice already belongs to a payment. Generate a new invoice.",
          );
        if (existing) {
          this.store.db
            .prepare("INSERT INTO checkout_retired VALUES(?,?,?)")
            .run(existing.hash, id, key);
          this.store.db
            .prepare(
              "DELETE FROM checkout_invoices WHERE agreement=? AND leg=?",
            )
            .run(id, key);
        }
        this.store.db
          .prepare(
            "INSERT INTO checkout_invoices(agreement,leg,hash,invoice,pubkey,state,expires) VALUES(?,?,?,?,?,'open',?)",
          )
          .run(id, key, hash, encoded, pubkey, invoiceExpiry(invoice));
      });
    });
  }
  async prove(
    actor: string,
    id: string,
    key: string,
    hash: string,
    proof: string,
  ) {
    return this.exclusive(id, async () => {
      const a = this.agreement(id, actor),
        leg = this.legs(a).find((l) => l.key === key),
        row = this.row(id, key);
      if (!leg || leg.payer !== actor || leg.kind !== "payout")
        throw new Denied("Only the payer can provide this payment proof.");
      if (
        !row ||
        !row.disclosed ||
        row.hash !== hash ||
        !/^0x[0-9a-f]{64}$/i.test(proof)
      )
        throw new InputError(
          "The proof must match the invoice in this checkout.",
        );
      const actual = createHash("sha256")
        .update(Buffer.from(proof.slice(2), "hex"))
        .digest();
      if (!timingSafeEqual(actual, Buffer.from(row.hash.slice(2), "hex")))
        throw new InputError("This proof does not match the payment hash.");
      if (row.state === "proven") return;
      this.store.db
        .prepare(
          "UPDATE checkout_invoices SET state='proven',verified=? WHERE hash=?",
        )
        .run(new Date().toISOString(), row.hash);
    });
  }
  async confirm(actor: string, id: string) {
    return this.exclusive(id, async () => {
      const a = this.agreement(id, actor),
        state = this.state(id);
      if (state === "complete") return;
      if (state === "cancelled" || state === "cancelling")
        throw new Conflict("This checkout is being cancelled or has already closed.");
      await this.refreshHolds(a);
      if (!this.payoutsProven(id) || !this.holdsReady(a))
        throw new Conflict(
          "Confirm after every payout has a proof and the fee is reserved.",
        );
      this.store.transaction(() => {
        this.store.db
          .prepare("INSERT OR IGNORE INTO checkout_confirmations VALUES(?,?)")
          .run(id, actor);
        if (this.confirmations(id).length === a.members.length)
          this.stateTo(id, "collecting");
      });
      if (this.state(id) === "collecting") await this.finish(a);
    });
  }
  private async finish(a: Agreement) {
    const id = a.fit.id;
    if (
      this.state(id) !== "collecting" ||
      this.confirmations(id).length !== a.members.length ||
      !this.payoutsProven(id)
    )
      throw new Conflict("The exchange is awaiting completion.");
    await this.refreshHolds(a);
    const feeLegs = this.legs(a).filter((l) => l.kind === "protocol-fee");
    if (!this.holdsReady(a))
      throw new Conflict(
        "The treasury hold needs attention. No additional payout is required.",
      );
    for (const leg of feeLegs) {
      const row = this.row(id, leg.key)!;
      if (row.state === "paid") continue;
      if (row.state !== "held" || !row.secret || !this.fiber.settleHold)
        throw new Conflict("The fee is awaiting a verified hold.");
      await this.fiber.settleHold(this.node(), row.hash, row.secret);
      const observed = await this.fiber.invoice(this.node(), row.hash);
      if (!observed)
        throw new Conflict("The treasury is confirming the original fee.");
      this.setObserved(row, observed);
    }
    if (feeLegs.every((l) => this.row(id, l.key)?.state === "paid"))
      this.stateTo(id, "complete");
  }
  async resume() {
    const rows = this.store.db
      .prepare(
        "SELECT rowid, agreement FROM checkout_runs WHERE state IN ('collecting','cancelling') AND rowid>? ORDER BY rowid LIMIT 50",
      )
      .all(this.resumeCursor);
    this.resumeCursor = rows.length === 50 ? Number(rows.at(-1)!.rowid) : 0;
    for (const row of rows) {
      const id = String(row.agreement);
      await this.exclusive(id, async () => {
        const state = this.state(id);
        if (state === "cancelling") await this.finishCancellation(this.agreement(id));
        if (state === "collecting") await this.finish(this.agreement(id));
      }).catch(() => {
        /* Same authorized hashes are retried on the next pass. */
      });
    }
  }
  async cancel(actor: string, id: string) {
    return this.exclusive(id, async () => {
      const a = this.agreement(id, actor),
        state = this.state(id);
      if (state === "cancelled") return;
      if (state !== "cancelling") {
        if (state !== "active" || this.anyPayoutDisclosed(id))
          throw new Conflict(
            "A payout may already be in flight. Keep the original invoices.",
          );
        // Persist the decision before touching Fiber. A restart must never reopen this checkout.
        this.stateTo(id, "cancelling");
      }
      await this.finishCancellation(a);
    });
  }
  private async finishCancellation(a: Agreement) {
    const id = a.fit.id;
    await this.refreshHolds(a);
    for (const leg of this.legs(a).filter((l) => l.kind === "protocol-fee")) {
      const row = this.row(id, leg.key);
      if (!row || ["cancelled", "expired"].includes(row.state)) continue;
      if (row.state === "paid" || !this.fiber.cancelHold)
        throw new Conflict("The original treasury receipt needs review.");
      if (row.state === "preparing" && !row.invoice) {
        // refreshHolds found no invoice on Fiber. No payer could have received it.
        this.store.db.prepare("UPDATE checkout_invoices SET state='cancelled' WHERE hash=?").run(row.hash);
        continue;
      }
      await this.fiber.cancelHold(this.node(), row.hash);
      const result = await this.fiber.invoice(this.node(), row.hash);
      if (!result || !["Cancelled", "Expired"].includes(result.status ?? ""))
        throw new Conflict("Fiber has not yet confirmed release of this hold.");
      this.setObserved(row, result);
    }
    this.stateTo(id, "cancelled");
  }
}
export type PersonalCheckoutView = Awaited<
  ReturnType<PersonalPayments["snapshot"]>
>;
