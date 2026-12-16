import { createHash, randomBytes } from "node:crypto";
import { field, InputError } from "../matching/model.ts";
import { SHANNONS_PER_CKB } from "../matching/fee.ts";
import { nativeCkb, sameAsset, type FiberAsset } from "../payments/assets.ts";
import { Conflict, Denied, NotFound, Store } from "../server/store.ts";
import type { Providers, ProviderQuote, Inventory } from "./providers.ts";
import { PRICE_ASSETS, type PriceAsset } from "./prices.ts";
import {
  orderInvoiceReference,
  roleAmounts,
  type HeldOrderView,
  type OrderReceipt,
  type OrderRole,
  type OrderStatus,
  type OrderTerms,
} from "./held-order-types.ts";
import { validNode, type BoundOrderInvoice, type OrderRail } from "../payments/order-rail.ts";

const WINDOW_MS = 30 * 60_000;
type Input = Record<string, unknown>;
type StoredQuote = ProviderQuote & { feePolicy?: string; feeAmount?: number };
type RoleInvoice = {
  id: string;
  role: OrderRole;
  kind: "deposit" | "refund" | "payout";
  asset: string;
  amount: string;
  hash: string;
  status: OrderReceipt["status"];
  verifiedAt: string | null;
  binding: string | null;
  secret: string | null;
  attempted: number;
};
export type HeldOrderRecord = {
  id: string;
  version: string;
  customer: string;
  provider: string;
  providerId: string;
  terms: OrderTerms;
  deadline: number;
  status: OrderStatus;
  pricing: "market" | "fixed";
  minimum: string;
  feeCap: number;
  revision: number;
  acceptedVersion: string | null;
  acceptedAt: string | null;
  stopReason: string | null;
};
type Stored = Omit<HeldOrderRecord, "terms"> & { terms: string };
const final = (state: OrderStatus) => state === "complete" || state === "cancelled" || state === "expired";
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

/** Per-order SQLite records contain immutable amounts and actor identities. Each authorization belongs to exactly one role. */
export class HeldCurrencyOrders {
  readonly store: Store;
  readonly providers: Providers;
  readonly assets: readonly FiberAsset[];
  private readonly clock: () => number;
  private readonly rail: OrderRail | null;
  private readonly runs = new Map<string, Promise<void>>();
  constructor(
    store: Store,
    providers: Providers,
    assets: readonly FiberAsset[],
    rail: OrderRail | null = null,
    clock = Date.now,
  ) {
    this.store = store;
    this.providers = providers;
    this.assets = assets;
    this.rail = rail;
    this.clock = clock;
    store.db.exec(`
      CREATE TABLE IF NOT EXISTS currency_held_orders(
        id TEXT PRIMARY KEY REFERENCES provider_quotes(id),version TEXT NOT NULL,customer TEXT NOT NULL,provider TEXT NOT NULL,
        providerId TEXT NOT NULL,terms TEXT NOT NULL,deadline INTEGER NOT NULL,status TEXT NOT NULL,stopReason TEXT,
        pricing TEXT NOT NULL,minimum TEXT NOT NULL,feeCap INTEGER NOT NULL,revision INTEGER NOT NULL,acceptedVersion TEXT,acceptedAt TEXT);
      CREATE INDEX IF NOT EXISTS currency_order_work ON currency_held_orders(status,deadline);
      CREATE TABLE IF NOT EXISTS currency_order_approvals(
        id TEXT NOT NULL REFERENCES currency_held_orders(id),role TEXT NOT NULL,version TEXT NOT NULL,node TEXT NOT NULL,
        approvedAt TEXT NOT NULL,PRIMARY KEY(id,role));
      CREATE TABLE IF NOT EXISTS currency_order_receipts(
        id TEXT NOT NULL REFERENCES currency_held_orders(id),role TEXT NOT NULL,kind TEXT NOT NULL,asset TEXT NOT NULL,amount TEXT NOT NULL,
        hash TEXT NOT NULL UNIQUE,status TEXT NOT NULL,verifiedAt TEXT,binding TEXT,secret TEXT,attempted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(id,role,kind));
      CREATE TABLE IF NOT EXISTS currency_order_retired_hashes(hash TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS currency_order_prices(id TEXT PRIMARY KEY,rateVersion TEXT NOT NULL,terms TEXT NOT NULL,validUntil INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS currency_order_earned_fees(id TEXT PRIMARY KEY REFERENCES currency_held_orders(id),amount TEXT NOT NULL,earnedAt TEXT NOT NULL);
    `);
  }
  private record(id: string): HeldOrderRecord {
    const row = this.store.db.prepare("SELECT * FROM currency_held_orders WHERE id=?").get(id) as unknown as
      Stored | undefined;
    if (!row) throw new NotFound("This currency order is unavailable.");
    return { ...row, terms: JSON.parse(row.terms) };
  }
  private role(actor: string, order: HeldOrderRecord): OrderRole {
    if (actor === order.customer) return "customer";
    if (actor === order.provider) return "provider";
    throw new NotFound("This currency order is unavailable.");
  }
  private asset(symbol: PriceAsset) {
    const asset = this.assets.find(
      (a) =>
        a.symbol === symbol && a.network === "CKB testnet" && a.decimals === PRICE_ASSETS[symbol].decimals,
    );
    if (!asset) throw new Conflict("This exact testnet currency is unavailable for settlement.");
    return asset;
  }
  private currentAssets(terms: OrderTerms) {
    return [terms.customerSends, terms.providerSends].every((q) =>
      this.assets.some((a) => sameAsset(a, q.asset)),
    );
  }
  private terms(quote: StoredQuote, initial = false): OrderTerms {
    const from = this.asset(quote.conversion.from),
      to = this.asset(quote.conversion.to);
    const input = BigInt(quote.conversion.input),
      net = BigInt(
        quote.pricing === "fixed"
          ? quote.fixedOutput!
          : initial
            ? quote.minimum
            : (quote.recipientNet ?? "0"),
      );
    const hasCkb = from.resource === nativeCkb.resource || to.resource === nativeCkb.resource;
    if (quote.feePolicy !== "ckb1" || quote.feeAmount !== (hasCkb ? SHANNONS_PER_CKB : 0))
      throw new Conflict("Choose a new quote with explicit versioned success-fee terms.");
    const fee = BigInt(quote.feeAmount);
    const spend = input + (from.resource === nativeCkb.resource ? fee : 0n);
    const release = net + (to.resource === nativeCkb.resource ? fee : 0n);
    if (
      from.resource === to.resource ||
      spend <= 0n ||
      release <= 0n ||
      spend > 1_000_000_000_000n ||
      release > 1_000_000_000_000n
    )
      throw new Conflict("The currency amounts are outside the supported range.");
    if (
      (!initial || quote.pricing === "fixed") &&
      (quote.conversion.netOutput !== String(release) || quote.recipientNet !== String(net))
    )
      throw new Conflict("The saved fee and current quote differ. Review a new fixed-price order.");
    return {
      customerSends: { asset: from, amount: String(spend) },
      providerSends: { asset: to, amount: String(release) },
      customerReceives: { asset: to, amount: String(net) },
      providerReceives: { asset: from, amount: String(input) },
      fee: { asset: nativeCkb, amount: String(fee) },
      feePolicy: quote.feePolicy,
    };
  }
  start(actor: string, input: Input) {
    const id = field(input.id, "order");
    this.store.transaction(() => {
      const q = this.providers.quote(actor, id);
      if (!q.own || actor.startsWith("sample-"))
        throw new Denied("Only the requester can open this exchange.");
      if (this.store.db.prepare("SELECT id FROM currency_held_orders WHERE id=?").get(id)) return;
      if (
        q.execution !== "fiber-held-v1" ||
        !q.pricing ||
        q.state !== "quoted" ||
        (q.pricing === "fixed" ? !q.fixedOutput : q.minimum === "0")
      )
        throw new Conflict("Select a new funded fixed-price or minimum-receive exchange.");
      const provider = this.providers.get(actor, q.provider);
      if (provider.version !== q.providerVersion || provider.state !== "open")
        throw new Conflict("Provider terms changed. Review a new offer.");
      const identity = this.store.db.prepare("SELECT actor FROM provider_ifs WHERE id=?").get(q.provider)!;
      if (identity.actor === actor) throw new Denied("A currency trade needs two participants.");
      const terms = this.terms(q, true);
      const deadline = this.clock() + WINDOW_MS;
      const minimum = q.pricing === "fixed" ? q.fixedOutput! : q.minimum,
        feeCap = q.conversion.feeBps;
      const version = hash([
        id,
        actor,
        identity.actor,
        q.providerVersion,
        q.pricing,
        minimum,
        feeCap,
        terms,
        deadline,
      ]);
      this.store.db
        .prepare(
          "INSERT INTO currency_held_orders(id,version,customer,provider,providerId,terms,deadline,status,pricing,minimum,feeCap,revision) VALUES(?,?,?,?,?,?,?,'draft',?,?,?,?)",
        )
        .run(
          id,
          version,
          actor,
          identity.actor,
          q.provider,
          JSON.stringify(terms),
          deadline,
          q.pricing,
          minimum,
          feeCap,
          q.providerVersion,
        );
    });
    return this.view(actor, id);
  }
  private compatible(order: HeldOrderRecord) {
    return !!this.rail && this.currentAssets(order.terms);
  }
  private async price(actor: string, order: HeldOrderRecord) {
    const quote = await this.providers.liveQuote(actor, order.id);
    if (
      quote.state !== "quoted" ||
      quote.providerVersion !== order.revision ||
      quote.conversion.feeBps > order.feeCap ||
      quote.marketError
    )
      return null;
    const provider = this.providers.get(actor, order.providerId);
    if (
      provider.version !== order.revision ||
      provider.state !== "open" ||
      !provider.inputs.includes(quote.conversion.from)
    )
      return null;
    const output = provider.outputs.find((v) => v.asset === quote.conversion.to);
    if (!output || BigInt(quote.conversion.netOutput) > BigInt(output.available)) return null;
    const validUntil = order.pricing === "market" ? Date.parse(quote.conversion.expiresAt) : order.deadline;
    if (!Number.isFinite(validUntil) || validUntil <= this.clock()) return null;
    if (!quote.recipientNet || quote.recipientNet === "0") return null;
    const terms = this.terms(quote);
    const rateVersion = hash([order.version, terms, quote.conversion.feeBps]);
    return {
      terms,
      rateVersion,
      validUntil,
      conversion: quote.conversion,
      eligible: BigInt(terms.customerReceives.amount) >= BigInt(order.minimum),
    };
  }
  async current(actor: string, id: string): Promise<HeldOrderView> {
    const order = this.record(id);
    this.role(actor, order);
    if (!["draft", "funding", "awaiting-provider"].includes(order.status) || order.deadline <= this.clock())
      return this.view(actor, id);
    const offer = await this.price(actor, order);
    const view = this.view(actor, id);
    if (view.acceptedAt || !["draft", "funding", "awaiting-provider"].includes(view.status)) return view;
    if (!offer) {
      this.store.db.prepare("DELETE FROM currency_order_prices WHERE id=?").run(id);
      return { ...view, rateStatus: "unavailable", canApprove: view.canApprove && view.role === "customer" };
    }
    this.store.db
      .prepare(
        "INSERT INTO currency_order_prices VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET rateVersion=excluded.rateVersion,terms=excluded.terms,validUntil=excluded.validUntil",
      )
      .run(id, offer.rateVersion, JSON.stringify(offer.terms), offer.validUntil);
    return {
      ...view,
      terms: offer.terms,
      rateVersion: offer.rateVersion,
      rateStatus: offer.eligible ? "ready" : "below-minimum",
      requirements: this.visibleRequirements(actor, id),
      canApprove: view.canApprove && (view.role === "customer" || offer.eligible),
    };
  }
  private wasApproved(id: string, role: OrderRole) {
    return !!this.store.db
      .prepare("SELECT 1 FROM currency_order_approvals WHERE id=? AND role=?")
      .get(id, role);
  }
  private checkCapacity(actor: string, order: HeldOrderRecord, terms: OrderTerms) {
    const provider = this.providers.get(actor, order.providerId);
    const release = terms.providerSends;
    const output = provider.outputs.find(a => a.asset === release.asset.symbol);
    if (provider.state !== "open" || provider.version !== order.revision ||
        !output || BigInt(output.available) < BigInt(release.amount))
      throw new Conflict("The provider capacity changed. Review the order again.");
  }
  requirements(actor: string, id: string) {
    const order = this.record(id),
      role = this.role(actor, order);
    if (final(order.status) || !this.compatible(order))
      throw new Conflict("This order is no longer eligible for channel preparation.");
    // A draft's declared inventory may have been reserved since its creation. Never block recovery.
    if (role === "customer" && order.status === "draft")
      this.checkCapacity(actor, order, order.terms);
    const protectedSettlement = order.status === "settling" || order.status === "refunding";
    if (
      !protectedSettlement &&
      (order.status === "releasing" ||
        order.deadline <= this.clock() ||
        (role === "provider" && !order.acceptedAt && order.status !== "awaiting-provider"))
    )
      throw new Conflict("This order is not ready for this wallet to prepare capacity.");
    const quote = this.store.db
      .prepare("SELECT * FROM currency_order_prices WHERE id=? AND validUntil>?")
      .get(id, this.clock());
    if (role === "provider" && order.pricing === "market" && !order.acceptedAt && !quote)
      throw new Conflict("Refresh the market price before preparing capacity.");
    const terms =
      role === "provider" && !order.acceptedAt && quote
        ? (JSON.parse(String(quote.terms)) as OrderTerms)
        : order.terms;
    const amounts = roleAmounts(terms, role);
    if (
      role === "provider" &&
      !order.acceptedAt &&
      BigInt(terms.customerReceives.amount) < BigInt(order.minimum)
    )
      throw new Conflict("The price is below the customer's minimum.");
    const version =
      role === "provider"
        ? (order.acceptedVersion ?? String(quote?.rateVersion ?? order.version))
        : order.version;
    const rows = this.receipts(id).filter((row) => row.role === role);
    const refund = order.status === "refunding";
    const receive = refund ? amounts.send : amounts.receive;
    const funded = rows.some((r) => r.kind === "deposit" && r.status === "paid");
    const submitted = funded || rows.some((r) => r.kind === "deposit" && r.status === "held");
    const paid = rows.some((r) => r.kind === (refund ? "refund" : "payout") && r.status === "paid");
    const approval = this.store.db
      .prepare("SELECT node FROM currency_order_approvals WHERE id=? AND role=?")
      .get(id, role);
    return {
      id,
      version,
      ...(approval ? { walletNode: String(approval.node) } : {}),
      requirements: [
        ...(!protectedSettlement && !submitted
          ? [
              {
                direction: "send" as const,
                resource: amounts.send.asset.resource,
                amount: amounts.send.amount,
              },
            ]
          : []),
        ...(!paid && (!refund || funded)
          ? [{ direction: "receive" as const, resource: receive.asset.resource, amount: receive.amount }]
          : []),
      ],
    };
  }
  private visibleRequirements(actor: string, id: string) {
    try {
      return this.requirements(actor, id).requirements;
    } catch (error) {
      if (error instanceof Conflict) return [];
      throw error;
    }
  }
  view(actor: string, id: string): HeldOrderView {
    const order = this.record(id),
      role = this.role(actor, order),
      approved = this.wasApproved(id, role);
    const configured = this.compatible(order),
      open = order.deadline > this.clock() && !final(order.status);
    const rows = this.store.db
      .prepare(
        "SELECT role,kind,asset,amount,hash,status,verifiedAt FROM currency_order_receipts WHERE id=? ORDER BY rowid",
      )
      .all(id);
    const receipts: OrderReceipt[] = rows.map((row) => ({
      role: row.role as OrderRole,
      kind: row.kind as OrderReceipt["kind"],
      asset: JSON.parse(String(row.asset)),
      amount: String(row.amount),
      hash: String(row.hash),
      status: row.status as OrderReceipt["status"],
      ...(row.verifiedAt ? { verifiedAt: String(row.verifiedAt) } : {}),
    }));
    const auth = this.store.db
      .prepare("SELECT node FROM currency_order_approvals WHERE id=? AND role=?")
      .get(id, role);
    const fee = this.store.db
      .prepare("SELECT amount,earnedAt FROM currency_order_earned_fees WHERE id=?")
      .get(id);
    return {
      id,
      version: order.version,
      role,
      status: order.status,
      expiresAt: new Date(order.deadline).toISOString(),
      approved,
      configured,
      terms: order.terms,
      receipts,
      pricing: order.pricing,
      minimumReceived: order.minimum,
      providerFeeCapBps: order.feeCap,
      acceptedAt: order.acceptedAt,
      acceptedVersion: order.acceptedVersion,
      rateVersion: null,
      rateStatus: order.pricing === "market" && !order.acceptedAt ? "unavailable" : "ready",
      walletNode: auth ? String(auth.node) : null,
      payoutNeeded:
        !!auth &&
        !!order.acceptedAt &&
        ["funding", "settling"].includes(order.status) &&
        !receipts.some(
          (r) => r.kind === "payout" && r.role === role && r.status !== "expired" && r.status !== "failed",
        ),
      refundNeeded:
        !!auth &&
        order.status === "refunding" &&
        receipts.some((r) => r.kind === "deposit" && r.role === role && r.status === "paid") &&
        !receipts.some(
          (r) => r.kind === "refund" && r.role === role && r.status !== "expired" && r.status !== "failed",
        ),
      feeCredit: fee
        ? { amount: String(fee.amount), reference: "escrow-fee/" + id, earnedAt: String(fee.earnedAt) }
        : null,
      requirements: this.visibleRequirements(actor, id),
      canApprove:
        configured &&
        open &&
        !approved &&
        (role === "customer" ? order.status === "draft" : order.status === "awaiting-provider"),
      canCancel: ["draft", "funding", "awaiting-provider"].includes(order.status),
    };
  }
  cancel(actor: string, input: Input) {
    const id = field(input.id, "order");
    this.store.transaction(() => {
      const order = this.record(id);
      this.role(actor, order);
      if (input.version !== order.version) throw new Conflict("Review the current order before cancelling.");
      if (["releasing", "cancelled", "expired", "refunding"].includes(order.status)) return;
      if (!["draft", "funding", "awaiting-provider"].includes(order.status))
        throw new Conflict("Settlement has started. Open the order to check its receipts.");
      const status = order.status === "draft" ? "cancelled" : "releasing";
      this.store.db
        .prepare("UPDATE currency_held_orders SET status=?,stopReason='cancelled' WHERE id=?")
        .run(status, id);
      if (status === "cancelled")
        this.store.db
          .prepare("UPDATE provider_quotes SET state='cancelled' WHERE id=? AND state='quoted'")
          .run(id);
    });
    return this.view(actor, id);
  }
  private receipts(id: string): RoleInvoice[] {
    return this.store.db
      .prepare("SELECT * FROM currency_order_receipts WHERE id=? ORDER BY rowid")
      .all(id) as unknown as RoleInvoice[];
  }
  private insertInvoice(
    id: string,
    role: OrderRole,
    kind: RoleInvoice["kind"],
    asset: FiberAsset,
    amount: string,
    invoice: BoundOrderInvoice | null,
    deposit?: { hash: string; secret: string },
  ) {
    const hash = invoice?.hash ?? deposit!.hash;
    if (
      this.store.db
        .prepare(
          "SELECT 1 FROM currency_order_retired_hashes WHERE hash=? UNION ALL SELECT 1 FROM currency_order_receipts WHERE hash=?",
        )
        .get(hash, hash)
    )
      throw new Conflict("This invoice is already assigned. Create another invoice for this purpose.");
    this.store.db
      .prepare(
        "INSERT INTO currency_order_receipts(id,role,kind,asset,amount,hash,status,binding,secret) VALUES(?,?,?,?,?,?,'ready',?,?)",
      )
      .run(
        id,
        role,
        kind,
        JSON.stringify(asset),
        amount,
        hash,
        invoice ? JSON.stringify(invoice) : null,
        deposit?.secret ?? null,
      );
  }
  private async bind(raw: unknown, node: string, amount: string, asset: FiberAsset, reference: string) {
    if (typeof raw !== "string" || raw.length < 8 || raw.length > 10000)
      throw new InputError("A signed receiving invoice is required for this amount.");
    const invoice = await this.rail!.bind(raw, node, amount, asset, reference);
    if (invoice.expires <= this.clock() + 5 * 60_000)
      throw new Conflict("Create a receiving invoice with at least five minutes remaining.");
    return invoice;
  }
  async approve(actor: string, input: Input) {
    const id = field(input.id, "order");
    const order = this.record(id),
      role = this.role(actor, order),
      view = this.view(actor, id);
    if (input.version !== view.version || input.confirm !== true)
      throw new InputError("Review and confirm these exact exchange amounts.");
    if (!view.configured) throw new Conflict("Funded currency orders are unavailable on this deployment.");
    const node = validNode(input.node);
    if (view.approved) {
      if (node !== view.walletNode) throw new Conflict("Use the wallet that approved this order.");
      return view;
    }
    if (!view.canApprove) throw new Conflict("This order is not waiting for your approval.");
    const preview = role === "provider" ? await this.price(actor, order) : null;
    if (role === "provider" && (!preview?.eligible || preview.rateVersion !== input.rateVersion))
      throw new Conflict("The available price changed. Review the exact current amounts.");
    const acceptedTerms = preview?.terms ?? order.terms,
      amounts = roleAmounts(acceptedTerms, role);
    const reference = (k: "refund" | "payout") => orderInvoiceReference(id, order.version, role, k);
    const refund = await this.bind(
      input.refundInvoice,
      node,
      amounts.send.amount,
      amounts.send.asset,
      reference("refund"),
    );
    const payout =
      role === "customer" && order.pricing === "market"
        ? null
        : await this.bind(
            input.payoutInvoice,
            node,
            amounts.receive.amount,
            amounts.receive.asset,
            reference("payout"),
          );
    const fresh = role === "provider" ? await this.price(actor, order) : null;
    if (role === "provider" && (!fresh?.eligible || fresh.rateVersion !== preview?.rateVersion))
      throw new Conflict("The executable price changed. Review it again.");
    this.store.transaction(() => {
      const current = this.view(actor, id);
      if (current.approved) {
        if (current.walletNode !== node) throw new Conflict("The original approving wallet changed.");
        return;
      }
      if (!current.canApprove || (fresh && fresh.validUntil <= this.clock()))
        throw new Conflict("Review the current order before funding.");
      const now = new Date(this.clock()).toISOString();
      // Recheck in the same transaction as approval, after binding the wallet invoices.
      this.checkCapacity(actor, order, acceptedTerms);
      if (role === "provider") {
        const quote = this.store.db
          .prepare(
            "UPDATE provider_quotes SET state='committed',record=json_set(record,'$.heldOutput',?,'$.fixedAccepted',json('true'),'$.conversion',json(?),'$.recipientNet',?) WHERE id=? AND state='quoted'",
          )
          .run(
            amounts.send.amount,
            JSON.stringify(fresh!.conversion),
            acceptedTerms.customerReceives.amount,
            id,
          );
        if (quote.changes !== 1) throw new Conflict("The quote already belongs to another commitment.");
        this.store.db
          .prepare("UPDATE currency_held_orders SET terms=?,acceptedVersion=?,acceptedAt=? WHERE id=?")
          .run(JSON.stringify(acceptedTerms), fresh!.rateVersion, now, id);
      }
      this.store.db
        .prepare("INSERT INTO currency_order_approvals VALUES(?,?,?,?,?)")
        .run(id, role, order.version, node, now);
      this.insertInvoice(id, role, "refund", amounts.send.asset, amounts.send.amount, refund);
      if (payout)
        this.insertInvoice(id, role, "payout", amounts.receive.asset, amounts.receive.amount, payout);
      const pre = randomBytes(32);
      this.insertInvoice(id, role, "deposit", amounts.send.asset, amounts.send.amount, null, {
        secret: "0x" + pre.toString("hex"),
        hash: "0x" + createHash("sha256").update(pre).digest("hex"),
      });
      this.store.db.prepare("UPDATE currency_held_orders SET status='funding' WHERE id=?").run(id);
    });
    return this.view(actor, id);
  }
  private receiptState(row: RoleInvoice, status: RoleInvoice["status"]) {
    const verified =
      status === "paid" || status === "held" || status === "cancelled" || status === "expired"
        ? new Date(this.clock()).toISOString()
        : null;
    this.store.db
      .prepare(
        "UPDATE currency_order_receipts SET status=?,verifiedAt=coalesce(?,verifiedAt) WHERE id=? AND role=? AND kind=? AND hash=? AND status<>?",
      )
      .run(status, verified, row.id, row.role, row.kind, row.hash, status);
  }
  private async holdInvoice(order: HeldOrderRecord, row: RoleInvoice): Promise<BoundOrderInvoice> {
    if (row.binding) return JSON.parse(row.binding);
    this.store.db
      .prepare("UPDATE currency_order_receipts SET attempted=? WHERE hash=?")
      .run(this.clock(), row.hash);
    const reference = orderInvoiceReference(order.id, order.version, row.role, "deposit");
    const bound = await this.rail!.prepare(row.hash, row.amount, JSON.parse(row.asset), reference);
    if (bound.hash !== row.hash) throw new Conflict("The escrow invoice hash changed.");
    this.store.db
      .prepare("UPDATE currency_order_receipts SET binding=? WHERE hash=? AND binding IS NULL")
      .run(JSON.stringify(bound), row.hash);
    return bound;
  }
  async deposit(actor: string, input: Input) {
    const id = field(input.id, "order"),
      order = this.record(id),
      role = this.role(actor, order);
    const allowed = () => {
      const v = this.view(actor, id);
      if (
        input.version !== v.version ||
        !v.configured ||
        !v.approved ||
        v.status !== "funding" ||
        this.clock() >= order.deadline
      )
        throw new Conflict("Open the current approved order before funding.");
    };
    allowed();
    const row = this.receipts(id).find((r) => r.role === role && r.kind === "deposit");
    if (!row || !["ready", "pending"].includes(row.status))
      throw new Conflict("Check the original hold receipt before funding again.");
    if (input.routeHint === true && (input.hash !== row.hash || !row.binding))
      throw new Conflict("Check the original hold receipt before requesting a route.");
    const bound = await this.holdInvoice(order, row);
    allowed();
    if (bound.expires <= this.clock() + 60_000)
      throw new Conflict("This escrow invoice is too close to expiry.");
    const asset = JSON.parse(row.asset) as FiberAsset;
    const payer = this.view(actor, id).walletNode;
    const hop = input.routeHint === true && payer && this.rail?.depositHop
      ? await this.rail.depositHop(bound, payer, row.amount, asset) : null;
    if (input.routeHint === true) {
      allowed();
      const latest = this.receipts(id).find(r => r.role === role && r.kind === "deposit");
      if (bound.expires <= this.clock() + 60_000 || latest?.hash !== bound.hash || !["ready","pending"].includes(latest.status))
        throw new Conflict("Check the original hold receipt before funding again.");
    }
    return {
      hash: bound.hash,
      invoice: bound.invoice,
      amount: row.amount,
      asset,
      ...(input.routeHint === true ? { routeHint: hop } : {}),
      reference: bound.reference,
      node: bound.node,
    };
  }
  async destination(actor: string, input: Input) {
    const id = field(input.id, "order"),
      order = this.record(id),
      role = this.role(actor, order),
      view = this.view(actor, id);
    if (
      !this.rail ||
      !view.configured ||
      input.version !== view.version ||
      !view.approved ||
      final(view.status) ||
      validNode(input.node) !== view.walletNode
    )
      throw new Conflict("Use the original approving wallet and current order.");
    if (input.kind !== "refund" && input.kind !== "payout")
      throw new InputError("Choose a receiving or return invoice.");
    const kind = input.kind;
    if (kind === "payout" && !order.acceptedAt && order.pricing === "market")
      throw new Conflict("Wait for the provider to approve the exact market amounts.");
    const amount = roleAmounts(order.terms, role)[kind === "refund" ? "send" : "receive"];
    const bound = await this.bind(
      input.invoice,
      view.walletNode!,
      amount.amount,
      amount.asset,
      orderInvoiceReference(id, order.version, role, kind),
    );
    const old = this.receipts(id).find((r) => r.kind === kind && r.role === role);
    if (old?.hash === bound.hash) return this.view(actor, id);
    if (old) {
      const original = JSON.parse(old.binding!) as BoundOrderInvoice;
      if (old.status === "paid" || original.expires + 60_000 > this.clock())
        throw new Conflict("The original invoice can still receive this payment.");
      if (old.attempted) {
        const state = await this.rail.sendState(old.hash);
        // An absent session after a dispatch timeout is not proof that the payment failed.
        if (state !== "failed")
          throw new Conflict(
            "Fiber must confirm a terminal failure on the original payment before replacing it.",
          );
      }
    }
    this.store.transaction(() => {
      const latest = this.receipts(id).find((r) => r.kind === kind && r.role === role);
      if (old?.hash !== latest?.hash || old?.attempted !== latest?.attempted || latest?.status === "paid")
        throw new Conflict("Payment status changed. Check its original receipt.");
      if (old) {
        this.store.db.prepare("INSERT INTO currency_order_retired_hashes VALUES(?)").run(old.hash);
        this.store.db.prepare("DELETE FROM currency_order_receipts WHERE hash=?").run(old.hash);
      }
      this.insertInvoice(id, role, kind, amount.asset, amount.amount, bound);
    });
    return this.view(actor, id);
  }
  private async updateHold(order: HeldOrderRecord, row: RoleInvoice) {
    if (["paid", "cancelled", "expired"].includes(row.status)) return;
    if (!row.attempted && !row.binding) return;
    const bound = await this.holdInvoice(order, row);
    const state = await this.rail!.holdState(bound, row.amount, JSON.parse(row.asset));
    if (row.status === "confirming" && (state === "held" || state === "open")) return;
    this.receiptState(row, state === "open" ? "ready" : state);
  }
  private async disburse(row: RoleInvoice) {
    if (row.status === "paid") return;
    const bound = JSON.parse(row.binding!) as BoundOrderInvoice;
    if (row.attempted) {
      const state = await this.rail!.sendState(row.hash);
      if (state === "paid" || state === "pending") {
        this.receiptState(row, state);
        return;
      }
      if (state === "failed") this.receiptState(row, "failed");
      if (this.clock() - row.attempted < 30_000) return;
    }
    if (bound.expires <= this.clock() + 60_000) {
      this.receiptState(row, "expired");
      return;
    }
    if (!(await this.rail!.canSend(bound))) return;
    // Record the original hash before RPC dispatch. A lost response is reconciled by that same hash.
    const claim = this.store.db
      .prepare(
        "UPDATE currency_order_receipts SET attempted=?,status='pending' WHERE hash=? AND attempted=? AND status<>'paid'",
      )
      .run(this.clock(), row.hash, row.attempted);
    if (claim.changes !== 1) return;
    await this.rail!.send(bound.invoice);
    if ((await this.rail!.sendState(row.hash)) === "paid") this.receiptState(row, "paid");
  }
  private stop(order: HeldOrderRecord, reason: "expired" | "cancelled") {
    this.store.db
      .prepare(
        "UPDATE currency_held_orders SET status='releasing',stopReason=? WHERE id=? AND status IN ('draft','funding','awaiting-provider','settling')",
      )
      .run(reason, order.id);
  }
  private async reverseDeposit(order: HeldOrderRecord, row: RoleInvoice) {
    if (["cancelled", "expired"].includes(row.status)) return;
    if (!row.attempted && !row.binding && row.status === "ready") {
      this.receiptState(row, "cancelled");
      return;
    }
    const current = () => this.receipts(order.id).find(r => r.hash === row.hash)!;
    await this.updateHold(order, row);
    const checked = current();
    if (["held", "ready", "pending"].includes(checked.status)) {
      if (await this.rail!.release(checked.hash) === "confirming")
        this.receiptState(checked, "confirming");
      await this.updateHold(order, current());
    }
    if (current().status !== "paid") return;
    this.store.db.prepare("UPDATE currency_held_orders SET status='refunding' WHERE id=? AND status='releasing'").run(order.id);
    const refund = this.receipts(order.id).find(r => r.kind === "refund" && r.role === row.role);
    if (!refund || refund.amount !== row.amount || !sameAsset(JSON.parse(refund.asset), JSON.parse(row.asset)))
      throw new Conflict("The original return invoice is missing or its terms changed.");
    await this.disburse(refund);
  }
  private async reverse(order: HeldOrderRecord, deposits: RoleInvoice[]) {
    // Reversal is irreversible. An unresolved channel must not block the
    // other wallet's independently verified return, even across restarts.
    const results = await Promise.allSettled(deposits.map(row => this.reverseDeposit(order, row)));
    const fault = results.find(r => r.status === "rejected");
    if (fault?.status === "rejected") throw fault.reason;
    const rows = this.receipts(order.id);
    if (rows.some(r => r.kind === "deposit" && !["cancelled", "expired"].includes(r.status) &&
      !(r.status === "paid" && rows.some(other => other.role === r.role && other.kind === "refund" && other.status === "paid"))))
      return;
    this.store.transaction(() => {
      const status = order.stopReason === "cancelled" ? "cancelled" : "expired";
      this.store.db.prepare("UPDATE currency_held_orders SET status=? WHERE id=?").run(status, order.id);
      this.store.db
        .prepare("UPDATE provider_quotes SET state=? WHERE id=? AND state IN ('quoted','committed')")
        .run(status, order.id);
    });
  }
  private complete(order: HeldOrderRecord) {
    this.store.transaction(() => {
      if (this.record(order.id).status !== "settling") return;
      const rows = this.receipts(order.id);
      if (
        !(["customer", "provider"] as const).every((role) =>
          ["deposit", "payout"].every((kind) =>
            rows.some((r) => r.role === role && r.kind === kind && r.status === "paid"),
          ),
        )
      )
        throw new Conflict("Both gross deposits and both net payout receipts are required.");
      const provider = this.store.db
        .prepare("SELECT inventory FROM provider_ifs WHERE id=?")
        .get(order.providerId)!;
      const inventory = JSON.parse(String(provider.inventory)) as Inventory[];
      const output = inventory.find((o) => o.asset === order.terms.providerSends.asset.symbol);
      if (!output || BigInt(output.capacity) < BigInt(order.terms.providerSends.amount))
        throw new Conflict("Reserved provider inventory must be reconciled.");
      output.capacity = String(BigInt(output.capacity) - BigInt(order.terms.providerSends.amount));
      this.store.db
        .prepare("UPDATE provider_ifs SET inventory=? WHERE id=?")
        .run(JSON.stringify(inventory), order.providerId);
      if (order.terms.fee.amount !== "0")
        this.store.db
          .prepare("INSERT INTO currency_order_earned_fees VALUES(?,?,?)")
          .run(order.id, order.terms.fee.amount, new Date(this.clock()).toISOString());
      this.store.db.prepare("UPDATE currency_held_orders SET status='complete' WHERE id=?").run(order.id);
      this.store.db
        .prepare("UPDATE provider_quotes SET state='fulfilled' WHERE id=? AND state='committed'")
        .run(order.id);
    });
  }
  private async reconcile(id: string) {
    let order = this.record(id);
    if (final(order.status)) return;
    if (order.deadline <= this.clock() && ["draft", "funding", "awaiting-provider"].includes(order.status)) {
      this.stop(order, "expired");
      order = this.record(id);
    }
    const deposits = () => this.receipts(id).filter((r) => r.kind === "deposit");
    if (!this.rail) {
      if (order.status === "releasing" && deposits().length === 0) await this.reverse(order, []);
      return;
    }
    if (order.status === "releasing" || order.status === "refunding") {
      await this.reverse(order, deposits());
      return;
    }
    for (const r of deposits()) await this.updateHold(order, r);
    order = this.record(id);
    if (order.status === "releasing" || order.status === "refunding") {
      await this.reverse(order, deposits());
      return;
    }
    let locks = deposits();
    if (locks.some((r) => r.status === "cancelled" || r.status === "expired")) {
      this.stop(order, "expired");
      return;
    }
    if (
      order.status === "funding" &&
      locks.length === 1 &&
      locks[0].role === "customer" &&
      locks[0].status === "held"
    ) {
      this.store.db
        .prepare("UPDATE currency_held_orders SET status='awaiting-provider' WHERE id=? AND status='funding'")
        .run(id);
      return;
    }
    if (
      order.status === "funding" &&
      order.acceptedAt &&
      locks.length === 2 &&
      locks.every((r) => r.status === "held")
    ) {
      if (order.deadline <= this.clock() + 60_000) {
        this.stop(order, "expired");
        return;
      }
      this.store.db
        .prepare("UPDATE currency_held_orders SET status='settling' WHERE id=? AND status='funding'")
        .run(id);
    }
    order = this.record(id);
    if (order.status !== "settling") return;
    locks = deposits();
    if (!locks.every((r) => r.status === "paid")) {
      if (
        order.deadline <= this.clock() + 60_000 ||
        locks.some((r) => !["held", "confirming", "paid"].includes(r.status))
      ) {
        this.stop(order, "expired");
        return;
      }
      if (locks.some(r => r.status === "confirming")) return;
      const uncollected = locks.filter(r => r.status === "held").map(r => r.hash);
      if (this.rail.holdsReachable && !(await this.rail.holdsReachable(uncollected))) return;
      for (const row of locks) {
        if (row.status === "paid") continue;
        if (order.deadline <= this.clock() + 60_000) {
          this.stop(order, "expired");
          return;
        }
        const bound = JSON.parse(row.binding!) as BoundOrderInvoice;
        if (bound.expires <= this.clock() + 60_000) {
          this.stop(order, "expired");
          return;
        }
        await this.rail.capture(row.hash, row.secret!);
        this.receiptState(row, "confirming");
        await this.updateHold(order, { ...row, status: "confirming" });
        if (!deposits().some((r) => r.hash === row.hash && r.status === "paid")) return;
      }
    }
    if (deposits().length !== 2 || !deposits().every((r) => r.status === "paid")) return;
    const payouts = this.receipts(id).filter((r) => r.kind === "payout");
    // One recipient's disconnected node cannot prevent delivery to the other.
    const results = await Promise.allSettled(payouts.map((r) => this.disburse(r)));
    const fault = results.find((result) => result.status === "rejected");
    if (fault?.status === "rejected") throw fault.reason;
    if (this.receipts(id).filter((r) => r.kind === "payout" && r.status === "paid").length === 2)
      this.complete(order);
  }
  private work(id: string) {
    const current = this.runs.get(id);
    if (current) return current;
    const task = this.reconcile(id).finally(() => {
      this.runs.delete(id);
    });
    this.runs.set(id, task);
    return task;
  }
  async sync(actor: string, id: string) {
    this.role(actor, this.record(id));
    await this.work(id);
    return this.current(actor, id);
  }
  async tick(changed?: (participants: string[]) => void) {
    const rows = this.store.db
      .prepare(
        "SELECT id FROM currency_held_orders WHERE status NOT IN ('complete','cancelled','expired') AND (status<>'draft' OR deadline<=?) ORDER BY rowid",
      )
      .all(this.clock());
    for (const row of rows) {
      const id = String(row.id);
      const before = changed ? this.progress(id) : null;
      await this.work(id).catch(() => {
        /* Retry from the durable receipt after a transient RPC failure. */
      });
      if (changed && this.progress(id) !== before) {
        const order = this.record(id);
        changed([order.customer, order.provider]);
      }
    }
  }
  private progress(id: string) {
    const status = this.record(id).status;
    const receipts = this.store.db
      .prepare("SELECT hash,status FROM currency_order_receipts WHERE id=? ORDER BY rowid")
      .all(id);
    return JSON.stringify([status, receipts]);
  }
}
