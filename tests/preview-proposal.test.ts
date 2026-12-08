import { test } from "node:test";
import assert from "node:assert/strict";
import { assessPreviewProposal, previewOrders } from "../src/app/preview-proposal.ts";

test("sample proposal uses shared matching: disconnected and partial stay open, full bid makes a Fit", () => {
  for (const [connected, bid, gap, valid] of [[false, 50, 50, false], [true, 35, 15, false], [true, 50, 0, true]] as const) {
    const result = assessPreviewProposal(previewOrders(connected, bid));
    assert.equal(result.cashGap, gap);
    assert.equal(result.fit !== null, valid);
  }
  const fit = assessPreviewProposal(previewOrders(true, 50)).fit!;
  assert.deepEqual(fit.transfers.filter(leg => leg.resource === "usd cent"), [
    { from: "ari", to: "jules", resource: "usd cent", quantity: 40000 },
    { from: "maya", to: "jules", resource: "usd cent", quantity: 30000 },
    { from: "sam", to: "jules", resource: "usd cent", quantity: 45000 },
    { from: "shop", to: "jules", resource: "usd cent", quantity: 5000 },
  ]);
});

test("enough cash cannot certify incompatible assets, duplicate actors or expired terms", () => {
  for (const invalidate of [
    (orders: ReturnType<typeof previewOrders>) => { orders[1].need[0].resource = "unavailable laptop"; },
    (orders: ReturnType<typeof previewOrders>) => { orders[1].actor = orders[0].actor; },
    (orders: ReturnType<typeof previewOrders>) => { orders[1].until = "2020-01-01T00:00:00Z"; },
  ]) {
    const orders = previewOrders(true, 50);
    invalidate(orders);
    const result = assessPreviewProposal(orders);
    assert.equal(result.cashGap, 0);
    assert.equal(result.fit, null);
  }
});
