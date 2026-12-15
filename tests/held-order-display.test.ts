import assert from "node:assert/strict";
import { test } from "node:test";
import { displayOrder, receiptTitle, resumeKey } from "../src/app/held-order-display.ts";
import type { HeldOrderView } from "../src/market/held-order-types.ts";
import { nativeCkb, tokenAsset } from "../src/payments/assets.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";
const token = tokenAsset({
  symbol: "CWBTC",
  label: "test cWBTC",
  network: "CKB testnet",
  decimals: 8,
  typeScript: cwbtcTypeScript,
  source: "https://www.fiber.world/",
});
function view(): HeldOrderView {
  return {
    id: "order",
    version: "customer-revision",
    role: "customer",
    status: "draft",
    expiresAt: "2026-12-31T12:00:00Z",
    approved: false,
    canApprove: true,
    canCancel: true,
    configured: true,
    pricing: "market",
    minimumReceived: "100",
    providerFeeCapBps: 500,
    rateStatus: "ready",
    rateVersion: "priced",
    acceptedVersion: null,
    acceptedAt: null,
    payoutNeeded: false,
    refundNeeded: false,
    walletNode: null,
    feeCredit: null,
    requirements: [],
    receipts: [],
    terms: {
      customerSends: { asset: nativeCkb, amount: "5100000000" },
      providerSends: { asset: token, amount: "146" },
      customerReceives: { asset: token, amount: "146" },
      providerReceives: { asset: nativeCkb, amount: "5000000000" },
      fee: { asset: nativeCkb, amount: "100000000" },
      feePolicy: "ckb1",
    },
  };
}
test("the customer's market authorization is for a fixed spend and a floor, with a separate current estimate", () => {
  const v = view();
  const model = displayOrder(v);
  assert.equal(model.give, "51 CKB");
  assert.equal(model.approve, "Approve and hold 51 CKB");
  assert.equal(model.receive, "0.000001 cWBTC");
  assert.equal(model.estimate, "0.00000146 cWBTC");
  assert.equal(model.expectedCapacityVersion, v.version);
  v.rateStatus = "unavailable";
  assert.equal(displayOrder(v).estimate, null);
});
test("a provider reviews the actual signed token amounts and cannot see a stale spend presented as current", () => {
  const v = view();
  v.role = "provider";
  v.status = "awaiting-provider";
  assert.equal(displayOrder(v).approve, "Accept and hold 0.00000146 cWBTC");
  assert.equal(displayOrder(v).receive, "50 CKB");
  assert.equal(displayOrder(v).expectedCapacityVersion, "priced");
  v.rateStatus = "below-minimum";
  assert.match(displayOrder(v).next, /below/);
  v.rateStatus = "unavailable";
  assert.equal(displayOrder(v).give, null);
  v.pricing = "fixed";
  v.rateVersion = null;
  assert.equal(displayOrder(v).give, "0.00000146 cWBTC");
  assert.equal(displayOrder(v).expectedCapacityVersion, v.version);
});
test("terminal records distinguish proposed terms, confirmed payout and recovery for the original wallet", () => {
  const v = view();
  v.status = "expired";
  assert.equal(displayOrder(v).giveLabel, "Proposed payment");
  assert.match(displayOrder(v).next, /released/);
  v.status = "refunding";
  v.approved = true;
  v.refundNeeded = true;
  assert.equal(displayOrder(v).needsWallet, true);
  assert.match(displayOrder(v).next, /return invoice/);
  const key = resumeKey(v, "node");
  v.receipts.push({
    kind: "refund",
    role: "customer",
    asset: nativeCkb,
    amount: "5100000000",
    hash: "original",
    status: "paid",
  });
  assert.notEqual(resumeKey(v, "node"), key);
  assert.equal(receiptTitle(v.receipts[0], "customer"), "Your return");
  v.status = "complete";
  v.refundNeeded = false;
  v.acceptedAt = v.expiresAt;
  assert.equal(displayOrder(v).receiveLabel, "You received");
  assert.equal(displayOrder(v).estimate, null);
});
