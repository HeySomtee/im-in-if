import assert from "node:assert/strict";
import { test } from "node:test";
import { exchangeInput, exchangePreview, exchangeTotal, exchangeFee } from "../src/app/exchange-preview.ts";
import type { PricePoint, PriceSnapshot } from "../src/market/prices.ts";

const now = Date.UTC(2026, 11, 16);
const updatedAt = new Date(now).toISOString();
function price(asset: PricePoint["asset"], usdE12: string): PricePoint {
  const reference = { provider: "CoinGecko" as const, usdE12, updatedAt };
  return {
    asset, status: "confirmed", reference, disagreementBps: 0,
    sources: [reference, { ...reference, provider: "CoinPaprika" }],
  };
}
const market: PriceSnapshot = {
  checkedAt: updatedAt, expiresAt: new Date(now + 60_000).toISOString(), referenceOnly: true,
  assets: [price("CKB", "1290000000"), price("CWBTC", "43723000000000000")],
};
const draft = { from: "CKB", to: "CWBTC", amount: "2", minimum: "0.00000005", fixedOutput: "" } as const;

test("exchange preview compares the exact after-fee amount to the minimum", () => {
  assert.equal(exchangeInput("2", "CKB"), "200000000");
  assert.equal(exchangeInput("1", "CKB"), "100000000");
  assert.deepEqual(exchangePreview(draft, 100, false, market, now), {
    net: "0.00000005", required: 5n, below: false,
  });
  assert.equal(exchangePreview({ ...draft, minimum: "0.00000006" }, 100, false, market, now).below, true);
  assert.equal(exchangePreview({ ...draft, amount: "100" }, 100, false, market, now).net, "0.00000293");
});

test("a stale or disputed price never supplies an estimate", () => {
  assert.equal(exchangePreview(draft, 0, false, market, now + 60_000).net, undefined);
  const disputed: PriceSnapshot = { ...market, assets: market.assets.map(a => ({ ...a, status: "disputed" })) };
  assert.equal(exchangePreview(draft, 0, false, disputed, now).net, undefined);
});

test("fixed payouts need no feed and reserve the CKB fee on the correct side", () => {
  assert.deepEqual(exchangePreview({ ...draft, fixedOutput: "0.000001" }, 100, true),
    { net: "0.000001", required: 100n });
  const reverse = { ...draft, from: "CWBTC", to: "CKB", fixedOutput: "2", amount: "0.000001" } as const;
  assert.deepEqual(exchangePreview(reverse, 100, true), { net: "2", required: 300000000n });
  assert.equal(exchangePreview(reverse, 0, false, market, now).net, "32.89379844");
});

test("fees are added exactly once to the amount exchanged, including fractional CKB", () => {
  assert.equal(exchangeTotal("1", "CKB"), "2");
  assert.equal(exchangeTotal("1.00000001", "CKB"), "2.00000001");
  assert.equal(exchangeTotal("0.00000001", "CWBTC"), "0.00000001");
  assert.equal(exchangeFee("CKB", "CWBTC"), "+ 1 CKB");
  assert.equal(exchangeFee("CWBTC", "CKB"), "1 CKB from payout");
  assert.equal(exchangeFee("USDT", "USDC"), "None");
  for (const value of ["0", "", "-1", "0.000000001", "1e-4"]) assert.throws(() => exchangeTotal(value, "CKB"));
});
