import { baseUnits, feeBasisPoints, humanUnits } from "../src/market/units.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MarketPrices,
  PRICE_ASSETS,
  PriceUnavailable,
  referenceConversion,
} from "../src/market/prices.ts";
import type { PriceAsset } from "../src/market/prices.ts";
import { InputError } from "../src/matching/model.ts";
const now = Date.parse("2026-12-10T12:00:00Z");
function fixture(
  options: {
    stale?: boolean;
    failPrimary?: boolean;
    disagree?: boolean;
    wrongAsset?: boolean;
  } = {},
) {
  let calls = 0;
  const fetcher = (async (input: string | URL | Request) => {
    calls++;
    const url = String(input),
      time = new Date(now - (options.stale ? 660_000 : 30_000)).toISOString();
    if (url.includes("coingecko"))
      return new Response(
        JSON.stringify({
          "nervos-network": {
            usd: 0.01,
            last_updated_at: Date.parse(time) / 1000,
          },
          bitcoin: { usd: 100000, last_updated_at: Date.parse(time) / 1000 },
          tether: { usd: 0.98, last_updated_at: Date.parse(time) / 1000 },
          "usd-coin": { usd: 1.01, last_updated_at: Date.parse(time) / 1000 },
        }),
        { status: options.failPrimary ? 429 : 200 },
      );
    const asset = (Object.keys(PRICE_ASSETS) as PriceAsset[]).find((a) =>
      url.endsWith(PRICE_ASSETS[a].paprika),
    )!;
    return new Response(
      JSON.stringify({
        id: PRICE_ASSETS[asset].paprika,
        symbol: options.wrongAsset ? "WRONG" : asset === "CWBTC" ? "BTC" : asset,
        last_updated: time,
        quotes: {
          USD: {
            price:
              asset === "CWBTC" ? 100000 : asset === "CKB"
                ? options.disagree
                  ? 0.02
                  : 0.0101
                : asset === "USDT"
                  ? 0.98
                  : 1.01,
          },
        },
      }),
    );
  }) as typeof fetch;
  return {
    prices: new MarketPrices({
      fetcher,
      key: "test-placeholder",
      clock: () => now,
    }),
    calls: () => calls,
  };
}
test("two sources confirm exact assets; concurrent requests coalesce and cache", async () => {
  const f = fixture();
  const [a, b] = await Promise.all([f.prices.read(), f.prices.read()]);
  assert.equal(f.calls(), 5);
  assert.deepEqual(a, b);
  assert.ok(a.assets.every((a) => a.status === "confirmed"));
  await f.prices.read();
  assert.equal(f.calls(), 5);
});
test("stale, disputed or single-source prices cannot produce a firm reference quote", async () => {
  for (const options of [
    { stale: true },
    { failPrimary: true },
    { disagree: true },
    { wrongAsset: true },
  ]) {
    const snapshot = await fixture(options).prices.read();
    assert.throws(
      () =>
        referenceConversion(
          snapshot,
          { from: "CKB", to: "USDT", amount: "10000000000", feeBps: 100 },
          now,
        ),
      PriceUnavailable,
    );
  }
  const fallback = await fixture({ failPrimary: true }).prices.read();
  assert.equal(fallback.assets[0].reference?.provider, "CoinPaprika");
  assert.equal(fallback.assets[0].status, "single-source");
});
test("conversion uses integer arithmetic, a real stablecoin price and the capped fee", async () => {
  const snapshot = await fixture().prices.read();
  const quote = referenceConversion(
    snapshot,
    { from: "CKB", to: "USDT", amount: "10000000000", feeBps: 100 },
    now,
  );
  assert.equal(quote.grossOutput, "1020408");
  assert.equal(quote.netOutput, "1010204");
  assert.equal(quote.providerFee, "10204");
  assert.throws(
    () =>
      referenceConversion(
        snapshot,
        { from: "CKB", to: "USDT", amount: "10000000000", feeBps: 501 },
        now,
      ),
    InputError,
  );
  assert.throws(
    () =>
      referenceConversion(
        snapshot,
        { from: "CKB", to: "USDT", amount: "10000000000", feeBps: -1 },
        now,
      ),
    InputError,
  );
  assert.throws(
    () =>
      referenceConversion(
        snapshot,
        { from: "CKB", to: "USDT", amount: "10000000000", feeBps: 0 },
        now + 60_001,
      ),
    PriceUnavailable,
  );
  assert.throws(
    () =>
      referenceConversion(
        snapshot,
        { from: "CKB", to: "USDT", amount: "1", feeBps: 0 },
        now,
      ),
    InputError,
  );
});

test("decimal input preserves exact base units and rejects exponent/precision/fee overflow", () => {
  assert.equal(baseUnits("0.00000001", 8), "1");
  assert.equal(baseUnits("0.000000", 6, true), "0");
  assert.throws(() => baseUnits("0", 6));
  assert.equal(baseUnits("1.000001", 6), "1000001");
  assert.equal(humanUnits("1000001", 6), "1.000001");
  assert.equal(humanUnits("0", 8), "0");
  assert.equal(feeBasisPoints("0.01"), 1);
  assert.equal(feeBasisPoints("5.00"), 500);
  for (const value of ["1e2", "0.000000001", "-1", "10000000000000"])
    assert.throws(() => baseUnits(value, 8));
  for (const value of ["5.01", "10", "0.001", "-1"])
    assert.throws(() => feeBasisPoints(value));
});

test("rounding never charges more than the declared provider fee, even at dust precision", async () => {
  const snapshot = await fixture().prices.read();
  for (const asset of snapshot.assets)
    for (const source of asset.sources) source.usdE12 = "1000000000000";
  for (const amount of ["1", "2", "19", "20", "21", "9999", "10000", "10001"])
    for (const feeBps of [0, 1, 100, 500]) {
      const quote = referenceConversion(
        snapshot,
        { from: "USDT", to: "USDC", amount, feeBps },
        now,
      );
      assert.ok(
        BigInt(quote.providerFee) * 10000n <=
          BigInt(quote.grossOutput) * BigInt(feeBps),
      );
      assert.equal(
        BigInt(quote.netOutput) + BigInt(quote.providerFee),
        BigInt(quote.grossOutput),
      );
    }
});

test("testnet CWBTC uses independently verified BTC reference prices with eight-decimal units",async()=>{
 const snapshot=await fixture().prices.read();
 assert.equal(snapshot.assets.find(a=>a.asset==="CWBTC")?.status,"confirmed");
 const conversion=referenceConversion(snapshot,{from:"CKB",to:"CWBTC",amount:"10000000000",feeBps:0},now);
 assert.equal(conversion.netOutput,"1000");
 const wrong=await fixture({wrongAsset:true}).prices.read();
 assert.throws(()=>referenceConversion(wrong,{from:"CKB",to:"CWBTC",amount:"10000000000",feeBps:0},now),PriceUnavailable);
});
