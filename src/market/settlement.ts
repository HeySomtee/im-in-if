import { createHash, randomUUID } from "node:crypto";
import { field, InputError } from "../matching/model.ts";
import type { Fit, Order } from "../matching/model.ts";
import { verifyFit } from "../matching/search.ts";
import { CKB_RESOURCE } from "../matching/fee.ts";
import { Store, Conflict, Denied, NotFound } from "../server/store.ts";
import type { Negotiation } from "../server/negotiation.ts";
import type { FiberService } from "../payments/service.ts";
import type { FiberAsset } from "../payments/assets.ts";
import { sameAsset } from "../payments/assets.ts";
import type { Providers, ProviderQuote, Inventory } from "./providers.ts";
import { PRICE_ASSETS } from "./prices.ts";
type Plan = {
  id: string;
  quote: string;
  provider: string;
  providerActor: string;
  requester: string;
  room: string;
  opening: string | null;
  openingVersion: number | null;
  members: Order[];
  existing: string[];
  fit: Fit;
  assets: FiberAsset[];
  expiresAt: string;
  createdAt: string;
  voters: string[];
  state: "review" | "committed";
  digest: string;
};
export class ProviderSettlements {
  private store: Store;
  private providers: Providers;
  private fiber: FiberService;
  private negotiation: Negotiation;
  constructor(
    store: Store,
    providers: Providers,
    fiber: FiberService,
    negotiation: Negotiation,
  ) {
    this.store = store;
    this.providers = providers;
    this.fiber = fiber;
    this.negotiation = negotiation;
    store.db.exec(
      "CREATE TABLE IF NOT EXISTS provider_fits(id TEXT PRIMARY KEY,quote TEXT UNIQUE NOT NULL,record TEXT NOT NULL);",
    );
  }
  private row(id: string) {
    const row = this.store.db
      .prepare("SELECT record FROM provider_fits WHERE id=?")
      .get(id);
    if (!row) throw new NotFound("This currency Fit is unavailable.");
    return JSON.parse(String(row.record)) as Plan;
  }
  private save(plan: Plan) {
    this.store.db
      .prepare(
        "INSERT INTO provider_fits VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET record=excluded.record",
      )
      .run(plan.id, plan.quote, JSON.stringify(plan));
  }
  private asset(symbol: keyof typeof PRICE_ASSETS) {
    const asset = this.fiber.assets.find((a) => a.symbol === symbol);
    if (!asset || asset.decimals !== PRICE_ASSETS[symbol].decimals)
      throw new Conflict(
        `${symbol} needs a configured exact testnet asset with verified decimals before settlement.`,
      );
    return asset;
  }
  private validate(plan: Plan, quote = this.providers.quote(plan.requester, plan.quote)) {
    if (plan.state !== "review") return quote;
    if (quote.state !== "held" || Date.parse(plan.expiresAt) <= Date.now())
      throw new Conflict(
        "This reservation expired or was released. Request a fresh quote.",
      );
    if (
      plan.assets.some(
        (a) => !this.fiber.assets.some((current) => sameAsset(a, current)),
      )
    )
      throw new Conflict(
        "Asset configuration changed. Review a new exact-asset quote.",
      );
    if (plan.opening) {
      const opening = this.negotiation.get(
        plan.requester,
        plan.opening,
      ).opening;
      if (
        opening.version !== plan.openingVersion ||
        opening.stale ||
        opening.state !== "open"
      )
        throw new Conflict("The Opening changed. Review a new proposal.");
    }
    for (const member of plan.members.filter((o) =>
      plan.existing.includes(o.id),
    )) {
      const row = this.store.db
        .prepare("SELECT actor,terms,state FROM offers WHERE id=?")
        .get(member.id);
      if (!row || row.actor !== member.actor || row.state !== "open")
        throw new Conflict(
          "A participant changed or committed their IF elsewhere.",
        );
      const terms = JSON.parse(String(row.terms));
      if (
        JSON.stringify(terms) !==
        JSON.stringify({
          give: member.give,
          need: member.need,
          from: member.from,
          until: member.until,
        })
      )
        throw new Conflict("An IF no longer matches these terms.");
    }
    const fit = verifyFit(plan.members, undefined, this.store.personalPayments, plan.fit.fee?.policy);
    if (fit?.checkout && !plan.fit.checkout)
      throw new Conflict("Payment terms changed. Release this reservation and request a fresh quote.");
    if (!fit || JSON.stringify(fit) !== JSON.stringify(plan.fit))
      throw new Conflict("These conditions no longer form this exact Fit.");
    return quote;
  }
  create(actor: string, input: Record<string, unknown>) {
    const id = field(input.quote, "quote"),
      openingId = input.opening ? field(input.opening, "Opening") : null;
    const quote = this.providers.quote(actor, id);
    if (!quote.own)
      throw new Denied("Only the requester can prepare this currency Fit.");
    const previous = this.store.db
      .prepare("SELECT id FROM provider_fits WHERE quote=?")
      .get(id);
    if (previous) {
      const old = this.row(String(previous.id));
      if (old.opening !== openingId)
        throw new Conflict("This quote already belongs to another proposal.");
      return this.get(actor, old.id);
    }
    if (quote.state !== "held")
      throw new Conflict("Reserve this quote before preparing settlement.");
    const from = this.asset(quote.conversion.from),
      to = this.asset(quote.conversion.to);
    const provider = this.store.db
      .prepare("SELECT actor FROM provider_ifs WHERE id=?")
      .get(quote.provider)!;
    const providerActor = String(provider.actor),
      room = openingId
        ? this.negotiation.get(actor, openingId).opening.room
        : "currency-exchanges";
    const grossOutput = Number(quote.conversion.netOutput),
      output = grossOutput - (to.resource === CKB_RESOURCE ? quote.feeAmount : 0),
      inputAmount = Number(quote.conversion.input);
    if (output <= 0 || BigInt(output) < BigInt(quote.minimum))
      throw new Conflict(
        "The recipient minimum is not met after the provider and protocol fees. Request a fresh quote.",
      );
    if (
      grossOutput > 1e12 ||
      inputAmount + (from.resource === CKB_RESOURCE ? quote.feeAmount : 0) > 1e12
    )
      throw new InputError(
        "This quote exceeds the amount limit after the CKB fee.",
      );
    const until = quote.expiresAt,
      providerOrder: Order = {
        id: randomUUID(),
        actor: providerActor,
        room,
        name: quote.providerName,
        give: [{ resource: to.resource, quantity: grossOutput }],
        need: [{ resource: from.resource, quantity: inputAmount }],
        from: null,
        until,
      };
    let members: Order[],
      existing: string[] = [],
      openingVersion: number | null = null;
    if (openingId) {
      const opening = this.negotiation.get(actor, openingId).opening;
      if (
        opening.stale ||
        opening.state !== "open" ||
        !opening.members.some((o) => o.actor === actor)
      )
        throw new Conflict("Choose an active Opening containing your own IF.");
      openingVersion = opening.version;
      existing = opening.members.map((o) => o.id);
      members = opening.members.map(
        ({ id, actor, room, name, give, need, from, until }) => ({
          id,
          actor,
          room,
          name,
          give,
          need,
          from,
          until,
        }),
      );
      if (members.some((o) => o.actor === providerActor))
        throw new Conflict("The provider already has an IF in this proposal.");
      members.push(providerOrder);
    } else
      members = [
        {
          id: randomUUID(),
          actor,
          room,
          name: `Receive ${to.label}`,
          give: [
            {
              resource: from.resource,
              quantity:
                inputAmount + (from.resource === CKB_RESOURCE ? quote.feeAmount : 0),
            },
          ],
          need: [{ resource: to.resource, quantity: output }],
          from: null,
          until,
        },
        providerOrder,
      ];
    const fit = verifyFit(members, undefined, this.store.personalPayments, quote.feePolicy);
    if (!fit)
      throw new Conflict(
        "This provider branch does not cover all conditions and the approved success fee. Adjust the Opening or request another quote.",
      );
    const providerOut = fit.transfers
      .filter((t) => t.from === providerOrder.id && t.resource === to.resource)
      .reduce((n, t) => n + t.quantity, 0);
    const providerIn = fit.transfers
      .filter((t) => t.to === providerOrder.id && t.resource === from.resource)
      .reduce((n, t) => n + t.quantity, 0);
    if (
      providerOut !== grossOutput ||
      providerIn !==
        inputAmount +
          (fit.fee?.recipient === providerOrder.id ? fit.fee.amount : 0)
    )
      throw new Conflict(
        "The selected Fit does not preserve the exact provider quote. Choose another quote or adjust the proposal.",
      );
    members.forEach((member) => this.store.validateAssets(member));
    const paymentAssets = [...new Set(fit.transfers.map((t) => t.resource))]
      .map((resource) => this.fiber.assets.find((a) => a.resource === resource))
      .filter((a): a is FiberAsset => !!a);
    const plan: Plan = {
      id: randomUUID(),
      quote: id,
      provider: quote.provider,
      providerActor,
      requester: actor,
      room,
      opening: openingId,
      openingVersion,
      members,
      existing,
      fit,
      assets: paymentAssets,
      expiresAt: until,
      createdAt: new Date().toISOString(),
      voters: [],
      state: "review",
      digest: "",
    };
    plan.digest = createHash("sha256")
      .update(
        JSON.stringify({ fit, members, assets: plan.assets, expiresAt: until }),
      )
      .digest("hex");
    this.store.transaction(() => {
      const current = this.providers.quote(actor, id);
      if (current.state !== "held")
        throw new Conflict("This reservation is no longer held.");
      const available = this.providers
        .get(actor, quote.provider)
        .outputs.find((o) => o.asset === quote.conversion.to)!.available;
      if (
        BigInt(available) + BigInt(quote.conversion.netOutput) <
        BigInt(grossOutput)
      )
        throw new Conflict(
          "The provider needs extra CKB capacity for the protocol fee.",
        );
      const row = this.store.db
        .prepare("SELECT record FROM provider_quotes WHERE id=?")
        .get(id)!;
      const saved = JSON.parse(String(row.record));
      saved.heldOutput = String(grossOutput);
      this.store.db
        .prepare("UPDATE provider_quotes SET record=? WHERE id=?")
        .run(JSON.stringify(saved), id);
      this.save(plan);
    });
    return this.get(actor, plan.id);
  }
  get(actor: string, id: string) {
    const plan = this.row(id);
    if (!plan.members.some((o) => o.actor === actor))
      throw new NotFound("This currency Fit belongs to other participants.");
    const quoteTerms = this.providers.quote(plan.requester, plan.quote);
    let reason = "";
    try {
      this.validate(plan, quoteTerms);
    } catch (e) {
      reason = (e as Error).message;
    }
    return {
      ...plan,
      actor,
      canApprove:
        plan.state === "review" && !reason && !plan.voters.includes(actor),
      canCancel: plan.state === "review" && quoteTerms.canCancel,
      reason,
      quoteTerms,
      atomic: false,
    };
  }
  list(actor: string, offset = 0) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000)
      throw new InputError("Invalid page.");
    const where =
      "EXISTS(SELECT 1 FROM json_each(json_extract(record,'$.members')) m WHERE json_extract(m.value,'$.actor')=?)";
    const total = Number(
      this.store.db
        .prepare("SELECT count(*) n FROM provider_fits WHERE " + where)
        .get(actor)!.n,
    );
    const rows = this.store.db
      .prepare(
        "SELECT id FROM provider_fits WHERE " +
          where +
          " ORDER BY rowid DESC LIMIT 20 OFFSET ?",
      )
      .all(actor, offset);
    return {
      items: rows.map((r) => this.get(actor, String(r.id))),
      total,
      offset,
      limit: 20,
    };
  }
  async readiness(actor: string, id: string) {
    const plan = this.row(id);
    this.get(actor, id);
    this.validate(plan);
    const checked: Awaited<ReturnType<FiberService["checkRoute"]>>[] = [];
    if (plan.fit.checkout) {
      // Each payer checks liquidity from their own wallet when paying its exact invoice.
      if (!this.fiber.capabilities().configured) throw new Conflict("The testnet treasury is unavailable. Try again before approving.");
      return { checked, personal: true, checkedAt: new Date().toISOString(), reserved: false };
    }
    for (const transfer of plan.fit.transfers) {
      const asset = plan.assets.find((a) => a.resource === transfer.resource);
      if (!asset) {
        if (this.store.isMonetary(transfer.resource))
          throw new Conflict("A monetary asset is not configured.");
        continue;
      }
      const from = plan.members.find((o) => o.id === transfer.from)!,
        to = plan.members.find((o) => o.id === transfer.to)!;
      checked.push(
        await this.fiber.checkRoute(
          from.actor,
          to.actor,
          transfer.quantity,
          asset,
        ),
      );
    }
    return { checked, personal: false, checkedAt: new Date().toISOString(), reserved: false };
  }
  async approve(actor: string, input: Record<string, unknown>) {
    const id = field(input.id, "currency Fit");
    let plan = this.row(id);
    this.get(actor, id);
    if (plan.state === "committed") return this.get(actor, id);
    if (input.confirm !== true || input.digest !== plan.digest)
      throw new InputError(
        "Review and approve these exact assets and transfers.",
      );
    await this.readiness(actor, id);
    return this.store.transaction(() => {
      plan = this.row(id);
      if (plan.state === "committed") return this.get(actor, id);
      this.validate(plan);
      if (!plan.voters.includes(actor)) plan.voters.push(actor);
      if (plan.voters.length === plan.members.length) {
        this.store.db
          .prepare(
            "INSERT OR IGNORE INTO rooms(id,name,description,sample) VALUES(?,?,?,0)",
          )
          .run(
            plan.room,
            "Currency exchanges",
            "Agreed provider exchanges with exact assets and individual Fiber payments.",
          );
        for (const o of plan.members) {
          if (!plan.existing.includes(o.id)) {
            const { id, actor, room, name, ...terms } = o;
            this.store.db
              .prepare(
                "INSERT INTO offers(id,room,actor,name,terms,state) VALUES(?,?,?,?,?,'committed')",
              )
              .run(id, room, actor, name, JSON.stringify(terms));
            for (const side of ["give", "need"] as const)
              for (const lot of o[side])
                this.store.db
                  .prepare("INSERT INTO offer_lots VALUES(?,?,?)")
                  .run(id, side, lot.resource);
          } else
            this.store.db
              .prepare("UPDATE offers SET state='committed' WHERE id=?")
              .run(o.id);
          this.store.db
            .prepare("INSERT OR IGNORE INTO votes VALUES(?,?)")
            .run(plan.fit.id, o.actor);
        }
        this.store.db
          .prepare("INSERT INTO deals VALUES(?,?)")
          .run(
            plan.fit.id,
            JSON.stringify({
              fit: plan.fit,
              members: plan.members,
              acceptedAt: new Date().toISOString(),
            }),
          );
        this.store.db
          .prepare("UPDATE provider_quotes SET state='committed' WHERE id=?")
          .run(plan.quote);
        plan.state = "committed";
      }
      this.save(plan);
      return this.get(actor, id);
    });
  }
  cancel(actor: string, id: string) {
    const plan = this.row(id);
    this.get(actor, id);
    if (plan.state === "committed")
      throw new Conflict(
        "Payments may be in flight. This approved commitment cannot be released as a planning hold.",
      );
    this.store.db
      .prepare(
        "UPDATE provider_quotes SET state='cancelled' WHERE id=? AND state IN ('quoted','held')",
      )
      .run(plan.quote);
    return this.get(actor, id);
  }
  async syncPersonalInventory() {
    const rows = this.store.db.prepare(`
      SELECT p.id, p.record, c.state FROM provider_fits p
      JOIN provider_quotes q ON q.id=p.quote AND q.state='committed'
      JOIN checkout_runs c ON c.agreement=json_extract(p.record,'$.fit.id')
      WHERE c.state IN ('complete','cancelled')
    `).all();
    for (const row of rows) {
      const plan = JSON.parse(String(row.record)) as Plan;
      if (row.state === "cancelled") {
        this.store.db.prepare("UPDATE provider_quotes SET state='cancelled' WHERE id=? AND state='committed'").run(plan.quote);
      } else await this.reconcile(plan.requester, String(row.id));
    }
  }
  async reconcile(actor: string, id: string) {
    const plan = this.row(id);
    this.get(actor, id);
    if (plan.state !== "committed") return this.get(actor, id);
    const paid = plan.fit.checkout
      ? this.fiber.personal.completed(plan.fit.id)
      : (await this.fiber.snapshot(actor, plan.fit.id)).agreement?.paymentsComplete;
    if (!paid) return this.get(actor, id);
    this.store.transaction(() => {
      const row = this.store.db
        .prepare("SELECT state,record FROM provider_quotes WHERE id=?")
        .get(plan.quote)!;
      if (row.state !== "committed") return;
      const quote = JSON.parse(String(row.record)) as ProviderQuote;
      const provider = this.store.db
        .prepare("SELECT inventory FROM provider_ifs WHERE id=?")
        .get(plan.provider)!;
      const inventory = JSON.parse(String(provider.inventory)) as Inventory[];
      const output = inventory.find((o) => o.asset === quote.conversion.to)!;
      output.capacity = String(
        BigInt(output.capacity) -
          BigInt(quote.heldOutput ?? quote.conversion.netOutput),
      );
      if (BigInt(output.capacity) < 0n)
        throw new Conflict("Reserved provider inventory is inconsistent.");
      this.store.db
        .prepare(
          "UPDATE provider_ifs SET inventory=?,version=version+1 WHERE id=?",
        )
        .run(JSON.stringify(inventory), plan.provider);
      this.store.db
        .prepare("UPDATE provider_quotes SET state='fulfilled' WHERE id=?")
        .run(plan.quote);
    });
    return this.get(actor, id);
  }
}
export type CurrencyFit = ReturnType<ProviderSettlements["get"]>;
