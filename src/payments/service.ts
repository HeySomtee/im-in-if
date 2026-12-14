import { PERSONAL_PREFIX } from "../matching/checkout.ts";
import {
  assetRegistry,
  nativeCkb,
  sameAsset,
  scriptBytes,
  type FiberAsset,
} from "./assets.ts";
import { createHash, randomBytes } from "node:crypto";
import { PersonalPayments } from "./personal.ts";
import { readFileSync } from "node:fs";
import type { Agreement } from "../server/store.ts";
import { Store, Conflict, Denied } from "../server/store.ts";
import {
  liveFiber,
  verifyInvoice,
  invoiceExpiry,
  normalizePubkey,
  TESTNET_CHAIN,
  FIBER_VERSION,
} from "./rpc.ts";
import type { FiberAdapter, Wallet } from "./rpc.ts";

export type Config = {
  wallets: Wallet[];
  protocolWallet: string;
  assets?: unknown[];
};
type State =
  | "expired"
  | "preparing"
  | "invoice_ready"
  | "sending"
  | "pending"
  | "unknown"
  | "failed"
  | "paid";
interface Binding {
  senderPubkey: string;
  recipientPubkey: string;
  chain: string;
  version: string;
}
interface Attempt extends Binding {
  asset?: FiberAsset;
  expiresAt?: string;
  sentAt: string | null;
  senderStatus: string | null;
  recipientStatus: string | null;
  routingFee: string | null;
  id: string;
  agreement: string;
  amount: number;
  from: string;
  to: string;
  kind: "payout" | "protocol-fee";
  hash: string;
  preimage: string;
  invoice: string | null;
  state: State;
  updatedAt: string;
  confirmedAt: string | null;
  error: string | null;
}
interface Leg {
  asset: FiberAsset;
  fromIf: string;
  toIf: string;
  id: string;
  agreement: string;
  amount: number;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  kind: "payout" | "protocol-fee";
}
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function readFiberConfig(path: string): Config | null {
  try {
    const config = JSON.parse(readFileSync(path, "utf8")) as Config;
    if (
      !Array.isArray(config.wallets) ||
      !config.wallets.length ||
      new Set(config.wallets.map((w) => w.id)).size !== config.wallets.length ||
      !config.wallets.some((w) => w.id === config.protocolWallet)
    )
      throw Error("Invalid Fiber config.");
    for (const wallet of config.wallets) {
      const url = new URL(wallet.endpoint);
      if (
        !/^[a-z0-9-]+$/.test(wallet.id) ||
        !/^(0x)?[0-9a-f]{66}$/i.test(wallet.pubkey) ||
        url.protocol !== "http:" ||
        !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
        (wallet.id !== config.protocolWallet &&
          !/^[0-9a-f]{64}$/.test(wallet.pairingHash ?? ""))
      )
        throw Error("Invalid Fiber wallet.");
    }
    validateIdentities(config);
    assetRegistry(config.assets);
    return config;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
function validateIdentities(config: Config) {
  const keys = config.wallets.map((w) => normalizePubkey(w.pubkey));
  const endpoints = config.wallets.map((w) => {
    const u = new URL(w.endpoint);
    if (u.username || u.password || u.search || u.hash)
      throw Error("Invalid Fiber endpoint.");
    return "loopback:" + (u.port || "80") + u.pathname.replace(/\/$/, "");
  });
  if (
    new Set(keys).size !== keys.length ||
    new Set(endpoints).size !== endpoints.length
  )
    throw Error("Fiber wallets must use distinct nodes and endpoints.");
}
function binding(sender: Wallet, recipient: Wallet): Binding {
  return {
    senderPubkey: normalizePubkey(sender.pubkey),
    recipientPubkey: normalizePubkey(recipient.pubkey),
    chain: TESTNET_CHAIN,
    version: FIBER_VERSION,
  };
}
function assertBinding(a: Attempt, sender: Wallet, recipient: Wallet) {
  const expected = binding(sender, recipient);
  if (
    (Object.keys(expected) as (keyof Binding)[]).some(
      (key) => a[key] !== expected[key],
    )
  )
    throw new Conflict(
      "The configured node identities changed. Restore the original payment nodes before continuing.",
    );
}
export class FiberService {
  private locks = new Map<string, Promise<unknown>>();
  private store: Store;
  private config: Config | null;
  private adapter: FiberAdapter;
  readonly assets: FiberAsset[];
  readonly personal: PersonalPayments;
  constructor(
    store: Store,
    config: Config | null,
    adapter: FiberAdapter = liveFiber,
  ) {
    if (config) validateIdentities(config);
    this.store = store;
    this.config = config;
    this.adapter = adapter;
    this.assets = assetRegistry(config?.assets);
    this.personal = new PersonalPayments(store,this.assets,config?.wallets.find(w=>w.id===config.protocolWallet),adapter,config?.wallets);
    this.store.configureAssets(
      this.assets.map((a) => a.resource),
      this.assets.filter((a) => a.typeScript).map((a) => a.symbol),
    );
    store.db
      .exec(`CREATE TABLE IF NOT EXISTS fiber_wallets(actor TEXT PRIMARY KEY,wallet TEXT UNIQUE NOT NULL);
      CREATE TABLE IF NOT EXISTS fiber_attempts(id TEXT PRIMARY KEY,record TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS fiber_invoice_history(hash TEXT PRIMARY KEY,leg TEXT NOT NULL,record TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS handovers(agreement TEXT,actor TEXT,PRIMARY KEY(agreement,actor));`);
  }
  private agreement(actor: string, id: string): Agreement {
    const row = this.store.db
      .prepare("SELECT record FROM deals WHERE id=?")
      .get(id);
    if (!row) throw new Conflict("This Fit is not unanimously approved.");
    const agreement = JSON.parse(String(row.record)) as Agreement;
    if (!agreement.members.some((o) => o.actor === actor))
      throw new Denied("Only participants can manage this agreement.");
    if (agreement.fit.checkout) throw new Conflict("Use your own Fiber wallet for this checkout. Demo nodes cannot pay it.");
    return agreement;
  }
  private wallet(actor: string): Wallet | undefined {
    const id =
      actor === "protocol"
        ? this.config?.protocolWallet
        : this.store.db
            .prepare("SELECT wallet FROM fiber_wallets WHERE actor=?")
            .get(actor)?.wallet;
    return this.config?.wallets.find((w) => w.id === id);
  }
  capabilities() {
    return {
      network: "CKB testnet",
      configured: !!this.config,
      assets: this.assets,
      missing: ["USDT", "USDC", "CWBTC"].filter(
        (symbol) => !this.assets.some((a) => a.symbol === symbol),
      ),
      custody: "participant-funded",
      archiveCustody: "operator-funded testnet rehearsal",
      atomic: false,
    };
  }
  async checkRoute(
    from: string,
    to: string,
    amount: number,
    asset: FiberAsset,
  ) {
    const sender = this.wallet(from),
      recipient = this.wallet(to);
    if (!sender || !recipient)
      throw new Conflict("Both participants must pair a Fiber node.");
    if (!this.assets.some((a) => sameAsset(a, asset)))
      throw new Conflict("This exact asset is not configured.");
    if (!this.adapter.route)
      throw new Conflict("Route checks are unavailable.");
    try {
      await Promise.all([
        this.adapter.check(sender),
        this.adapter.check(recipient),
      ]);
      await this.adapter.route(sender, recipient, amount, asset);
    } catch {
      throw new Conflict(
        "A zero-fee route is unavailable for this exact asset and amount. Check paired nodes and channel liquidity, then retry. No payment was sent.",
      );
    }
    return {
      checkedAt: new Date().toISOString(),
      asset: asset.resource,
      amount,
      routingFee: "0",
      reserved: false,
    };
  }
  async liquidity(actor: string) {
    const wallet = this.wallet(actor);
    if (!wallet)
      return {
        paired: false,
        channels: [],
        checkedAt: new Date().toISOString(),
      };
    if (!this.adapter.channels)
      throw new Conflict("Channel inspection is unavailable.");
    await this.adapter.check(wallet);
    const channels = await this.adapter.channels(wallet);
    return {
      paired: true,
      checkedAt: new Date().toISOString(),
      channels: channels.map((c) => {
        const asset = c.funding_udt_type_script
          ? this.assets.find(
              (a) =>
                a.typeScript &&
                scriptBytes(a.typeScript) ===
                  scriptBytes(c.funding_udt_type_script!),
            )
          : nativeCkb;
        return {
          id: c.channel_id,
          asset: asset ?? null,
          state: c.state.state_name,
          enabled: c.enabled,
          local: c.local_balance,
          remote: c.remote_balance,
          pending: c.offered_tlc_balance,
        };
      }),
    };
  }
  pair(actor: string, walletId: string, code: string) {
    const wallet = this.config?.wallets.find(
      (w) => w.id === walletId && w.id !== this.config?.protocolWallet,
    );
    if (!wallet || digest(code) !== wallet.pairingHash)
      throw new Denied("The wallet pairing code is not valid.");
    const existing = this.store.db
      .prepare(
        "SELECT actor,wallet FROM fiber_wallets WHERE actor=? OR wallet=?",
      )
      .all(actor, walletId);
    if (
      existing.length &&
      !existing.every((row) => row.actor === actor && row.wallet === walletId)
    )
      throw new Conflict("This wallet or browser is already paired.");
    this.store.db
      .prepare("INSERT OR IGNORE INTO fiber_wallets VALUES(?,?)")
      .run(actor, walletId);
  }
  private legs(agreement: Agreement): Leg[] {
    const name = (id: string) => agreement.members.find((o) => o.id === id)!;
    const legs: Leg[] = agreement.fit.transfers.flatMap((t, i) =>
      !this.assets.some((a) => a.resource === t.resource) &&
      !this.attempt(digest(agreement.fit.id + ":payout:" + i))?.asset
        ? []
        : [
            {
              id: digest(agreement.fit.id + ":payout:" + i),
              agreement: agreement.fit.id,
              kind: "payout",
              fromIf: t.from,
              toIf: t.to,
              amount: t.quantity,
              asset:
                this.attempt(digest(agreement.fit.id + ":payout:" + i))
                  ?.asset ??
                this.assets.find((a) => a.resource === t.resource)!,
              from: name(t.from).actor,
              to: name(t.to).actor,
              fromName: name(t.from).name,
              toName: name(t.to).name,
            },
          ],
    );
    const fee = agreement.fit.fee;
    if (fee)
      legs.push({
        id: digest(agreement.fit.id + ":fee"),
        agreement: agreement.fit.id,
        kind: "protocol-fee",
        fromIf: fee.recipient,
        toIf: "protocol-treasury",
        amount: fee.amount,
        asset: nativeCkb,
        from: name(fee.recipient).actor,
        to: "protocol",
        fromName: name(fee.recipient).name,
        toName: "I’m In If protocol",
      });
    return legs;
  }
  private attempt(id: string): Attempt | null {
    const row = this.store.db
      .prepare("SELECT record FROM fiber_attempts WHERE id=?")
      .get(id);
    return row ? (JSON.parse(String(row.record)) as Attempt) : null;
  }
  private save(attempt: Attempt) {
    attempt.updatedAt = new Date().toISOString();
    this.store.db
      .prepare(
        "INSERT INTO fiber_attempts VALUES(?,?) ON CONFLICT(id) DO UPDATE SET record=excluded.record",
      )
      .run(attempt.id, JSON.stringify(attempt));
  }
  private async exclusive<T>(id: string, work: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(id) ?? Promise.resolve();
    const promise = previous.catch(() => {}).then(work);
    this.locks.set(id, promise);
    try {
      return await promise;
    } finally {
      if (this.locks.get(id) === promise) this.locks.delete(id);
    }
  }

  private handovers(id: string): string[] {
    return this.store.db
      .prepare("SELECT actor FROM handovers WHERE agreement=?")
      .all(id)
      .map((r) => String(r.actor));
  }
  private paymentsComplete(agreement: Agreement) {
    if (
      agreement.fit.transfers.some(
        (t) =>
          this.store.isMonetary(t.resource) &&
          !this.assets.some((a) => a.resource === t.resource) &&
          !this.legs(agreement).some((l) => l.asset.resource === t.resource),
      )
    )
      return false;
    return this.legs(agreement)
      .filter((l) => l.kind === "payout")
      .every((l) => this.attempt(l.id)?.state === "paid");
  }
  private finishedAgreement(agreement: Agreement, confirmed: string[], legs: Leg[]) {
    return confirmed.length === agreement.members.length && this.paymentsComplete(agreement)
      && (!agreement.fit.fee || legs.filter(leg => leg.kind === "protocol-fee").every(leg => this.attempt(leg.id)?.state === "paid"));
  }
  isArchived(actor: string, id: string) {
    if (id.startsWith(PERSONAL_PREFIX)) return this.personal.isClosed(id);
    const agreement = this.agreement(actor, id);
    return this.finishedAgreement(agreement, this.handovers(id), this.legs(agreement));
  }
  private cashPaid(agreement: Agreement) {
    const legs = this.legs(agreement).filter((l) => l.kind === "payout");
    return (
      legs.length > 0 && legs.every((l) => this.attempt(l.id)?.state === "paid")
    );
  }
  private feeReady(agreement: Agreement) {
    return (
      this.cashPaid(agreement) &&
      this.paymentsComplete(agreement) &&
      this.handovers(agreement.fit.id).length === agreement.members.length
    );
  }
  confirmHandover(actor: string, id: string) {
    const agreement = this.agreement(actor, id);
    if (!this.paymentsComplete(agreement))
      throw new Conflict(
        "Verify every supported asset payout before confirming completion.",
      );
    this.store.db
      .prepare("INSERT OR IGNORE INTO handovers VALUES(?,?)")
      .run(id, actor);
  }
  private async observe(attempt: Attempt) {
    if (attempt.state === "paid" || !attempt.invoice) return;
    const sender = this.wallet(attempt.from),
      recipient = this.wallet(attempt.to);
    if (!sender || !recipient) return;
    try {
      assertBinding(attempt, sender, recipient);
      await Promise.all([
        this.adapter.check(sender),
        this.adapter.check(recipient),
      ]);
      const [sent, received] = await Promise.all([
        this.adapter.payment(sender, attempt.hash),
        this.adapter.invoice(recipient, attempt.hash),
      ]);
      if (!received) throw Error("The recipient cannot locate this invoice.");
      verifyInvoice(
        received.invoice,
        {
          hash: attempt.hash,
          amount: attempt.amount,
          recipient,
          asset: attempt.asset ?? nativeCkb,
        },
        true,
      );
      if (sent && sent.payment_hash.toLowerCase() !== attempt.hash)
        throw Error("The sender returned a different payment.");
      attempt.expiresAt = new Date(
        invoiceExpiry(received.invoice),
      ).toISOString();
      attempt.senderStatus = sent?.status ?? null;
      attempt.recipientStatus = received.status ?? null;
      attempt.routingFee = sent?.fee ?? null;
      if (
        sent?.status === "Success" &&
        (!/^0x[0-9a-f]+$/i.test(sent.fee) || BigInt(sent.fee) !== 0n)
      )
        throw Error("Routing fee exceeds the authorized allowance.");
      if (sent?.status === "Success" && received.status === "Paid") {
        attempt.state = "paid";
        attempt.confirmedAt = new Date().toISOString();
        attempt.error = null;
      } else if (
        sent?.status === "Failed" &&
        received.status !== "Paid" &&
        received.status !== "Received"
      ) {
        attempt.state = "failed";
        attempt.error =
          "The route failed. Check the node and retry this same invoice.";
      } else if (
        sent?.status === "Created" ||
        sent?.status === "Inflight" ||
        received.status === "Received"
      ) {
        attempt.state = "pending";
        attempt.error = null;
      } else if (
        !sent &&
        attempt.sentAt === null &&
        (received.status === "Expired" || received.status === "Open") &&
        invoiceExpiry(received.invoice) <= Date.now()
      ) {
        attempt.state = "expired";
        attempt.error =
          "This unsent invoice expired. The recipient can renew it after both nodes confirm it was never sent.";
      } else if (
        !sent &&
        received.status === "Open" &&
        attempt.sentAt === null
      ) {
        attempt.state = "invoice_ready";
        attempt.error = null;
      } else {
        attempt.state = "unknown";
        attempt.error =
          "Outcome is not confirmed. Check status before attempting another payment.";
      }
      this.save(attempt);
    } catch {
      attempt.state = "unknown";
      attempt.error =
        "Could not verify the bound nodes, invoice and zero routing fee. No new payment was sent.";
      this.save(attempt);
    }
  }
  async snapshot(actor: string, id?: string) {
    const wallet = this.wallet(actor);
    const base = {
      configured: !!this.config,
      network: "CKB testnet",
      wallet: wallet ? { id: wallet.id, label: wallet.label } : null,
      wallets:
        this.config?.wallets
          .filter((w) => w.id !== this.config?.protocolWallet)
          .map((w) => ({ id: w.id, label: w.label })) ?? [],
    };
    if (!id) return { ...base, agreement: null };
    const agreement = this.agreement(actor, id),
      legs = this.legs(agreement);
    await Promise.all(
      legs.map((leg) =>
        this.locks.has(leg.id)
          ? Promise.resolve()
          : this.exclusive(leg.id, async () => {
              const a = this.attempt(leg.id);
              if (a) await this.observe(a);
            }),
      ),
    );
    const confirmed = this.handovers(id),
      cashPaid = this.cashPaid(agreement),
      feeReady = this.feeReady(agreement);
    return {
      ...base,
      agreement: {
        id,
        cashPaid,
        paymentsComplete: this.paymentsComplete(agreement),
        completed: this.finishedAgreement(agreement, confirmed, legs),
        unsupportedAssets: agreement.fit.transfers
          .filter(
            (t) =>
              this.store.isMonetary(t.resource) &&
              !legs.some((l) => l.asset.resource === t.resource),
          )
          .map((t) => t.resource),
        handovers: confirmed.length,
        parties: agreement.members.length,
        handoverConfirmed: confirmed.includes(actor),
        feeReady,
        legs: legs.map((leg) => {
          const a = this.attempt(leg.id),
            ready = leg.kind === "payout" || feeReady;
          return {
            ...leg,
            senderPubkey:
              a?.senderPubkey ?? this.wallet(leg.from)?.pubkey ?? null,
            recipientPubkey:
              a?.recipientPubkey ?? this.wallet(leg.to)?.pubkey ?? null,
            recipientWallet: this.wallet(leg.to)?.label ?? null,
            senderStatus: a?.senderStatus ?? null,
            recipientStatus: a?.recipientStatus ?? null,
            routingFee: a?.routingFee ?? null,
            state: a?.state ?? "not_started",
            hash: a?.hash ?? null,
            invoice: a?.invoice ?? null,
            confirmedAt: a?.confirmedAt ?? null,
            error: a?.error ?? null,
            ready,
            walletsReady: !!this.wallet(leg.from) && !!this.wallet(leg.to),
            canInvoice:
              ready &&
              (leg.to === actor ||
                (leg.kind === "protocol-fee" && leg.from === actor)),
            canPay: ready && leg.from === actor,
            expiresAt: a?.expiresAt ?? null,
            canRenew:
              ready &&
              a?.state === "expired" &&
              a.sentAt === null &&
              (leg.to === actor ||
                (leg.kind === "protocol-fee" && leg.from === actor)),
            previousInvoices: this.store.db
              .prepare(
                "SELECT hash,json_extract(record,'$.expiresAt') expiredAt FROM fiber_invoice_history WHERE leg=? ORDER BY rowid",
              )
              .all(leg.id)
              .map((row) => ({
                hash: String(row.hash),
                expiredAt: String(row.expiredAt),
              })),
            maxRoutingFee: 0,
          };
        }),
      },
    };
  }
  private leg(actor: string, agreementId: string, id: string) {
    const agreement = this.agreement(actor, agreementId),
      leg = this.legs(agreement).find((l) => l.id === id);
    if (!leg)
      throw new Conflict("This payment is not part of the approved Fit.");
    if (leg.kind === "protocol-fee" && !this.feeReady(agreement))
      throw new Conflict(
        "No fee is collected until every supported payout and participant completion is confirmed.",
      );
    const sender = this.wallet(leg.from),
      recipient = this.wallet(leg.to);
    if (!sender || !recipient)
      throw new Conflict("Both parties must pair their testnet wallets first.");
    if (!this.assets.some((asset) => sameAsset(asset, leg.asset)))
      throw new Conflict(
        "Restore the original asset configuration before sending this payment.",
      );
    return { leg, sender, recipient };
  }
  async renew(
    actor: string,
    agreementId: string,
    id: string,
    previousHash: string,
  ) {
    await this.exclusive(id, async () => {
      const { leg, sender, recipient } = this.leg(actor, agreementId, id);
      if (
        actor !== leg.to &&
        !(leg.kind === "protocol-fee" && actor === leg.from)
      )
        throw new Denied("Only the invoice recipient can renew this payment.");
      const a = this.attempt(id);
      if (a?.hash !== previousHash) {
        if (
          this.store.db
            .prepare(
              "SELECT hash FROM fiber_invoice_history WHERE hash=? AND leg=?",
            )
            .get(previousHash, id)
        )
          return;
        throw new Conflict("The invoice changed. Refresh before renewing.");
      }
      if (a.sentAt !== null || !a.invoice)
        throw new Conflict(
          "A previously sent or uncertain invoice cannot be replaced.",
        );
      assertBinding(a, sender, recipient);
      await Promise.all([
        this.adapter.check(sender),
        this.adapter.check(recipient),
      ]);
      const [sent, received] = await Promise.all([
        this.adapter.payment(sender, a.hash),
        this.adapter.invoice(recipient, a.hash),
      ]);
      if (
        sent ||
        !received ||
        !["Open", "Expired"].includes(received.status ?? "")
      )
        throw new Conflict(
          "Both nodes must confirm the invoice was never sent before renewal.",
        );
      verifyInvoice(
        received.invoice,
        { hash: a.hash, amount: a.amount, recipient, asset: leg.asset },
        true,
      );
      if (invoiceExpiry(received.invoice) > Date.now())
        throw new Conflict(
          "This invoice is still valid. Keep its existing payment reference.",
        );
      a.expiresAt = new Date(invoiceExpiry(received.invoice)).toISOString();
      const preimage = randomBytes(32);
      this.store.transaction(() => {
        this.store.db
          .prepare("INSERT INTO fiber_invoice_history VALUES(?,?,?)")
          .run(a.hash, id, JSON.stringify(a));
        this.save({
          ...a,
          hash: "0x" + createHash("sha256").update(preimage).digest("hex"),
          preimage: "0x" + preimage.toString("hex"),
          invoice: null,
          state: "preparing",
          expiresAt: undefined,
          senderStatus: null,
          recipientStatus: null,
          routingFee: null,
          confirmedAt: null,
          error: null,
        });
      });
    });
    await this.prepare(actor, agreementId, id);
  }
  async readiness(actor: string, agreementId: string, id: string) {
    const { leg } = this.leg(actor, agreementId, id);
    return this.checkRoute(leg.from, leg.to, leg.amount, leg.asset);
  }
  async prepare(actor: string, agreementId: string, id: string) {
    return this.exclusive(id, async () => {
      const { leg, sender, recipient } = this.leg(actor, agreementId, id);
      if (
        actor !== leg.to &&
        !(leg.kind === "protocol-fee" && actor === leg.from)
      )
        throw new Denied("Only the recipient can create this payout invoice.");
      await Promise.all([
        this.adapter.check(sender),
        this.adapter.check(recipient),
      ]);
      let a = this.attempt(id);
      if (a) assertBinding(a, sender, recipient);
      if (a?.invoice) {
        await this.observe(a);
        return;
      }
      if (!a) {
        const preimage = randomBytes(32);
        a = {
          ...leg,
          ...binding(sender, recipient),
          sentAt: null,
          senderStatus: null,
          recipientStatus: null,
          routingFee: null,
          hash: "0x" + createHash("sha256").update(preimage).digest("hex"),
          preimage: "0x" + preimage.toString("hex"),
          invoice: null,
          state: "preparing",
          updatedAt: "",
          confirmedAt: null,
          error: null,
        };
        this.save(a);
      }
      try {
        const invoice =
          (await this.adapter.invoice(recipient, a.hash)) ??
          (await this.adapter.create(
            recipient,
            a.preimage,
            a.amount,
            `I’m In If ${leg.kind} ${leg.id}`,
            leg.asset,
          ));
        verifyInvoice(
          invoice.invoice,
          {
            hash: a.hash,
            amount: a.amount,
            recipient,
            asset: leg.asset,
          },
          true,
        );
        const parsed = await this.adapter.parse(
          sender,
          invoice.invoice_address,
        );
        verifyInvoice(
          parsed.invoice,
          {
            hash: a.hash,
            amount: a.amount,
            recipient,
            asset: leg.asset,
          },
          true,
        );
        a.expiresAt = new Date(invoiceExpiry(invoice.invoice)).toISOString();
        a.invoice = invoice.invoice_address;
        a.state = "invoice_ready";
        a.error = null;
        this.save(a);
        await this.observe(a);
      } catch {
        a.error =
          "Could not prepare the bound invoice. Retry preparation to recover this same payment hash.";
        this.save(a);
        throw new Conflict(a.error);
      }
    });
  }
  async authorize(
    actor: string,
    agreementId: string,
    id: string,
    amount: number,
    hash: string,
  ) {
    return this.exclusive(id, async () => {
      const { leg, sender, recipient } = this.leg(actor, agreementId, id);
      if (actor !== leg.from)
        throw new Denied("Only the payer can authorize this payment.");
      const a = this.attempt(id);
      if (!a?.invoice || amount !== a.amount || hash !== a.hash)
        throw new Conflict(
          "Review the exact invoice and amount before authorizing.",
        );
      assertBinding(a, sender, recipient);
      await this.observe(a);
      if (a.state === "paid" || a.state === "pending") return;
      if (a.state !== "invoice_ready" && a.state !== "failed")
        throw new Conflict(
          "The previous outcome is uncertain. Check status; do not send a duplicate.",
        );
      await Promise.all([
        this.adapter.check(sender),
        this.adapter.check(recipient),
      ]);
      const invoice = await this.adapter.invoice(recipient, a.hash);
      if (!invoice || invoice.status !== "Open")
        throw new Conflict(
          "The invoice is no longer open. Check the payment status.",
        );
      verifyInvoice(invoice.invoice, {
        hash: a.hash,
        amount: a.amount,
        recipient,
        asset: leg.asset,
      });
      if (this.adapter.route)
        await this.checkRoute(leg.from, leg.to, a.amount, leg.asset);
      a.state = "sending";
      a.sentAt = new Date().toISOString();
      a.error = null;
      this.save(a);
      try {
        const sent = await this.adapter.send(sender, a.invoice, 0);
        if (sent.payment_hash.toLowerCase() !== a.hash)
          throw Error("Unexpected payment hash.");
        a.state = "pending";
        this.save(a);
        await this.observe(a);
      } catch {
        a.state = "unknown";
        a.error =
          "The send outcome is uncertain. Check status before retrying.";
        this.save(a);
        await this.observe(a);
      }
    });
  }
}
export type FiberSnapshot = Awaited<ReturnType<FiberService["snapshot"]>>;
