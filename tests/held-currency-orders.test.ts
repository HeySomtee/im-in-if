import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Store } from "../src/server/store.ts";
import { Providers } from "../src/market/providers.ts";
import type { PriceSnapshot } from "../src/market/prices.ts";
import { HeldCurrencyOrders } from "../src/market/held-orders.ts";
import { nativeCkb, tokenAsset, type FiberAsset } from "../src/payments/assets.ts";
import type {
  BoundOrderInvoice,
  OrderRail,
  RailHoldState,
  RailSendState,
} from "../src/payments/order-rail.ts";
import { hostedOrderRail } from "../src/payments/order-rail.ts";
import { FIBER_VERSION, TESTNET_CHAIN } from "../src/payments/rpc.ts";
import { scriptBytes } from "../src/payments/assets.ts";
import { orderInvoiceReference, roleAmounts, type OrderRole } from "../src/market/held-order-types.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";

const token = tokenAsset({
  symbol: "CWBTC",
  label: "cWBTC",
  typeScript: cwbtcTypeScript,
  network: "CKB testnet",
  decimals: 8,
  source: "https://faucet-cwbtc.ckb.dev/",
});
const fixtureDollar = tokenAsset({
  symbol: "USDT",
  label: "Fixture dollar",
  typeScript: { ...cwbtcTypeScript, args: "0xabcd" },
  decimals: 6,
  network: "CKB testnet",
  source: "https://example.org/test-only",
});
const buyer = "customer",
  seller = "provider";
const node = (role: OrderRole) => (role === "provider" ? "03" + "e9".repeat(32) : "02" + "b0".repeat(32));
const digest = (s: string) => "0x" + createHash("sha256").update(s).digest("hex");
class TestRail implements OrderRail {
  holdsReachable?: OrderRail["holdsReachable"];
  holds = new Map<
    string,
    { state: RailHoldState; amount: string; binding: BoundOrderInvoice; base: string }
  >();
  sends = new Map<string, RailSendState>();
  invoices = new Map<string, { bound: BoundOrderInvoice; amount: string; asset: string }>();
  paid = new Set<string>();
  captures: string[] = [];
  expires = Date.now() + 10 * 86400_000;
  loseSend = false;
  loseCapture = false;
  rejectCapture = "";
  stayPending = false;
  make(node: string, amount: string, asset: FiberAsset, reference: string) {
    const invoice = "fixture-" + randomUUID(),
      bound = { invoice, hash: digest(invoice), node, expires: this.expires, reference };
    this.invoices.set(invoice, { bound, amount, asset: asset.resource });
    return invoice;
  }
  async bind(invoice: string, node: string, amount: string, asset: FiberAsset, ref: string) {
    const r = this.invoices.get(invoice);
    if (
      !r ||
      r.bound.node !== node ||
      r.amount !== amount ||
      r.asset !== asset.resource ||
      r.bound.reference !== ref
    )
      throw Error("Wrong bound payout");
    return r.bound;
  }
  async prepare(hash: string, amount: string, asset: FiberAsset, reference: string) {
    const seen = this.holds.get(hash);
    if (seen) return seen.binding;
    const binding = {
      hash,
      invoice: "hold-" + hash,
      reference,
      node: "02" + "3a".repeat(32),
      expires: this.expires,
    };
    this.holds.set(hash, { state: "open", binding, amount, base: asset.resource });
    return binding;
  }
  async holdState(b: BoundOrderInvoice) {
    return this.holds.get(b.hash)!.state;
  }
  async capture(hash: string, secret: string) {
    const lock = this.holds.get(hash)!;
    if (lock.state === "paid") return;
    if (hash === this.rejectCapture) {
      lock.state = "expired";
      throw Error("TLC expired");
    }
    assert.equal(lock.state, "held");
    assert.equal(
      "0x" +
        createHash("sha256")
          .update(Buffer.from(secret.slice(2), "hex"))
          .digest("hex"),
      hash,
    );
    this.captures.push(hash);
    lock.state = "paid";
    if (this.loseCapture) {
      this.loseCapture = false;
      throw Error("Lost capture response");
    }
  }
  async release(hash: string): Promise<void | "confirming"> {
    const lock = this.holds.get(hash)!;
    if (lock.state !== "paid") lock.state = "cancelled";
  }
  async sendState(hash: string): Promise<RailSendState> {
    return this.sends.get(hash) ?? "unknown";
  }
  offlineNodes = new Set<string>();
  async canSend(invoice: BoundOrderInvoice) {
    return !this.offlineNodes.has(invoice.node);
  }
  async send(invoice: string) {
    const r = this.invoices.get(invoice)!;
    if (this.stayPending) {
      this.sends.set(r.bound.hash, "pending");
      return;
    }
    assert(!this.paid.has(r.bound.hash), "Already delivered this invoice");
    this.paid.add(r.bound.hash);
    this.sends.set(r.bound.hash, "paid");
    if (this.loseSend) {
      this.loseSend = false;
      throw Error("Lost dispatch response");
    }
  }
}
async function setup(
  pricing: "fixed" | "market" = "fixed",
  minimum = "145",
  pair: {
    from: "CKB" | "CWBTC";
    to: "CWBTC" | "CKB" | "USDT";
    input: string;
    fixed: string;
    capacity: string;
  } = { from: "CKB", to: "CWBTC", input: "5000000000", fixed: "146", capacity: "9000000" },
) {
  const path = join(mkdtempSync(join(tmpdir(), "if-currency-order-")), "qa.db"),
    store = new Store(path),
    rail = new TestRail();
  let now = Date.now(),
    usd = 3,
    offline = false;
  const feed = {
    async read(): Promise<PriceSnapshot> {
      if (offline) throw Error("Feed offline");
      const points = (["CKB", "CWBTC"] as const).map((asset) => {
        const value = asset === "CKB" ? usd : 1000000;
        const sources = (["CoinPaprika", "CoinGecko"] as const).map((provider) => ({
          provider,
          usdE12: String(BigInt(value) * 10n ** 12n),
          updatedAt: new Date(now).toISOString(),
        }));
        return { asset, status: "confirmed" as const, sources, reference: sources[0], disagreementBps: 0 };
      });
      return {
        checkedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 60000).toISOString(),
        assets: points,
        referenceOnly: true,
      };
    },
  };
  const providers = new Providers(store, feed, () => now);
  const provider = providers.save(seller, {
    requestId: randomUUID(),
    name: "Test desk",
    inputs: [pair.from],
    outputs: [{ asset: pair.to, capacity: pair.capacity }],
    feeBps: 0,
  });
  const q = await providers.estimate(buyer, {
    requestId: randomUUID(),
    id: provider.id,
    version: provider.version,
    execution: "fiber-held-v1",
    pricing,
    from: pair.from,
    to: pair.to,
    amount: pair.input,
    ...(pricing === "fixed" ? { fixedOutput: pair.fixed } : { minimum }),
  });
  const registered = [nativeCkb, token, fixtureDollar];
  let orders = new HeldCurrencyOrders(store, providers, registered, rail, () => now);
  const initial = orders.start(buyer, { id: q.id });
  async function approval(role: OrderRole) {
    const v = await orders.current(role, q.id),
      a = roleAmounts(v.terms, role);
    const make = (k: "payout" | "refund", quantity: typeof a.send) =>
      rail.make(node(role), quantity.amount, quantity.asset, orderInvoiceReference(v.id, v.version, role, k));
    return {
      id: q.id,
      version: v.version,
      rateVersion: v.rateVersion,
      confirm: true,
      node: node(role),
      refundInvoice: make("refund", a.send),
      payoutInvoice: make("payout", a.receive),
    };
  }
  async function held(role: OrderRole) {
    const request = await orders.deposit(role, { id: q.id, version: initial.version });
    rail.holds.get(request.hash)!.state = "held";
    return request;
  }
  async function enter(role: OrderRole) {
    await orders.approve(role, await approval(role));
    return held(role);
  }
  return {
    q,
    initial,
    store,
    providers,
    provider,
    rail,
    get orders() {
      return orders;
    },
    approval,
    held,
    enter,
    advance(ms: number) {
      now += ms;
    },
    usd(n: number) {
      usd = n;
    },
    offline(n: boolean) {
      offline = n;
    },
    restart() {
      orders = new HeldCurrencyOrders(store, providers, registered, rail, () => now);
    },
  };
}
test("deposit hints bind to the authenticated payer and the original disclosed invoice", async () => {
  const f=await setup();
  await f.orders.approve(buyer,await f.approval(buyer));
  const request={id:f.q.id,version:f.initial.version};
  const original=await f.orders.deposit(buyer,request);
  await assert.rejects(f.orders.deposit("outside",{...request,hash:original.hash,routeHint:true}));
  await assert.rejects(f.orders.deposit(seller,{...request,hash:original.hash,routeHint:true}));
  await assert.rejects(f.orders.deposit(buyer,{...request,hash:digest("stale"),routeHint:true}));
  let calls=0;
  (f.rail as OrderRail).depositHop=async (bound,payer,amount,asset) => {
    assert.equal(bound.hash,original.hash);assert.equal(payer,node("customer"));
    assert.equal(amount,original.amount);assert.equal(asset.resource,original.asset.resource);calls++;
    return null;
  };
  const same=await f.orders.deposit(buyer,{...request,hash:original.hash,routeHint:true});
  assert.equal(same.invoice,original.invoice);assert.equal(same.routeHint,null);assert.equal(calls,1);
  f.orders.cancel(buyer,request);
  await assert.rejects(f.orders.deposit(buyer,{...request,hash:original.hash,routeHint:true}));
  assert.equal(calls,1);assert.equal(f.rail.captures.length,0);assert.equal(f.rail.sends.size,0);
  f.store.db.close();
});
test("exact gross holds, two irreversible payouts, one internal fee and inventory credit survive lost RPC responses and replay", async () => {
  const f = await setup();
  assert.equal(f.initial.terms.customerSends.amount, "5100000000");
  assert.equal(f.initial.terms.providerReceives.amount, "5000000000");
  assert.equal(f.initial.terms.fee.amount, "100000000");
  assert.throws(() => f.orders.view("outsider", f.q.id));
  await assert.rejects(f.orders.approve(seller, { ...(await f.approval(seller)) }));
  const a = await f.approval(buyer);
  await Promise.all([f.orders.approve(buyer, a), f.orders.approve(buyer, a)]);
  const b = await f.held(buyer);
  await f.orders.tick();
  assert.equal(f.orders.view(seller, f.q.id).status, "awaiting-provider");
  assert.equal(f.rail.captures.length, 0);
  const p = await f.approval(seller);
  await Promise.all([f.orders.approve(seller, p), f.orders.approve(seller, p)]);
  assert.throws(() => f.orders.cancel("stranger", { id: f.q.id, version: f.initial.version }));
  await f.orders.tick();
  assert.equal(f.rail.captures.length, 0);
  const d = await f.held(seller);
  assert.notEqual(d.hash, b.hash);
  f.rail.loseCapture = true;
  await f.orders.tick();
  assert.equal(f.rail.captures.length, 1);
  assert.equal(f.rail.paid.size, 0);
  assert.equal(f.orders.view(buyer, f.q.id).feeCredit, null);
  f.restart();
  f.rail.loseSend = true;
  await f.orders.tick();
  await Promise.all([f.orders.tick(), f.orders.tick()]);
  const complete = f.orders.view(buyer, f.q.id);
  assert.equal(complete.status, "complete");
  assert.equal(complete.receipts.filter((r) => r.kind === "payout" && r.status === "paid").length, 2);
  assert.equal(complete.feeCredit?.amount, "100000000");
  assert.equal(f.rail.paid.size, 2);
  assert.equal(f.rail.captures.length, 2);
  await f.orders.tick();
  assert.equal(f.providers.get(buyer, f.provider.id).outputs[0].capacity, String(9000000 - 146));
  assert.equal(f.store.db.prepare("SELECT count(*) n FROM currency_order_earned_fees").get()!.n, 1);
  await assert.rejects(f.orders.deposit(buyer, { id: f.q.id, version: f.initial.version }));
});
test("decline releases the real held deposit and never captures; expired draft cannot be revived", async () => {
  const f = await setup();
  const h = await f.enter(buyer);
  await f.orders.tick();
  f.orders.cancel(seller, { id: f.q.id, version: f.initial.version });
  await f.orders.tick();
  assert.equal(f.rail.holds.get(h.hash)!.state, "cancelled");
  assert.equal(f.orders.view(buyer, f.q.id).status, "cancelled");
  assert.equal(f.rail.captures.length, 0);
  assert.equal(f.orders.view(buyer, f.q.id).feeCredit, null);
  const exp = await setup();
  exp.advance(31 * 60_000);
  await exp.orders.tick();
  assert.equal(exp.orders.view(buyer, exp.q.id).status, "expired");
  await assert.rejects(exp.orders.approve(buyer, await exp.approval(buyer)));
  assert.equal(exp.rail.holds.size, 0);
});
test("one captured deposit refunded in full after counterparty hold expired; fee stays refundable", async () => {
  const f = await setup();
  await f.enter(buyer);
  await f.orders.tick();
  const provider = await f.enter(seller);
  f.rail.rejectCapture = provider.hash;
  await f.orders.tick();
  f.restart();
  await f.orders.tick();
  await f.orders.tick();
  const v = f.orders.view(buyer, f.q.id);
  assert.equal(v.status, "expired");
  assert.equal(v.feeCredit, null);
  assert.deepEqual(
    v.receipts.filter((r) => r.status === "paid").map((r) => [r.kind, r.role, r.amount]),
    [
      ["refund", "customer", "5100000000"],
      ["deposit", "customer", "5100000000"],
    ],
  );
  assert.equal(f.rail.paid.size, 1);
});
test("a closed channel with settlement in progress cannot strand the other wallet's refund", async () => {
  const f = await setup("market", "1");
  const first = await f.enter(buyer);
  await f.orders.tick();
  const second = await f.enter(seller);
  f.rail.holds.get(first.hash)!.state = "paid";
  f.advance(31 * 60_000);
  let attempts = 0;
  f.rail.release = async hash => {
    assert.equal(hash, second.hash);
    attempts++;
    return "confirming";
  };
  const v = await f.orders.sync(buyer, f.q.id);
  assert.equal(v.status, "refunding");
  assert.equal(v.receipts.find(r => r.hash === second.hash)?.status, "confirming");
  assert.equal(v.receipts.find(r => r.role === buyer && r.kind === "refund")?.status, "paid");
  assert.equal(v.feeCredit, null);
  assert.equal(f.rail.paid.size, 1);
  f.restart();
  await Promise.all([f.orders.sync(seller, f.q.id), f.orders.tick()]);
  assert.equal(attempts, 1);
  assert.equal(f.rail.paid.size, 1);
  f.rail.holds.get(second.hash)!.state = "paid";
  await f.orders.tick();
  await f.orders.tick();
  const done = f.orders.view(seller, f.q.id);
  assert.equal(done.status, "expired");
  assert.equal(done.feeCredit, null);
  assert.equal(f.rail.paid.size, 2);
  assert.equal(done.receipts.filter(r => r.kind === "refund" && r.status === "paid").length, 2);
  assert.equal(done.receipts.filter(r => r.kind === "payout" && r.status === "paid").length, 0);
});

test("an acknowledged capture stays pending without recapturing or cancelling, including after restart", async () => {
  const f = await setup();
  await f.enter(buyer);
  await f.orders.tick();
  const second = await f.enter(seller);
  const capture = f.rail.capture.bind(f.rail);
  let count = 0;
  f.rail.capture = async (hash,secret) => {
    if (hash !== second.hash) return capture(hash, secret);
    count++;
  };
  await f.orders.tick();
  f.restart();
  await f.orders.tick();
  assert.equal(count, 1);
  assert.equal(f.rail.paid.size, 0);
  f.advance(31 * 60_000);
  await f.orders.tick();
  await f.orders.tick();
  assert.equal(f.rail.holds.get(second.hash)?.state, "held");
  assert.equal(f.rail.paid.size, 1);
  f.rail.holds.get(second.hash)!.state = "expired";
  await f.orders.tick();
  assert.equal(f.orders.view(buyer, f.q.id).status, "expired");
  assert.equal(f.rail.paid.size, 1);
});

test("neither hold is captured until both last hops are reachable", async () => {
  const f = await setup();
  const first = await f.enter(buyer);
  await f.orders.tick();
  const second = await f.enter(seller);
  f.rail.holdsReachable = async hashes => {
    assert.deepEqual(hashes, [first.hash, second.hash]);
    return false;
  };
  await f.orders.sync(seller, f.q.id);
  assert.equal(f.rail.captures.length, 0);
  f.rail.holdsReachable = async () => true;
  await f.orders.tick();
  assert.equal(f.orders.view(buyer, f.q.id).status, "complete");
});

test("market acceptance binds the fresh improving amount and provider's exact confirmation; customer can claim later on original node", async () => {
  const f = await setup("market", "20000");
  const initial = await f.orders.current(buyer, f.q.id);
  assert.equal(initial.rateStatus, "below-minimum");
  await f.enter(buyer);
  await f.orders.tick();
  await assert.rejects(f.orders.approve(seller, await f.approval(seller)));
  assert.equal(f.rail.captures.length, 0);
  f.usd(5);
  const old = await f.approval(seller);
  f.usd(6);
  await assert.rejects(f.orders.approve(seller, old), /price changed/);
  f.offline(true);
  await assert.rejects(f.orders.approve(seller, await f.approval(seller)));
  f.offline(false);
  await f.enter(seller);
  await f.orders.tick();
  const owed = f.orders.view(buyer, f.q.id);
  assert.equal(owed.status, "settling");
  assert.equal(owed.feeCredit, null);
  assert.equal(owed.terms.customerReceives.amount, "30000");
  assert(owed.payoutNeeded);
  f.advance(2 * 3600_000);
  await f.orders.tick();
  const iq = await f.approval(buyer);
  await assert.rejects(
    f.orders.destination(buyer, { ...iq, node: node(seller), kind: "payout", invoice: iq.payoutInvoice }),
  );
  await f.orders.destination(buyer, { ...iq, kind: "payout", invoice: iq.payoutInvoice });
  await f.orders.tick();
  assert.equal(f.orders.view(buyer, f.q.id).status, "complete");
  assert.equal(f.rail.paid.size, 2);
});

test("offline receiving node can return after the deadline and replace an unattempted expired invoice without blocking the other side", async () => {
  const f = await setup();
  const refundExpiry = f.rail.expires;
  f.rail.expires = Date.now() + 12 * 60_000;
  await f.enter(buyer);
  await f.orders.tick();
  f.rail.expires = refundExpiry;
  await f.enter(seller);
  f.rail.offlineNodes.add(node(buyer));
  await f.orders.tick();
  let v = f.orders.view(buyer, f.q.id);
  assert.equal(v.status, "settling");
  assert.equal(v.receipts.find((r) => r.kind === "payout" && r.role === seller)?.status, "paid");
  assert.equal(v.feeCredit, null);
  f.advance(2 * 3600_000);
  await f.orders.tick();
  v = f.orders.view(buyer, f.q.id);
  assert.equal(v.payoutNeeded, true);
  assert.deepEqual(f.orders.requirements(buyer, f.q.id).requirements, [
    { direction: "receive", resource: token.resource, amount: "146" },
  ]);
  assert.deepEqual(f.orders.requirements(seller, f.q.id).requirements, []);
  const a = await f.approval(buyer),
    old = v.receipts.find((r) => r.kind === "payout" && r.role === buyer)!;
  await f.orders.destination(buyer, { ...a, kind: "payout", invoice: a.payoutInvoice });
  f.rail.offlineNodes.delete(node(buyer));
  f.restart();
  const notified: string[][] = [];
  await f.orders.tick((pair) => notified.push(pair));
  assert.deepEqual(notified, [[buyer, seller]]);
  assert.equal(f.orders.view(buyer, f.q.id).status, "complete");
  assert.equal(f.rail.paid.has(old.hash), false);
  assert.equal(f.rail.paid.size, 2);
});

test("a pending original dispatch cannot be replaced even after invoice expiration, including after a lost reply", async () => {
  const f = await setup();
  f.rail.expires = Date.now() + 12 * 60_000;
  await f.enter(buyer);
  await f.orders.tick();
  await f.enter(seller);
  f.rail.stayPending = true;
  await f.orders.tick();
  f.advance(50 * 60_000);
  f.rail.expires = Date.now() + 4 * 3600_000;
  const a = await f.approval(buyer);
  await assert.rejects(
    f.orders.destination(buyer, { ...a, kind: "payout", invoice: a.payoutInvoice }),
    /terminal failure/,
  );
  const original = f.orders
    .view(buyer, f.q.id)
    .receipts.find((r) => r.role === buyer && r.kind === "payout")!;
  f.rail.sends.delete(original.hash);
  await assert.rejects(
    f.orders.destination(buyer, { ...a, kind: "payout", invoice: a.payoutInvoice }),
    /terminal failure/,
  );
  f.rail.sends.set(original.hash, "failed");
  await f.orders.destination(buyer, { ...a, kind: "payout", invoice: a.payoutInvoice });
  assert.notEqual(
    f.orders.view(buyer, f.q.id).receipts.find((r) => r.role === buyer && r.kind === "payout")?.hash,
    original.hash,
  );
  assert.equal(f.orders.view(buyer, f.q.id).feeCredit, null);
});

test("a CKB output preserves the customer's exact net and earns one CKB only after both payouts", async () => {
  const f = await setup("fixed", "0", {
    from: "CWBTC",
    to: "CKB",
    input: "150",
    fixed: "300000000",
    capacity: "1000000000",
  });
  assert.equal(f.initial.terms.providerSends.amount, "400000000");
  assert.equal(f.initial.terms.customerReceives.amount, "300000000");
  assert.equal(f.initial.terms.customerSends.amount, "150");
  await f.enter(buyer);
  await f.orders.tick();
  await f.enter(seller);
  await f.orders.tick();
  const result = f.orders.view(buyer, f.q.id);
  assert.equal(result.status, "complete");
  assert.equal(result.feeCredit?.amount, "100000000");
  assert.equal(f.providers.get(seller, f.provider.id).outputs[0].capacity, "600000000");
});

test("two configured tokens close with zero CKB liability and no fee-credit row", async () => {
  const f = await setup("fixed", "0", {
    from: "CWBTC",
    to: "USDT",
    input: "150",
    fixed: "2000000",
    capacity: "10000000",
  });
  assert.equal(f.initial.terms.fee.amount, "0");
  await f.enter(buyer);
  await f.orders.tick();
  await f.enter(seller);
  await f.orders.tick();
  const result = f.orders.view(buyer, f.q.id);
  assert.equal(result.status, "complete");
  assert.equal(result.feeCredit, null);
  assert.equal(f.store.db.prepare("SELECT count(*) n FROM currency_order_earned_fees").get()!.n, 0);
});

test("signed purpose, quantities, participant and current inventory are verified before capturing funds", async () => {
  const f = await setup();
  assert.equal(f.orders.requirements(buyer, f.q.id).walletNode, undefined);
  assert.throws(() => f.orders.requirements(seller, f.q.id));
  const absent = new HeldCurrencyOrders(f.store, f.providers, [nativeCkb, token], null);
  assert.equal(absent.view(buyer, f.q.id).canApprove, false);
  assert.throws(() => absent.requirements(buyer, f.q.id));
  const a = await f.approval(buyer);
  await assert.rejects(f.orders.approve(buyer, { ...a, refundInvoice: a.payoutInvoice }));
  await assert.rejects(f.orders.approve(buyer, { ...a, node: node(seller) }));
  await assert.rejects(f.orders.approve("stranger", a));
  await assert.rejects(f.orders.approve(buyer, { ...a, version: "stale" }));
  assert.equal(f.rail.holds.size, 0);
  await f.enter(buyer);
  await f.orders.tick();
  assert.equal(f.orders.requirements(buyer, f.q.id).walletNode, node(buyer));
  assert.equal(f.orders.requirements(seller, f.q.id).walletNode, undefined);
  assert.throws(() => f.orders.requirements("stranger", f.q.id));
  const approval = await f.approval(seller);
  f.providers.save(seller, {
    requestId: randomUUID(),
    id: f.provider.id,
    version: f.provider.version,
    name: "Changed desk",
    inputs: ["CKB"],
    outputs: [{ asset: "CWBTC", capacity: "100" }],
    feeBps: 0,
  });
  await assert.rejects(f.orders.approve(seller, approval));
  assert.equal(f.rail.captures.length, 0);
});

test("hosted adapter pins the exact node, script, signed purpose, zero-fee dry run and sha256 receipt", async (t) => {
  const pubkey = node(seller),
    preimage = "0x" + "38".repeat(32);
  const hash =
    "0x" +
    createHash("sha256")
      .update(Buffer.from(preimage.slice(2), "hex"))
      .digest("hex");
  let tag = FIBER_VERSION,
    proof = preimage,
    fee = "0x0",
    signed = true;
  const reference = "fixture order",
    amount = "17",
    requests: Record<string, unknown>[] = [];
  const server = createServer(async (req, res) => {
    const body = [];
    for await (const chunk of req) body.push(chunk);
    const { method, params } = JSON.parse(Buffer.concat(body).toString());
    if (method === "cancel_invoice") {
      res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32000,
        message: "invoice can not be canceled because payment preimage already exists" } }));
      return;
    }
    if (method === "list_peers" || method === "list_channels") {
      const result = method === "list_peers" ? { peers: [{ pubkey }] } : { channels: [
        { enabled: true, pubkey, state: { state_name: "ChannelReady" }, pending_tlcs: [{ payment_hash: hash }] },
        { enabled: true, pubkey, state: { state_name: "Closed" }, pending_tlcs: [{ payment_hash: digest("closed") }] },
      ] };
      res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
      return;
    }
    const invoice = {
      currency: "Fibt",
      signature: signed ? "fixture-only" : null,
      amount: "0x11",
      data: {
        payment_hash: hash,
        timestamp: "0x" + Date.now().toString(16),
        attrs: [
          { description: reference },
          { payee_public_key: pubkey },
          { hash_algorithm: "sha256" },
          { expiry_time: "0x1c20" },
          { udt_script: scriptBytes(token.typeScript!) },
        ],
      },
    };
    const result =
      method === "node_info"
        ? { pubkey, version: tag, chain_hash: TESTNET_CHAIN }
        : method === "parse_invoice"
          ? { invoice }
          : method === "send_payment"
            ? (requests.push(params[0]), { payment_hash: hash, fee, status: "Created" })
            : method === "get_payment"
              ? { payment_hash: hash, fee, status: "Success", payment_preimage: proof }
              : null;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert(address && typeof address === "object");
  const rail = hostedOrderRail({
    id: "qa",
    label: "QA",
    endpoint: "http://127.0.0.1:" + address.port,
    pubkey,
  });
  const bound = await rail.bind("fibt-fixture", pubkey, amount, token, reference);
  assert.equal(await rail.release(hash), "confirming");
  assert.equal(await rail.holdsReachable!([hash]), true);
  assert.equal(await rail.holdsReachable!([hash, digest("closed")]), false);
  assert.equal(await rail.canSend(bound), true);
  assert.deepEqual(
    requests.map((r) => r.dry_run),
    [true],
  );
  assert.equal(requests[0].max_fee_amount, "0x0");
  fee = "0x1";
  assert.equal(await rail.canSend(bound), false);
  await assert.rejects(rail.sendState(hash));
  fee = "0x0";
  await assert.rejects(rail.bind("fibt-fixture", pubkey, amount, nativeCkb, reference));
  await assert.rejects(rail.bind("fibt-fixture", pubkey, amount, token, "other order"));
  signed = false;
  await assert.rejects(rail.bind("fibt-fixture", pubkey, amount, token, reference));
  signed = true;
  assert.equal(await rail.sendState(hash), "paid");
  proof = "0x" + "47".repeat(32);
  await assert.rejects(rail.sendState(hash));
  tag = "other-version";
  await assert.rejects(rail.bind("fibt-fixture", pubkey, amount, token, reference));
});

test("a deposit hop uses the configured forwarding wallet's actual outgoing policy and both directions", async (t) => {
  const payer=node("customer"), receiver=node("provider"), relayKey="02"+"3c".repeat(32);
  const hash=digest("approved hold"), encoded="fibt-disposable-hint-fixture", reference="order-bound deposit";
  let feature=true, status="Open", online=true, version=FIBER_VERSION;
  const edge=(pubkey:string)=>({pubkey,channel_outpoint:"0x"+"ab".repeat(36),funding_udt_type_script:token.typeScript,state:{state_name:"ChannelReady"},enabled:true,
    local_balance:"0x14",remote_balance:"0x14",offered_tlc_balance:"0x1",received_tlc_balance:"0x1",tlc_fee_proportional_millionths:"0x0",tlc_expiry_delta:"0x927c00"});
  const first=edge(payer),last=edge(receiver);
  const server=createServer(async(req,res)=>{
    const chunks=[];for await(const c of req)chunks.push(c);
    const {method}=JSON.parse(Buffer.concat(chunks).toString());const isRelay=req.url==="/relay";
    const inv={signature:"fixture",currency:"Fibt",amount:"0x11",data:{payment_hash:hash,timestamp:"0x"+Date.now().toString(16),attrs:[
      {payee_public_key:receiver},{hash_algorithm:"sha256"},{description:reference},{expiry_time:"0x1c20"},{udt_script:scriptBytes(token.typeScript!)},
      {feature:feature?["TRAMPOLINE_ROUTING_OPTIONAL"]:[]}
    ]}};
    const result=method==="node_info"?{pubkey:isRelay?relayKey:receiver,chain_hash:TESTNET_CHAIN,version:isRelay?version:FIBER_VERSION}:
      method==="get_invoice"?{invoice:inv,invoice_address:encoded,status}:method==="list_peers"?{peers:(online?[payer,receiver]:[receiver]).map(pubkey=>({pubkey}))}:
      method==="list_channels"&&isRelay?{channels:[first,last]}:null;
    res.end(JSON.stringify({jsonrpc:"2.0",id:1,result}));
  });
  await new Promise<void>(done=>server.listen(0,"127.0.0.1",done));t.after(()=>new Promise<void>(done=>server.close(()=>done())));
  const address=server.address();assert(address&&typeof address==="object");const host="http://127.0.0.1:"+address.port;
  const peer={id:"escrow",label:"escrow",pubkey:receiver,endpoint:host+"/escrow"};
  const relay={id:"relay",label:"relay",pubkey:relayKey,endpoint:host+"/relay"};
  const bound={invoice:encoded,hash,reference,node:receiver,expires:Date.now()+3600000};
  const rail=hostedOrderRail(peer,[relay]), read=()=>rail.depositHop!(bound,payer,"17",token);
  assert.equal((await read())?.pubkey,relayKey);
  assert.equal(await hostedOrderRail(peer).depositHop!(bound,payer,"17",token),null);
  first.received_tlc_balance="0x4";assert.equal(await read(),null);first.received_tlc_balance="0x1";
  last.offered_tlc_balance="0x4";assert.equal(await read(),null);last.offered_tlc_balance="0x1";
  last.tlc_fee_proportional_millionths="0x1";assert.equal(await read(),null);last.tlc_fee_proportional_millionths="0x0";
  last.funding_udt_type_script=fixtureDollar.typeScript;assert.equal(await read(),null);last.funding_udt_type_script=token.typeScript;
  last.state.state_name="Closed";assert.equal(await read(),null);last.state.state_name="ChannelReady";
  version="unknown";assert.equal(await read(),null);version=FIBER_VERSION;
  online=false;assert.equal(await read(),null);online=true;
  feature=false;assert.equal(await read(),null);feature=true;
  status="Received";assert.equal(await read(),null);
});

test("changed listing blocks new capacity preparation and customer approval on an unfunded draft", async t => {
  const f = await setup();
  t.after(() => f.store.db.close());
  const approval = await f.approval(buyer);
  f.providers.save(seller, {
    requestId: randomUUID(), id: f.provider.id, version: f.provider.version, name: "Changed desk",
    inputs: ["CKB"], outputs: [{ asset: "CWBTC", capacity: "100" }], feeBps: 0,
  });
  assert.throws(() => f.orders.requirements(buyer, f.q.id), /capacity changed/);
  await assert.rejects(f.orders.approve(buyer, approval), /capacity changed/);
  const draft = f.orders.view(buyer, f.q.id);
  assert.equal(draft.status, "draft");
  assert.equal(draft.approved, false);
  assert.deepEqual(draft.receipts, []);
  assert.equal(f.rail.holds.size, 0);
  assert.equal(draft.canCancel, true);
});
