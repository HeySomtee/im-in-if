import { FIT_FEE, FEE_POLICY, LEGACY_FEE_POLICY, feeForPolicy, type FeePolicy } from "../matching/fee.ts";
import { orderLimitIssue } from "./order-limits.ts";
import { createHash, randomUUID } from "node:crypto";
import { field, InputError } from "../matching/model.ts";
import { Store, Conflict, Denied, NotFound } from "../server/store.ts";
import { PRICE_ASSETS, PriceUnavailable, priceAsset, referenceConversion } from "./prices.ts";
import type { PriceAsset, PriceSnapshot } from "./prices.ts";

type Input = Record<string, unknown>;
export type Inventory = { asset: PriceAsset; capacity: string };
type ProviderRow = {
  id: string;
  actor: string;
  name: string;
  note: string;
  inputs: string;
  inventory: string;
  fee_bps: number;
  version: number;
  state: "open" | "paused";
  created: string;
};
export type Provider = {
  id: string;
  name: string;
  note: string;
  inputs: PriceAsset[];
  outputs: (Inventory & { reserved: string; available: string })[];
  feeBps: number;
  version: number;
  state: ProviderRow["state"];
  own: boolean;
  created: string;
  planningOnly: true;
};
export type ProviderQuote = {
  id: string;
  provider: string;
  providerName: string;
  providerVersion: number;
  feePolicy: FeePolicy;
  feeAmount: number;
  state:
    "quoted" | "held" | "cancelled" | "expired" | "committed" | "fulfilled";
  conversion: ReturnType<typeof referenceConversion>;
  pricing?: "market" | "fixed";
  execution?: "fiber-held-v1";
  watchOnly?: true;
  fixedOutput?: string;
  fixedAccepted?: boolean;
  canAcceptFixed?: boolean;
  fitId?: string;
  termsKey?: string;
  marketError?: string;
  minimum: string;
  created: string;
  expiresAt: string;
  own: boolean;
  providerOwn: boolean;
  settlementEnabled: boolean;
  heldOutput?: string;
  recipientNet?: string;
  planningOnly: true;
  unavailableReason: string;
  canReserve: boolean;
  canCancel: boolean;
};
type QuoteRow = {
  id: string;
  provider: string;
  actor: string;
  state: ProviderQuote["state"];
  created: string;
  expires: string;
  record: string;
};
const HOLD_MS = 30 * 60_000;
type Conversion = ProviderQuote["conversion"];
type Branch = { from: PriceAsset; to: PriceAsset; amount: string; feeBps: number };

function proposedConversion(branch: Branch, fixedOutput?: string): Conversion {
  // A customer's fixed output is what reaches their wallet, after both fees.
  const net = fixedOutput
    ? BigInt(fixedOutput) + (branch.to === "CKB" ? BigInt(FIT_FEE) : 0n)
    : 0n;
  const gross = net * 10_000n / (10_000n - BigInt(branch.feeBps));
  if (gross > 1_000_000_000_000n)
    throw new InputError("The fixed amount plus fees exceeds the supported size.");
  return {
    from: branch.from, to: branch.to, input: branch.amount, feeBps: branch.feeBps,
    grossOutput: String(gross), providerFee: String(gross - net), netOutput: String(net),
    prices: [], expiresAt: "", referenceOnly: true,
  };
}

function recipientAmount(conversion: Conversion, feeAmount: number) {
  const net = BigInt(conversion.netOutput) - (conversion.to === "CKB" ? BigInt(feeAmount) : 0n);
  return String(net > 0n ? net : 0n);
}

function termsKey(quote: ProviderQuote) {
  const c = quote.conversion;
  // A feed timestamp alone does not change the amounts the user is approving.
  return createHash("sha256").update(JSON.stringify([
    quote.id, quote.pricing, quote.providerVersion, c.from, c.to, c.input, c.feeBps,
    c.grossOutput, c.providerFee, c.netOutput, quote.recipientNet, quote.minimum,
    ...(quote.feePolicy === FEE_POLICY ? [quote.feePolicy, quote.feeAmount] : []),
  ])).digest("hex");
}
function units(value: unknown, zero = false): string {
  if (typeof value !== "string" || !/^\d{1,16}$/.test(value))
    throw new InputError("Enter an integer base-unit amount.");
  const n = BigInt(value);
  if (n < (zero ? 0n : 1n) || n > 1_000_000_000_000n)
    throw new InputError("Amount is outside the supported base-unit range.");
  return String(n);
}
function array(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value) || !value.length || value.length > Object.keys(PRICE_ASSETS).length)
    throw new InputError(`Choose one to ${Object.keys(PRICE_ASSETS).length} ${label}.`);
  return value;
}
function revision(value: unknown) {
  if (!Number.isSafeInteger(value) || (value as number) < 1)
    throw new InputError("Refresh this provider IF before changing it.");
  return value as number;
}
export class Providers {
  private store: Store;
  private prices: { read: () => Promise<PriceSnapshot> };
  private clock: () => number;
  constructor(
    store: Store,
    prices: { read: () => Promise<PriceSnapshot> },
    clock: () => number = Date.now,
  ) {
    this.store = store;
    this.prices = prices;
    this.clock = clock;
    store.db
      .exec(`CREATE TABLE IF NOT EXISTS provider_ifs(id TEXT PRIMARY KEY,actor TEXT NOT NULL UNIQUE,name TEXT NOT NULL,note TEXT NOT NULL,inputs TEXT NOT NULL,inventory TEXT NOT NULL,fee_bps INTEGER NOT NULL,version INTEGER NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS provider_quotes(id TEXT PRIMARY KEY,provider TEXT NOT NULL REFERENCES provider_ifs(id),actor TEXT NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL,expires TEXT NOT NULL,record TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS provider_quote_inventory ON provider_quotes(provider,state,expires);
  CREATE INDEX IF NOT EXISTS provider_quote_actor ON provider_quotes(actor,created);
  CREATE TABLE IF NOT EXISTS provider_requests(actor TEXT NOT NULL,request_id TEXT NOT NULL,fingerprint TEXT NOT NULL,result TEXT NOT NULL,PRIMARY KEY(actor,request_id));`);
  }
  private expire() {
    this.store.db
      .prepare(
        "UPDATE provider_quotes SET state='expired' WHERE state IN ('quoted','held') AND expires<>'' AND expires<=?",
      )
      .run(new Date(this.clock()).toISOString());
  }
  private existing(actor: string, action: string, input: Input) {
    const id = field(input.requestId, "request ID"),
      fingerprint = createHash("sha256")
        .update(JSON.stringify({ action, input }))
        .digest("hex");
    const row = this.store.db
      .prepare(
        "SELECT fingerprint,result FROM provider_requests WHERE actor=? AND request_id=?",
      )
      .get(actor, id);
    if (row && row.fingerprint !== fingerprint)
      throw new Conflict(
        "This request already saved different terms. Start a new request.",
      );
    return {
      id,
      fingerprint,
      result: row ? (JSON.parse(String(row.result)) as { id: string }) : null,
    };
  }
  private once(
    actor: string,
    action: string,
    input: Input,
    work: () => { id: string },
  ) {
    if (actor.startsWith("sample-"))
      throw new Denied(
        "Example participants cannot create provider commitments.",
      );
    return this.store.transaction(() => {
      this.expire();
      const request = this.existing(actor, action, input);
      if (request.result) return request.result;
      const result = work();
      this.store.db
        .prepare("INSERT INTO provider_requests VALUES(?,?,?,?)")
        .run(actor, request.id, request.fingerprint, JSON.stringify(result));
      return result;
    });
  }
  private row(id: string) {
    const row = this.store.db
      .prepare("SELECT * FROM provider_ifs WHERE id=?")
      .get(id) as unknown as ProviderRow | undefined;
    if (!row) throw new NotFound("This provider IF is unavailable.");
    return row;
  }
  private reserved(id: string, asset: PriceAsset) {
    return BigInt(
      this.store.db
        .prepare(
          "SELECT coalesce(sum(CAST(coalesce(json_extract(record,'$.heldOutput'),json_extract(record,'$.conversion.netOutput')) AS INTEGER)),0) n FROM provider_quotes WHERE provider=? AND state IN ('held','committed') AND json_extract(record,'$.conversion.to')=?",
        )
        .get(id, asset)!.n as number,
    );
  }
  private view(actor: string, row: ProviderRow): Provider {
    const inventory = JSON.parse(row.inventory) as Inventory[];
    return {
      id: row.id,
      name: row.name,
      note: row.note,
      inputs: JSON.parse(row.inputs),
      outputs: inventory.map((output) => {
        const reserved = this.reserved(row.id, output.asset);
        return {
          ...output,
          reserved: String(reserved),
          available: String(BigInt(output.capacity) - reserved),
        };
      }),
      feeBps: row.fee_bps,
      version: row.version,
      state: row.state,
      own: row.actor === actor,
      created: row.created,
      planningOnly: true,
    };
  }
  get(actor: string, id: string) {
    this.expire();
    return this.view(actor, this.row(id));
  }
  mine(actor: string) {
    this.expire();
    const row = this.store.db
      .prepare("SELECT * FROM provider_ifs WHERE actor=?")
      .get(actor) as unknown as ProviderRow | undefined;
    return row ? this.view(actor, row) : null;
  }
  list(
    actor: string,
    query: {
      q?: string;
      from?: PriceAsset;
      to?: PriceAsset;
      offset?: number;
    } = {},
  ) {
    this.expire();
    const q = query.q?.trim() ?? "",
      offset = query.offset ?? 0;
    if (
      q.length > 80 ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 1000000
    )
      throw new InputError("Invalid provider search.");
    const clauses = ["state='open'"],
      args: (string | number)[] = [];
    if (q) {
      clauses.push(
        "(instr(lower(name),lower(?))>0 OR instr(lower(note),lower(?))>0)",
      );
      args.push(q, q);
    }
    if (query.from) {
      clauses.push("EXISTS(SELECT 1 FROM json_each(inputs) WHERE value=?)");
      args.push(priceAsset(query.from));
    }
    if (query.to) {
      clauses.push(
        "EXISTS(SELECT 1 FROM json_each(inventory) WHERE json_extract(value,'$.asset')=?)",
      );
      args.push(priceAsset(query.to));
    }
    const where = clauses.join(" AND "),
      total = Number(
        this.store.db
          .prepare("SELECT count(*) n FROM provider_ifs WHERE " + where)
          .get(...args)!.n,
      );
    const rows = this.store.db
      .prepare(
        "SELECT * FROM provider_ifs WHERE " +
          where +
          " ORDER BY rowid DESC LIMIT 20 OFFSET ?",
      )
      .all(...args, offset) as unknown as ProviderRow[];
    return {
      items: rows.map((row) => this.view(actor, row)),
      total,
      offset,
      limit: 20,
    };
  }
  save(actor: string, input: Input) {
    const saved = this.once(actor, "save", input, () => {
      const name = field(input.name, "provider name", 80),
        note = input.note ? field(input.note, "provider note", 280) : "";
      const inputs = array(input.inputs, "accepted currencies").map(priceAsset);
      if (new Set(inputs).size !== inputs.length)
        throw new InputError("Choose each accepted currency once.");
      const inventory = array(input.outputs, "output currencies").map(
        (value) => {
          if (!value || typeof value !== "object" || Array.isArray(value))
            throw new InputError("Enter each output capacity.");
          const row = value as Input;
          return {
            asset: priceAsset(row.asset),
            capacity: units(row.capacity, true),
          };
        },
      );
      if (new Set(inventory.map((row) => row.asset)).size !== inventory.length)
        throw new InputError("Choose each output currency once.");
      if (
        !inventory.some((output) =>
          inputs.some((asset) => asset !== output.asset),
        )
      )
        throw new InputError(
          "Add at least one branch between different currencies.",
        );
      const fee = input.feeBps;
      if (
        typeof fee !== "number" ||
        !Number.isInteger(fee) ||
        fee < 0 ||
        fee > 500
      )
        throw new InputError("The provider fee must be between 0% and 5%.");
      if (input.id) {
        const row = this.row(field(input.id, "provider IF"));
        if (row.actor !== actor)
          throw new Denied("Only the provider can edit these terms.");
        if (row.version !== revision(input.version))
          throw new Conflict(
            "This provider IF changed. Refresh before editing.",
          );
        for (const asset of Object.keys(PRICE_ASSETS) as PriceAsset[]) {
          const reserved = this.reserved(row.id, asset),
            capacity = BigInt(
              inventory.find((o) => o.asset === asset)?.capacity ?? "0",
            );
          if (capacity < reserved)
            throw new Conflict(
              `The ${asset} capacity cannot fall below existing reservations. Release them or wait for expiry.`,
            );
        }
        this.store.db
          .prepare(
            "UPDATE provider_ifs SET name=?,note=?,inputs=?,inventory=?,fee_bps=?,version=version+1 WHERE id=?",
          )
          .run(
            name,
            note,
            JSON.stringify(inputs),
            JSON.stringify(inventory),
            fee,
            row.id,
          );
        return { id: row.id };
      }
      if (
        this.store.db
          .prepare("SELECT id FROM provider_ifs WHERE actor=?")
          .get(actor)
      )
        throw new Conflict(
          "You already have a provider IF. Edit its shared inventory instead of creating another pool.",
        );
      const id = randomUUID();
      this.store.db
        .prepare("INSERT INTO provider_ifs VALUES(?,?,?,?,?,?,?,?,?,?)")
        .run(
          id,
          actor,
          name,
          note,
          JSON.stringify(inputs),
          JSON.stringify(inventory),
          fee,
          1,
          "open",
          new Date(this.clock()).toISOString(),
        );
      return { id };
    });
    return this.get(actor, saved.id);
  }
  pause(actor: string, input: Input) {
    const saved = this.once(actor, "pause", input, () => {
      const row = this.row(field(input.id, "provider IF"));
      if (row.actor !== actor)
        throw new Denied("Only the provider can pause these terms.");
      if (row.version !== revision(input.version))
        throw new Conflict("The provider IF changed. Refresh first.");
      if (typeof input.paused !== "boolean")
        throw new InputError("Choose whether to pause this IF.");
      this.store.db
        .prepare("UPDATE provider_ifs SET state=?,version=version+1 WHERE id=?")
        .run(input.paused ? "paused" : "open", row.id);
      return { id: row.id };
    });
    return this.get(actor, saved.id);
  }
  private quoteRow(id: string) {
    const row = this.store.db
      .prepare("SELECT * FROM provider_quotes WHERE id=?")
      .get(id) as unknown as QuoteRow | undefined;
    if (!row) throw new NotFound("This quote is unavailable.");
    return row;
  }
  private availability(quote: ProviderQuote, provider: Provider) {
    if (provider.state !== "open") return "The provider paused new requests.";
    if (!provider.inputs.includes(quote.conversion.from) || !provider.outputs.some(output => output.asset === quote.conversion.to))
      return "This provider no longer exchanges these two currencies.";
    if (provider.version !== quote.providerVersion) return "Provider terms changed. Review a new quote.";
    if (quote.marketError) return quote.marketError;
    if (quote.recipientNet === "0") return "The exchange amount does not cover the fees.";
    if (BigInt(quote.recipientNet ?? recipientAmount(quote.conversion, quote.feeAmount)) < BigInt(quote.minimum))
      return "Waiting for the amount after fees to reach your minimum.";
    const available = provider.outputs.find(o => o.asset === quote.conversion.to)?.available ?? "0";
    if (BigInt(available) < BigInt(quote.conversion.netOutput))
      return "The provider has insufficient shared capacity for this amount.";
    if (quote.pricing === "fixed" && !quote.fixedAccepted)
      return "Waiting for the provider to accept this fixed price.";
    return "";
  }
  private currentView(quote: ProviderQuote, provider: Provider): ProviderQuote {
    const unavailableReason = this.availability(quote, provider);
    return {
      ...quote, unavailableReason,
      termsKey: quote.marketError ? undefined : termsKey(quote),
      canAcceptFixed: quote.providerOwn && quote.pricing === "fixed" && !quote.fixedAccepted
        && !this.availability({ ...quote, fixedAccepted: true }, provider),
      canReserve: quote.own && !quote.watchOnly && !quote.execution && !unavailableReason,
    };
  }
  quote(actor: string, id: string): ProviderQuote {
    this.expire();
    const row = this.quoteRow(id),
      provider = this.row(row.provider);
    if (row.actor !== actor && provider.actor !== actor)
      throw new NotFound("This quote belongs to another exchange.");
    const saved = JSON.parse(row.record) as ProviderQuote;
    if (saved.watchOnly && row.actor !== actor) throw new NotFound("This price watch is private.");
    // Records written before fee versioning used the original ten-CKB policy.
    saved.feePolicy ??= LEGACY_FEE_POLICY;
    saved.feeAmount ??= saved.conversion.from === "CKB" || saved.conversion.to === "CKB" ? feeForPolicy(saved.feePolicy) : 0;
    const unavailableReason =
      row.state === "quoted"
        ? this.availability(saved, this.view(actor, provider))
        : row.state === "expired"
          ? "This quote expired. Request a fresh one."
          : "";
    return {
      ...saved,
      state: row.state,
      expiresAt: row.expires,
      own: row.actor === actor,
      providerOwn: provider.actor === actor,
      unavailableReason,
      canReserve:
        row.actor === actor && row.state === "quoted" && !saved.pricing && !unavailableReason,
      canCancel: row.state === "quoted" || row.state === "held",
    };
  }
  async liveQuote(actor: string, id: string): Promise<ProviderQuote> {
    let quote = this.quote(actor, id);
    if (quote.state !== "quoted" || !quote.pricing) return quote;
    if (quote.pricing === "market") {
      const snapshot = await this.priceSnapshot();
      // The user or the provider may have closed or reserved it during the network read.
      quote = this.quote(actor, id);
      if (quote.state !== "quoted") return quote;
      const provider = this.get(actor, quote.provider);
      quote = { ...quote, providerName: provider.name, providerVersion: provider.version };
      const c = quote.conversion;
      try {
        if (!snapshot) throw new PriceUnavailable("Waiting for fresh market prices. Your quote will update automatically.");
        const conversion = referenceConversion(snapshot, { from: c.from, to: c.to, amount: c.input, feeBps: provider.feeBps }, this.clock());
        quote = { ...quote, conversion, recipientNet: recipientAmount(conversion, quote.feeAmount), marketError: undefined };
      } catch (error) {
        if (!(error instanceof PriceUnavailable || error instanceof InputError)) throw error;
        quote = { ...quote, marketError: error.message };
      }
    }
    return this.currentView(quote, this.get(actor, quote.provider));
  }
  private async priceSnapshot() {
    try {
      return await this.prices.read();
    } catch {
      return null;
    }
  }
  quotes(actor: string, provider?: string, offset = 0, role?: string) {
    this.expire();
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
      throw new InputError("Invalid quote page.");
    if (role !== undefined && role !== "incoming" && role !== "outgoing")
      throw new InputError("Choose incoming or outgoing requests.");
    // Count both sides of this account before paging. Watches are private to their creator.
    const scope = "(q.actor=? OR (p.actor=? AND COALESCE(json_extract(q.record,'$.watchOnly'),0)=0))";
    const source = " FROM provider_quotes q JOIN provider_ifs p ON p.id=q.provider WHERE " + scope;
    const counts = this.store.db.prepare(
      "SELECT count(*) AS total, count(CASE WHEN q.actor=? THEN 1 END) AS outgoing" + source,
    ).get(actor, actor, actor)!;
    const outgoing = Number(counts.outgoing);
    const incoming = Number(counts.total) - outgoing;
    const query = source + (provider ? " AND q.provider=?" : "") +
      (role === "incoming" ? " AND p.actor=?" : role === "outgoing" ? " AND q.actor=?" : "");
    const args = [actor, actor, ...(provider ? [provider] : []), ...(role ? [actor] : [])];
    const total = provider
      ? Number(this.store.db.prepare("SELECT count(*) n" + query).get(...args)!.n)
      : role === "incoming" ? incoming : role === "outgoing" ? outgoing : Number(counts.total);
    const rows = this.store.db.prepare(
      "SELECT q.id" + query +
        " ORDER BY CASE q.state WHEN 'held' THEN 0 ELSE 1 END,q.rowid DESC LIMIT 20 OFFSET ?",
    ).all(...args, offset);
    return {
      items: rows.map((row) => this.quote(actor, String(row.id))),
      counts: { incoming, outgoing },
      total, offset, limit: 20,
    };
  }
  async estimate(actor: string, input: Input) {
    const prior = this.existing(actor, "estimate", input);
    if (prior.result) return this.quote(actor, prior.result.id);
    // Validate basic request before a network read; recheck mutable state in the transaction afterward.
    const id = field(input.id, "provider IF"),
      version = revision(input.version),
      from = priceAsset(input.from),
      to = priceAsset(input.to),
      amount = units(input.amount),
      minimum =
        input.minimum == null || input.minimum === ""
          ? "0"
          : units(input.minimum, true);
    const pricing = input.pricing;
    const execution = input.execution;
    const watch = input.watchOnly === true;
    if (watch && (pricing !== "market" || execution)) throw new InputError("A price watch follows the market without reserving funds.");
    if (execution !== undefined && (execution !== "fiber-held-v1" ||
        (pricing !== "fixed" && (pricing !== "market" || minimum === "0"))))
      throw new InputError("Choose an exact receive amount or a positive minimum for a funded market order.");
    if (pricing !== undefined && pricing !== "market" && pricing !== "fixed")
      throw new InputError("Choose a market or fixed price.");
    if (from === to) throw new InputError("Choose two different currencies.");
    if (pricing !== "fixed" && input.fixedOutput != null && input.fixedOutput !== "")
      throw new InputError("Choose a fixed price to enter an exact receive amount.");
    const fixedOutput = pricing === "fixed" ? units(input.fixedOutput) : undefined;
    if (fixedOutput && minimum !== "0")
      throw new InputError("Choose a fixed amount or a market minimum.");
    const current = this.get(actor, id);
    if (current.own)
      throw new Denied("Use another participant to request a provider quote.");
    if (current.version !== version || current.state !== "open")
      throw new Conflict(
        "This provider IF changed or is paused. Refresh it first.",
      );
    if (!current.inputs.includes(from) || !current.outputs.some(o => o.asset === to))
      throw new InputError("This currency branch is not offered.");
    const prices = pricing === "fixed" ? null : await this.priceSnapshot();
    const saved = this.once(actor, "estimate", input, () => {
      const row = this.row(id);
      if (row.version !== version || row.state !== "open")
        throw new Conflict(
          "This provider IF changed while prices loaded. Refresh it first.",
        );
      const provider = this.view(actor, row);
      if (
        !provider.inputs.includes(from) ||
        !provider.outputs.some((o) => o.asset === to)
      )
        throw new InputError("This currency branch is not offered.");
      const since = new Date(this.clock() - 3600000).toISOString();
      if (
        Number(
          this.store.db
            .prepare(
              "SELECT count(*) n FROM provider_quotes WHERE actor=? AND created>?",
            )
            .get(actor, since)!.n,
        ) >= 100
      )
        throw new Conflict(
          "Quote limit reached. Reuse your current quote or try again later.",
        );
      const branch = { from, to, amount, feeBps: provider.feeBps };
      if (execution === "fiber-held-v1") {
        // Market orders can wait for a better price, but the minimum must fit the advertised balance.
        const issue = orderLimitIssue({ ...branch, target: fixedOutput ?? minimum,
          available: provider.outputs.find(o => o.asset === to)!.available });
        if (issue) throw new InputError(issue);
      }
      let marketError: string | undefined;
      let conversion = proposedConversion(branch, fixedOutput);
      if (pricing !== "fixed") {
        try {
          if (!prices) throw new PriceUnavailable("Waiting for fresh market prices. Your quote will update automatically.");
          conversion = referenceConversion(prices, branch, this.clock());
        } catch (error) {
          if (pricing !== "market" || !(error instanceof PriceUnavailable)) throw error;
          marketError = error.message;
        }
      }
      const feeAmount = from === "CKB" || to === "CKB" ? FIT_FEE : 0;
      const recipientNet = recipientAmount(conversion, feeAmount);
      if (!pricing && (recipientNet === "0" || BigInt(recipientNet) < BigInt(minimum)))
        throw new Conflict(
          "The amount after fees is below the recipient minimum.",
        );
      if (
        !pricing && BigInt(conversion.netOutput) >
        BigInt(provider.outputs.find((o) => o.asset === to)!.available)
      )
        throw new Conflict(
          "This branch does not have enough declared capacity. Try a smaller amount or another provider.",
        );
      const quote: ProviderQuote = {
        id: randomUUID(),
        provider: id,
        providerName: provider.name,
        providerVersion: version,
        feePolicy: FEE_POLICY,
        feeAmount,
        state: "quoted",
        conversion,
        pricing,
        ...(execution === "fiber-held-v1" ? { execution } : {}),
        ...(watch ? {watchOnly:true as const} : {}),
        fixedOutput,
        fixedAccepted: pricing === "fixed" ? false : undefined,
        marketError,
        recipientNet,
        minimum,
        created: new Date(this.clock()).toISOString(),
        expiresAt: pricing ? "" : conversion.expiresAt,
        own: true,
        providerOwn: false,
        settlementEnabled: false,
        planningOnly: true,
        unavailableReason: "",
        canReserve: true,
        canCancel: true,
      };
      this.store.db
        .prepare("INSERT INTO provider_quotes VALUES(?,?,?,?,?,?,?)")
        .run(
          quote.id,
          id,
          actor,
          quote.state,
          quote.created,
          quote.expiresAt,
          JSON.stringify(quote),
        );
      return { id: quote.id };
    });
    const quote = this.quote(actor, saved.id);
    return quote.state === "quoted" && quote.pricing ? this.currentView(quote, this.get(actor, id)) : quote;
  }
  acceptFixed(actor: string, input: Input) {
    const saved = this.once(actor, "accept-fixed", input, () => {
      const quote = this.quote(actor, field(input.id, "quote"));
      if (quote.execution) throw new Conflict("Open the funded order to approve the exact exchange.");
      if (!quote.providerOwn) throw new Denied("Only this provider can accept a fixed price.");
      if (quote.state !== "quoted" || quote.pricing !== "fixed")
        throw new Conflict("This fixed price is no longer open.");
      if (input.confirm !== true || !input.termsKey || input.termsKey !== termsKey(quote))
        throw new Conflict("Review the exact fixed amounts before accepting.");
      const accepted = { ...quote, fixedAccepted: true };
      const reason = this.availability(accepted, this.get(actor, quote.provider));
      if (reason) throw new Conflict(reason);
      this.store.db.prepare("UPDATE provider_quotes SET record=json_set(record,'$.fixedAccepted',json('true')) WHERE id=?")
        .run(quote.id);
      return { id: quote.id };
    });
    return this.quote(actor, saved.id);
  }
  async reserveLive(actor: string, input: Input) {
    const prior = this.existing(actor, "reserve", input);
    if (prior.result) return this.quote(actor, prior.result.id);
    const quote = this.quote(actor, field(input.id, "quote"));
    if (!quote.own) throw new Denied("Only the requester can reserve this capacity.");
    if (!quote.pricing || quote.state !== "quoted") return this.reserve(actor, input);
    const displayed = await this.liveQuote(actor, quote.id);
    return this.hold(actor, input, displayed);
  }
  reserve(actor: string, input: Input) {
    return this.hold(actor, input);
  }
  private hold(actor: string, input: Input, displayed?: ProviderQuote) {
    const saved = this.once(actor, "reserve", input, () => {
      const row = this.quoteRow(field(input.id, "quote")),
        stored = this.quote(actor, row.id),
        provider = this.row(row.provider);
      if (stored.execution) throw new Conflict("A funded order uses its own payment approvals.");
      if (stored.watchOnly) throw new Conflict("Choose a currency exchange to place an order. This watch only follows the price.");
      if (row.actor !== actor)
        throw new Denied("Only the requester can reserve this capacity.");
      if (stored.state === "held") return { id: row.id };
      if (stored.state !== "quoted")
        throw new Conflict(
          "This quote expired or was cancelled. Request a new one.",
        );
      if (
        provider.state !== "open" ||
        provider.version !== (displayed?.providerVersion ?? stored.providerVersion)
      )
        throw new Conflict("Provider terms changed. Request a fresh quote.");
      const quote = displayed ?? stored;
      if (stored.pricing) {
        if (!displayed || !quote.termsKey || quote.termsKey !== input.termsKey)
          throw new Conflict(quote.marketError || "The price changed. Review the latest amounts before reserving.");
        if (stored.pricing === "market" && Date.parse(quote.conversion.expiresAt) <= this.clock())
          throw new Conflict("Checking the latest market price. Review the refreshed amounts.");
        const reason = this.availability(quote, this.view(actor, provider));
        if (reason) throw new Conflict(reason);
      }
      if (input.confirm !== true)
        throw new InputError(
          "Confirm this is a reservation of declared capacity, not funds.",
        );
      if (
        this.store.db
          .prepare(
            "SELECT id FROM provider_quotes WHERE actor=? AND provider=? AND state IN ('held','committed')",
          )
          .get(actor, provider.id)
      )
        throw new Conflict(
          "You already reserved a branch from this provider. Release it before choosing another.",
        );
      if (
        Number(
          this.store.db
            .prepare(
              "SELECT count(*) n FROM provider_quotes WHERE actor=? AND state IN ('held','committed')",
            )
            .get(actor)!.n,
        ) >= 5
      )
        throw new Conflict(
          "Keep at most five active reservations. Release one first.",
        );
      const available =
        this.view(actor, provider).outputs.find(
          (o) => o.asset === quote.conversion.to,
        )?.available ?? "0";
      if (BigInt(available) < BigInt(quote.conversion.netOutput))
        throw new Conflict(
          "Another request used this shared capacity. Request a fresh quote.",
        );
      const expiresAt = stored.pricing ? new Date(this.clock() + HOLD_MS).toISOString() : stored.expiresAt;
      this.store.db.prepare("UPDATE provider_quotes SET state='held',expires=?,record=? WHERE id=?")
        .run(expiresAt, JSON.stringify({ ...quote, expiresAt, termsKey: undefined }), row.id);
      return { id: row.id };
    });
    return this.quote(actor, saved.id);
  }
  cancel(actor: string, input: Input) {
    const saved = this.once(actor, "cancel", input, () => {
      const row = this.quoteRow(field(input.id, "quote"));
      if (this.quote(actor, row.id).execution)
        throw new Conflict("Cancel this funded order from the order so its payments can be reconciled.");
      if (row.state === "committed")
        throw new Conflict(
          "This quote is an approved Fit. Resolve its payment state before releasing capacity.",
        );
      if (row.state === "held" || row.state === "quoted")
        this.store.db
          .prepare("UPDATE provider_quotes SET state='cancelled' WHERE id=?")
          .run(row.id);
      return { id: row.id };
    });
    return this.quote(actor, saved.id);
  }
}
