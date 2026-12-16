import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { Store, Conflict, Denied, NotFound } from "../src/server/store.ts";
import { Providers } from "../src/market/providers.ts";
import type { PriceSnapshot } from "../src/market/prices.ts";
import { InputError } from "../src/matching/model.ts";
function setup(path = ":memory:") {
  let now = Date.parse("2026-12-10T12:00:00Z"),
    reads = 0;
  const store = new Store(path),
    prices = {
      read: async (): Promise<PriceSnapshot> => {
        reads++;
        return {
          checkedAt: new Date(now).toISOString(),
          expiresAt: new Date(now + 60000).toISOString(),
          referenceOnly: true,
          assets: (["CKB", "USDT", "USDC", "CWBTC"] as const).map((asset) => ({
            asset,
            status: "confirmed",
            disagreementBps: 0,
            reference: {
              provider: "CoinGecko",
              usdE12: "1000000000000",
              updatedAt: new Date(now).toISOString(),
            },
            sources: (["CoinGecko", "CoinPaprika"] as const).map(
              (provider) => ({
                provider,
                usdE12: "1000000000000",
                updatedAt: new Date(now).toISOString(),
              }),
            ),
          })),
        };
      },
    };
  const service = new Providers(store, prices, () => now);
  const payload = {
    name: "Cross-currency provider",
    note: "One shared pool",
    inputs: ["CKB", "USDT", "USDC"],
    outputs: [
      { asset: "USDT", capacity: "10000000" },
      { asset: "USDC", capacity: "10000000" },
    ],
    feeBps: 100,
    requestId: randomUUID(),
  };
  const provider = service.save("provider", payload);
  const request = (from = "CKB", to = "USDT", amount = "600000000") => ({
    id: provider.id,
    version: provider.version,
    from,
    to,
    amount,
    minimum: "0",
    requestId: randomUUID(),
  });
  return {
    store,
    prices,
    service,
    provider,
    payload,
    request,
    clock: () => now,
    advance: (ms: number) => {
      now += ms;
    },
    reads: () => reads,
  };
}
test("provider IFs have multiple branches but one owned inventory pool, exact inputs and paginated search", (t) => {
  const f = setup();
  t.after(() => f.store.db.close());
  assert.equal(f.provider.inputs.length, 3);
  assert.equal(f.provider.outputs.length, 2);
  assert.equal(f.service.save("provider", f.payload).id, f.provider.id);
  assert.throws(
    () => f.service.save("provider", { ...f.payload, requestId: randomUUID() }),
    Conflict,
  );
  assert.throws(
    () =>
      f.service.save("other", {
        ...f.payload,
        id: f.provider.id,
        version: 1,
        requestId: randomUUID(),
      }),
    Denied,
  );
  assert.throws(
    () =>
      f.service.save("sample-example-test", {
        ...f.payload,
        requestId: randomUUID(),
      }),
    Denied,
  );
  assert.throws(
    () =>
      f.service.save("bad", {
        ...f.payload,
        feeBps: 501,
        requestId: randomUUID(),
      }),
    InputError,
  );
  for (let i = 0; i < 24; i++)
    f.service.save("provider-" + i, {
      ...f.payload,
      name: `Desk ${i}`,
      requestId: randomUUID(),
    });
  const first = f.service.list("viewer", {
      q: "Desk",
      from: "CKB",
      to: "USDC",
    }),
    second = f.service.list("viewer", { q: "Desk", offset: 20 });
  assert.equal(first.total, 24);
  assert.equal(first.items.length, 20);
  assert.equal(second.items.length, 4);
  assert.equal(
    new Set([...first.items, ...second.items].map((p) => p.id)).size,
    24,
  );
  assert.equal(f.service.list("viewer", { q: "%" }).total, 0);
});
test("market quote conserves output, uses capped provider fee, preserves net minimum and stays non-executable", async (t) => {
  const f = setup();
  t.after(() => f.store.db.close());
  const input = f.request();
  const quote = await f.service.estimate("buyer", input);
  assert.equal(quote.conversion.grossOutput, "6000000");
  assert.equal(quote.conversion.providerFee, "60000");
  assert.equal(quote.conversion.netOutput, "5940000");
  assert.equal(quote.settlementEnabled, false);
  assert.equal(quote.state, "quoted");
  assert.equal(f.service.get("buyer", f.provider.id).outputs[0].reserved, "0");
  assert.equal((await f.service.estimate("buyer", input)).id, quote.id);
  assert.equal(f.reads(), 1);
  await assert.rejects(
    () => f.service.estimate("buyer", { ...input, amount: "1" }),
    Conflict,
  );
  await assert.rejects(
    () => f.service.estimate("buyer", { ...f.request(), minimum: "5940001" }),
    /minimum/,
  );
  await assert.rejects(
    () => f.service.estimate("provider", f.request()),
    Denied,
  );
  assert.throws(() => f.service.quote("stranger", quote.id), NotFound);
});
test("competing branches reserve the same output capacity atomically and retry without double counting", async (t) => {
  const f = setup();
  t.after(() => f.store.db.close());
  const [a, b] = await Promise.all([
    f.service.estimate("a", f.request()),
    f.service.estimate("b", f.request("USDC", "USDT", "6000000")),
  ]);
  const reserve = { id: a.id, confirm: true, requestId: randomUUID() };
  f.service.reserve("a", reserve);
  assert.equal(f.service.reserve("a", reserve).id, a.id);
  assert.equal(
    f.service.get("provider", f.provider.id).outputs[0].available,
    "4060000",
  );
  assert.equal(f.service.quote("b", b.id).canReserve, false);
  assert.throws(
    () =>
      f.service.reserve("b", {
        id: b.id,
        confirm: true,
        requestId: randomUUID(),
      }),
    /shared capacity/,
  );
  assert.throws(
    () =>
      f.service.save("provider", {
        ...f.payload,
        id: f.provider.id,
        version: 1,
        outputs: [{ asset: "USDT", capacity: "1" }],
        requestId: randomUUID(),
      }),
    /reservations/,
  );
  assert.throws(
    () => f.service.cancel("stranger", { id: a.id, requestId: randomUUID() }),
    NotFound,
  );
  f.service.cancel("provider", { id: a.id, requestId: randomUUID() });
  assert.equal(
    f.service.get("provider", f.provider.id).outputs[0].available,
    "10000000",
  );
  assert.equal(
    f.service.reserve("b", { id: b.id, confirm: true, requestId: randomUUID() })
      .state,
    "held",
  );
});
test("stale edits and pause block new holds while existing quote terms remain immutable and cancellable", async (t) => {
  const f = setup();
  t.after(() => f.store.db.close());
  const a = await f.service.estimate("a", f.request());
  const b = await f.service.estimate("b", f.request("CKB", "USDC"));
  f.service.reserve("a", { id: a.id, confirm: true, requestId: randomUUID() });
  f.service.save("provider", {
    ...f.payload,
    id: f.provider.id,
    version: 1,
    feeBps: 500,
    requestId: randomUUID(),
  });
  assert.equal(f.service.quote("a", a.id).conversion.feeBps, 100);
  assert.equal(f.service.quote("a", a.id).state, "held");
  assert.equal(f.service.quote("b", b.id).canReserve, false);
  assert.throws(
    () =>
      f.service.reserve("b", {
        id: b.id,
        confirm: true,
        requestId: randomUUID(),
      }),
    /terms changed/,
  );
  assert.throws(
    () =>
      f.service.pause("provider", {
        id: f.provider.id,
        version: 1,
        paused: true,
        requestId: randomUUID(),
      }),
    Conflict,
  );
  f.service.pause("provider", {
    id: f.provider.id,
    version: 2,
    paused: true,
    requestId: randomUUID(),
  });
  assert.equal(f.service.list("buyer").total, 0);
  assert.equal(f.service.quote("a", a.id).canCancel, true);
  f.advance(60001);
  assert.equal(f.service.quote("a", a.id).state, "expired");
  assert.equal(
    f.service.get("provider", f.provider.id).outputs[0].reserved,
    "0",
  );
});
test("reservations and requester access survive restart; expiry releases capacity and retry never renews it", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "if-provider-"));
  let reopened: Store | undefined;
  t.after(() => {
    reopened?.db.close();
    const target = resolve(directory);
    if (!target.startsWith(resolve(tmpdir()) + sep))
      throw Error("Invalid temporary cleanup path");
    rmSync(target, { recursive: true, force: true });
  });
  const f = setup(join(directory, "board.db"));
  const quote = await f.service.estimate("buyer", f.request());
  const input = { id: quote.id, confirm: true, requestId: randomUUID() };
  f.service.reserve("buyer", input);
  f.store.db.close();
  reopened = new Store(join(directory, "board.db"));
  const service = new Providers(reopened, f.prices, f.clock);
  assert.equal(service.quote("buyer", quote.id).state, "held");
  assert.equal(service.quotes("stranger").total, 0);
  assert.equal(service.quotes("provider").total, 1);
  f.advance(60001);
  assert.equal(service.reserve("buyer", input).state, "expired");
  assert.equal(
    service.get("buyer", f.provider.id).outputs[0].available,
    "10000000",
  );
  assert.throws(
    () => service.reserve("buyer", { ...input, requestId: randomUUID() }),
    /expired/,
  );
});
test("provider changes while rates load are checked again before an immutable quote is created", async (t) => {
  const f = setup();
  t.after(() => f.store.db.close());
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const service = new Providers(
    f.store,
    {
      read: async () => {
        await gate;
        return f.prices.read();
      },
    },
    f.clock,
  );
  const pending = service.estimate("buyer", f.request());
  f.service.pause("provider", {
    id: f.provider.id,
    version: 1,
    paused: true,
    requestId: randomUUID(),
  });
  release();
  await assert.rejects(pending, /changed while prices loaded/);
  assert.equal(service.quotes("buyer").total, 0);
});


test("cWBTC reservations protect the shared fourth-asset pool from shrink or removal", async (t) => {
  const f = setup();
  t.after(() => f.store.db.close());
  const provider = f.service.save("cwbtc-provider", {
    requestId: randomUUID(), name: "Test cWBTC desk", inputs: ["CKB", "USDT", "USDC", "CWBTC"],
    outputs: [{asset:"CWBTC",capacity:"1000000000"}], feeBps: 0,
  });
  const quote = await f.service.estimate("buyer", {id:provider.id,version:provider.version,from:"CKB",to:"CWBTC",amount:"100000000",minimum:"1",requestId:randomUUID()});
  f.service.reserve("buyer", {id:quote.id,confirm:true,requestId:randomUUID()});
  for (const outputs of [[{asset:"CWBTC",capacity:"1"}],[{asset:"USDT",capacity:"1000000000"}]]) {
    assert.throws(() => f.service.save("cwbtc-provider", {id:provider.id,version:provider.version,name:provider.name,inputs:provider.inputs,outputs,feeBps:0,requestId:randomUUID()}), Conflict);
  }
  assert.equal(f.service.get("buyer", provider.id).outputs[0].reserved,"100000000");
});

test("request folders count both roles before pagination and never disclose watches", async (t) => {
  const f = setup();
  t.after(() => f.store.db.close());
  const second = f.service.save("second", { ...f.payload, requestId: randomUUID() });
  for (let i = 0; i < 22; i++) await f.service.estimate("second", f.request());
  await f.service.estimate("provider", { ...f.request(), id: second.id });
  await f.service.estimate("second", { ...f.request(), pricing: "market", watchOnly: true });
  const page = f.service.quotes("provider", undefined, 20, "incoming");
  assert.deepEqual(page.counts, { incoming: 22, outgoing: 1 });
  assert.equal(page.total, 22);
  assert.equal(page.items.length, 2);
  assert.ok(page.items.every(item => item.providerOwn && !item.watchOnly));
  const sent = f.service.quotes("provider", undefined, 0, "outgoing");
  assert.equal(sent.items.length, 1);
  assert.equal(sent.items[0].own, true);
  assert.equal(f.service.quotes("provider", second.id, 0, "incoming").total, 0);
  assert.deepEqual(f.service.quotes("outsider").counts, { incoming: 0, outgoing: 0 });
  assert.throws(() => f.service.quotes("second", undefined, 0, "invalid"), InputError);
});

test("direct requests must fit the available provider balance and gross CKB limit before saving", async t => {
  const f = setup();
  t.after(() => f.store.db.close());
  const direct = { execution: "fiber-held-v1", pricing: "fixed", fixedOutput: "10000000" };
  const attempt = (terms: Record<string, unknown>) => f.service.estimate("customer", {
    ...f.request(), ...direct, ...terms,
  });
  await assert.rejects(attempt({amount:"999900000001"}), /9999 CKB/);
  await assert.rejects(attempt({fixedOutput:"10000001"}), /cannot cover/);
  await assert.rejects(attempt({pricing:"market", fixedOutput:undefined, minimum:"10000001"}), /cannot cover/);
  assert.equal(f.service.quotes("customer").total, 0);
  await attempt({amount:"999900000000"});
  // A market price can move. Its floor is the customer's binding requirement.
  await attempt({pricing:"market", amount:"1200000000", fixedOutput:undefined, minimum:"10000000"});
  await f.service.estimate("customer", {...f.request(), pricing:"market", minimum:"10000001", watchOnly:true});
  assert.equal(f.service.quotes("customer").total, 3);
  const competing = await f.service.estimate("other", f.request());
  f.service.reserve("other", {id:competing.id, confirm:true, requestId:randomUUID()});
  await assert.rejects(attempt({}), /cannot cover/);
  assert.equal(f.service.quotes("customer").total, 3);
});

test("a CKB payout requires provider capacity for both the recipient and the fee", async t => {
  const f = setup();
  t.after(() => f.store.db.close());
  const desk = f.service.save("second", {
    requestId:randomUUID(), name:"Reverse pair", inputs:["CWBTC"],
    outputs:[{asset:"CKB", capacity:"200000000"}], feeBps:0,
  });
  const base = () => ({
    requestId:randomUUID(), id:desk.id, version:desk.version, execution:"fiber-held-v1",
    from:"CWBTC", to:"CKB", amount:"100",
  });
  await assert.rejects(f.service.estimate("customer",{...base(), pricing:"market", minimum:"100000001"}), /cannot cover/);
  await assert.rejects(f.service.estimate("customer",{...base(), pricing:"fixed", fixedOutput:"100000001"}), /cannot cover/);
  const saved = await f.service.estimate("customer",{...base(), pricing:"fixed", fixedOutput:"100000000"});
  assert.equal(saved.conversion.netOutput,"200000000");
  assert.equal(f.service.quotes("customer").total,1);
});
