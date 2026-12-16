import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Store, NotFound } from "../src/server/store.ts";
import { Providers } from "../src/market/providers.ts";
import type { PriceSnapshot, PriceSource } from "../src/market/prices.ts";
import { ProviderSettlements } from "../src/market/settlement.ts";
import { Negotiation } from "../src/server/negotiation.ts";
import { FiberService } from "../src/payments/service.ts";
import { liveFiber } from "../src/payments/rpc.ts";

const minute = 60_000;

function setup(t: TestContext) {
  const store = new Store(":memory:");
  t.after(() => store.db.close());
  const feed = {
    now: Date.now(), ckbUsd: 1, reads: 0,
    mode: "fresh" as "fresh" | "stale" | "disputed" | "offline",
    async read(): Promise<PriceSnapshot> {
      this.reads++;
      if (this.mode === "offline") throw Error("Both test feeds offline");
      const asOf = this.now - (this.mode === "stale" ? 11 * minute : 0);
      return {
        referenceOnly: true,
        checkedAt: new Date(this.now).toISOString(),
        expiresAt: new Date(this.now + minute).toISOString(),
        assets: (["CKB", "USDT"] as const).map(asset => {
          const usd = asset === "CKB" ? this.ckbUsd : 1;
          const disputed = this.mode === "disputed" && asset === "CKB";
          const sources: PriceSource[] = (["CoinGecko", "CoinPaprika"] as const).map(provider => ({
            provider,
            usdE12: String(usd * (disputed && provider === "CoinPaprika" ? 2 : 1) * 1e12),
            updatedAt: new Date(asOf).toISOString(),
          }));
          return { asset, sources, reference: sources[0], status: disputed ? "disputed" : "confirmed", disagreementBps: disputed ? 10_000 : 0 };
        }),
      };
    },
  };
  const service = new Providers(store, feed, () => feed.now);
  const branch = {
    name: "Two-way desk", inputs: ["CKB", "USDT"], feeBps: 100,
    outputs: [{ asset: "CKB", capacity: "100000000000" }, { asset: "USDT", capacity: "50000000" }],
  };
  const provider = service.save("desk", { ...branch, requestId: randomUUID() });
  const request = (changes: Record<string, unknown> = {}) => ({
    id: provider.id, version: provider.version, pricing: "market",
    from: "CKB", to: "USDT", amount: "2000000000", requestId: randomUUID(), ...changes,
  });
  const reserved = (asset = "USDT") => service.get("desk", provider.id).outputs.find(o => o.asset === asset)!.reserved;
  return { store, feed, service, branch, provider, request, reserved };
}

function reservation(id: string, termsKey: string | null | undefined) {
  assert.ok(termsKey);
  return { id, termsKey, confirm: true, requestId: randomUUID() };
}

test("a price watch stays private and cannot reserve a provider's inventory", async t => {
  const f = setup(t);
  const watch = await f.service.estimate("buyer", f.request({watchOnly:true}));
  const view = await f.service.liveQuote("buyer", watch.id);
  assert.equal(view.watchOnly, true);
  assert.equal(view.canReserve, false);
  assert.equal(f.service.quotes("desk").total, 0);
  assert.throws(() => f.service.quote("desk", watch.id), NotFound);
  assert.throws(() => f.service.reserve("buyer", reservation(watch.id, view.termsKey)), /watch/i);
  assert.equal(f.reserved(), "0");
});

test("an unversioned saved quote retains the original 10 CKB fee after a new release", async t => {
  const f = setup(t);
  const terms = f.request({from:"USDT", to:"CKB", amount:"20000000"});
  const initial = await f.service.estimate("buyer", terms);
  f.store.db.prepare("UPDATE provider_quotes SET record=json_remove(record,'$.feePolicy','$.feeAmount','$.recipientNet') WHERE id=?").run(initial.id);
  const old = await f.service.liveQuote("buyer", initial.id);
  assert.equal(old.feePolicy, "ckb10");
  assert.equal(old.feeAmount, 1_000_000_000);
  assert.equal(old.recipientNet, "980000000");
  assert.equal((await f.service.reserveLive("buyer", reservation(old.id, old.termsKey))).feeAmount, old.feeAmount);
  const fresh = await f.service.estimate("buyer", {...terms, requestId:randomUUID()});
  assert.equal(fresh.feePolicy, "ckb1");
  assert.equal(fresh.recipientNet, "1880000000");
});

test("a net minimum watches the same market exchange across price updates without reserving inventory", async t => {
  const f = setup(t);
  const input = f.request({ minimum: "30000000" });
  const initial = await f.service.estimate("buyer", input);
  assert.equal(initial.recipientNet, "19800000");
  assert.equal(initial.canReserve, false);
  assert.equal((await f.service.estimate("buyer", input)).id, initial.id);
  assert.equal(f.reserved(), "0");

  f.feed.now += 3 * minute;
  f.feed.ckbUsd = 2;
  const current = await f.service.liveQuote("buyer", initial.id);
  assert.equal(current.id, initial.id);
  assert.equal(current.state, "quoted");
  assert.equal(current.recipientNet, "39600000");
  assert.equal(current.minimum, "30000000");
  assert.equal(current.canReserve, true);
  assert.ok(current.termsKey);
  assert.equal(f.service.quotes("buyer").total, 1);
  assert.equal(f.reserved(), "0");
  await assert.rejects(() => f.service.liveQuote("unrelated", initial.id), NotFound);
  assert.equal(f.service.quotes("unrelated").total, 0);
  assert.equal((await f.service.liveQuote("desk", initial.id)).canReserve, false);

  f.feed.ckbUsd = 1;
  f.feed.now += minute;
  await assert.rejects(() => f.service.reserveLive("buyer", reservation(current.id, current.termsKey)));
  assert.equal(f.reserved(), "0");
  assert.equal((await f.service.liveQuote("buyer", current.id)).canReserve, false);
});

test("old prices, disagreeing sources, and an outage suspend an existing watch until both feeds recover", async t => {
  const f = setup(t);
  const opening = await f.service.estimate("buyer", f.request());
  for (const mode of ["stale", "disputed", "offline"] as const) {
    f.feed.mode = mode;
    f.feed.now += 2 * minute;
    const unavailable = await f.service.liveQuote("buyer", opening.id);
    assert.equal(unavailable.state, "quoted");
    assert.ok(unavailable.marketError, mode);
    assert.ok(!unavailable.termsKey, mode);
    assert.equal(unavailable.canReserve, false, mode);
    await assert.rejects(() => f.service.reserveLive("buyer", reservation(opening.id, opening.termsKey)));
    assert.equal(f.reserved(), "0");
  }
  f.feed.mode = "fresh";
  const current = await f.service.liveQuote("buyer", opening.id);
  assert.ok(current.termsKey);
  assert.ok(!current.marketError);
  assert.equal(current.canReserve, true);
  assert.equal(f.service.quotes("buyer").total, 1);
});

test("only confirmed, currently displayed terms can be reserved; retrying a successful reservation works offline", async t => {
  const f = setup(t);
  const quote = await f.service.estimate("buyer", f.request());
  const oldConfirmation = reservation(quote.id, quote.termsKey);
  assert.throws(() => f.service.reserve("buyer", oldConfirmation));
  await assert.rejects(() => f.service.reserveLive("buyer", { ...oldConfirmation, confirm: false }));
  await assert.rejects(() => f.service.reserveLive("desk", oldConfirmation));
  await assert.rejects(() => f.service.reserveLive("unrelated", oldConfirmation));
  f.feed.now += 3 * minute;
  f.feed.ckbUsd = 2;
  await assert.rejects(() => f.service.reserveLive("buyer", oldConfirmation));
  assert.equal(f.reserved(), "0");
  const view = await f.service.liveQuote("buyer", quote.id);
  assert.notEqual(view.termsKey, quote.termsKey);
  const accepted = reservation(view.id, view.termsKey);
  const held = await f.service.reserveLive("buyer", accepted);
  assert.equal(held.state, "held");
  assert.equal(held.recipientNet, "39600000");
  assert.equal(Date.parse(held.expiresAt), f.feed.now + 30 * minute);
  f.feed.now += 15 * minute;
  f.feed.mode = "offline";
  const readsBeforeRetry = f.feed.reads;
  const retry = await f.service.reserveLive("buyer", accepted);
  assert.equal(retry.id, held.id);
  assert.deepEqual(retry.conversion, held.conversion);
  assert.equal(retry.expiresAt, held.expiresAt);
  assert.equal(f.feed.reads, readsBeforeRetry);
  assert.equal(f.reserved(), "39600000");
  f.feed.now = Date.parse(held.expiresAt);
  const expired = await f.service.liveQuote("buyer", quote.id);
  assert.equal(expired.state, "expired");
  assert.deepEqual(expired.conversion, held.conversion);
  assert.equal(f.reserved(), "0");
});

test("one of two buyers can take the remaining liquidity; a released reservation keeps its original amounts", async t => {
  const f = setup(t);
  const actors = ["a", "b"];
  const watches = await Promise.all(actors.map(actor => f.service.estimate(actor, f.request({amount:"3000000000"}))));
  const results = await Promise.allSettled(watches.map((q, i) => f.service.reserveLive(actors[i], reservation(q.id, q.termsKey))));
  assert.deepEqual(results.map(r=>r.status).sort(), ["fulfilled","rejected"]);
  const winner = results.findIndex(r => r.status === "fulfilled");
  const loser = 1 - winner;
  assert.equal(f.reserved(), "29700000");
  assert.equal((await f.service.liveQuote(actors[loser], watches[loser].id)).canReserve, false);
  f.service.cancel(actors[winner], { id: watches[winner].id, requestId: randomUUID() });
  f.feed.ckbUsd = 2;
  f.feed.now += 2 * minute;
  const released = await f.service.liveQuote(actors[winner], watches[winner].id);
  assert.equal(released.state, "cancelled");
  assert.equal(released.recipientNet, "29700000");
  assert.equal(f.reserved(), "0");
});

test("a fee revision updates a market watch and requires the buyer to confirm the revised amounts", async t => {
  const f = setup(t);
  const q = await f.service.estimate("buyer", f.request());
  f.service.save("desk", { ...f.branch, feeBps: 200, id: f.provider.id, version: f.provider.version, requestId: randomUUID() });
  await assert.rejects(() => f.service.reserveLive("buyer", reservation(q.id, q.termsKey)));
  assert.equal(f.reserved(), "0");
  const revised = await f.service.liveQuote("buyer", q.id);
  assert.equal(revised.id, q.id);
  assert.equal(revised.canReserve, true);
  assert.equal(revised.providerVersion, q.providerVersion + 1);
  assert.equal(revised.conversion.feeBps, 200);
  assert.equal(revised.recipientNet, "19600000");
  assert.notEqual(revised.termsKey, q.termsKey);
  await assert.rejects(() => f.service.reserveLive("buyer", reservation(q.id, q.termsKey)));
  assert.equal((await f.service.reserveLive("buyer", reservation(q.id, revised.termsKey))).state, "held");
  assert.equal(f.reserved(), "19600000");
});

test("pausing or removing the tracked branch blocks reservation even with the original confirmation", async t => {
  const f = setup(t);
  const watch = await f.service.estimate("buyer", f.request());
  const pause = (version: number, paused: boolean) => f.service.pause("desk", {
    id: f.provider.id, version, paused, requestId: randomUUID(),
  });
  const paused = pause(f.provider.version, true);
  assert.equal((await f.service.liveQuote("buyer", watch.id)).canReserve, false);
  await assert.rejects(() => f.service.reserveLive("buyer", reservation(watch.id, watch.termsKey)));
  assert.equal(f.reserved(), "0");
  const reopened = pause(paused.version, false);
  const beforeRemoval = await f.service.liveQuote("buyer", watch.id);
  assert.ok(beforeRemoval.canReserve);
  f.service.save("desk", { ...f.branch, id: f.provider.id, version: reopened.version,
    inputs: ["USDT"], requestId: randomUUID() });
  const removed = await f.service.liveQuote("buyer", watch.id);
  assert.equal(removed.canReserve, false);
  await assert.rejects(() => f.service.reserveLive("buyer", reservation(watch.id, beforeRemoval.termsKey)));
  assert.equal(f.reserved(), "0");
});

test("fixed-price requests require the provider's explicit acceptance and work with both feeds offline", async t => {
  const f = setup(t);
  f.feed.mode = "offline";
  const fixed = { pricing: "fixed", fixedOutput: "17123457" };
  await assert.rejects(() => f.service.estimate("buyer", f.request({ ...fixed, minimum: "1" })));
  const q = await f.service.estimate("buyer", f.request(fixed));
  assert.equal(q.recipientNet, fixed.fixedOutput);
  assert.equal(q.conversion.netOutput, fixed.fixedOutput);
  const gross = BigInt(q.conversion.grossOutput);
  const providerFee = BigInt(q.conversion.providerFee);
  assert.equal(gross - providerFee, BigInt(fixed.fixedOutput));
  assert.equal(providerFee, gross * 100n / 10_000n);
  const requesterTerms = reservation(q.id, q.termsKey);
  assert.equal(q.canReserve, false);
  await assert.rejects(() => f.service.reserveLive("buyer", requesterTerms));
  assert.throws(() => f.service.acceptFixed("buyer", requesterTerms));
  assert.throws(() => f.service.acceptFixed("unrelated", requesterTerms), NotFound);
  const preview = await f.service.liveQuote("desk", q.id);
  const acceptance = reservation(q.id, preview.termsKey);
  assert.throws(() => f.service.acceptFixed("desk", { ...acceptance, termsKey: "outdated" }));
  assert.throws(() => f.service.acceptFixed("desk", { ...acceptance, confirm: false }));
  assert.equal(f.service.acceptFixed("desk", acceptance).state, "quoted");
  assert.equal(f.service.acceptFixed("desk", acceptance).state, "quoted");
  assert.equal(f.reserved(), "0");
  f.feed.now += 6 * minute;
  const accepted = await f.service.liveQuote("buyer", q.id);
  assert.ok(accepted.canReserve);
  assert.equal(accepted.recipientNet, fixed.fixedOutput);
  const held = await f.service.reserveLive("buyer", reservation(q.id, accepted.termsKey));
  assert.equal(f.reserved(), fixed.fixedOutput);
  assert.equal(held.state, "held");
  assert.equal(held.recipientNet, fixed.fixedOutput);
  assert.equal(f.feed.reads, 0);
});

test("both CKB directions lock the disclosed net, require two private approvals and create no payment", async t => {
  const f = setup(t);
  const testConfig = {
    protocolWallet: "treasury",
    wallets: [{id:"treasury", label:"Fixture treasury", endpoint:"http://127.0.0.1:1", pubkey:"02"+"34".repeat(32)}],
    assets: [{symbol:"USDT", label:"Test USDT", decimals:6, network:"CKB testnet",
      typeScript:{code_hash:"0x"+"ab".repeat(32), hash_type:"type", args:"0x02"}, source:"https://example.test/usdt"}],
  };
  const neverSend = new Proxy(liveFiber, { get: (_target, prop) => () => assert.fail("Unexpected Fiber RPC "+String(prop)) });
  const fiber = new FiberService(f.store, testConfig, neverSend);
  const fits = new ProviderSettlements(f.store, f.service, fiber, new Negotiation(f.store));
  for (const direction of ["CKB to token", "token to CKB", "fixed token to CKB"]) {
    const reverse = direction !== "CKB to token";
    const actor = direction;
    const input = reverse ? { from: "USDT", to: "CKB", amount: "20000000" } : {};
    const terms = direction === "fixed token to CKB" ? { pricing: "fixed", fixedOutput: "1880000000" } : {};
    let watch = await f.service.estimate(actor, f.request({ ...input, ...terms }));
    assert.equal(watch.recipientNet, reverse ? "1880000000" : "19800000");
    if (direction === "fixed token to CKB") {
      assert.equal(watch.conversion.grossOutput, "2000000000");
      assert.equal(watch.conversion.providerFee, "20000000");
      const review = await f.service.liveQuote("desk", watch.id);
      f.service.acceptFixed("desk", reservation(watch.id, review.termsKey));
      watch = await f.service.liveQuote(actor, watch.id);
    }
    const held = await f.service.reserveLive(actor, reservation(watch.id, watch.termsKey));
    const proposal = fits.create(actor, { quote: held.id });
    const recipient = proposal.members.find(m => m.id === proposal.fit.fee?.recipient);
    assert.equal(recipient?.actor, reverse ? actor : "desk");
    assert.equal(proposal.fit.fee?.gross, reverse ? 1_980_000_000 : 2_100_000_000);
    assert.equal(proposal.fit.fee?.net, reverse ? 1_880_000_000 : 2_000_000_000);
    assert.equal(proposal.fit.fee?.amount, 100_000_000);
    assert.deepEqual(proposal.voters, []);
    const approval = { id: proposal.id, digest: proposal.digest, confirm: true };
    await assert.rejects(() => fits.approve("unrelated", approval), NotFound);
    assert.equal((await fits.approve(actor, approval)).state, "review");
    assert.equal(f.service.quote(actor, held.id).state, "held");
    assert.equal((await fits.approve("desk", approval)).state, "committed");
    assert.equal(f.service.quote(actor, held.id).state, "committed");
  }
  assert.equal(f.store.db.prepare("SELECT count(*) AS n FROM checkout_invoices").get()?.n, 0);
});
