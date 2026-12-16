import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutTransfers } from "../src/matching/checkout.ts";
import { CKB_RESOURCE, FIT_FEE, SHANNONS_PER_CKB } from "../src/matching/fee.ts";
import { ckbEntryFromLimit, ckbGiveLimit, MAX_CKB_GIVE_AMOUNT } from "../src/matching/offer-amount.ts";
import { verifyFit } from "../src/matching/search.ts";
import type { Lot, Order } from "../src/matching/model.ts";

const cash = (quantity: number): Lot => ({ resource: CKB_RESOURCE, quantity });
const plant = (resource: string): Lot => ({ resource, quantity: 1 });
const offer = (id: string, give: Lot[], need: Lot[]): Order =>
  ({ id, actor: id, room: "garden", name: id, give, need, from: null, until: null });

test("one CKB before fees matches a one CKB net request, including a mixed goods payment", () => {
  const unit = SHANNONS_PER_CKB;
  const fit = verifyFit([
    offer("desk", [plant("pot"), cash(ckbGiveLimit(unit))], [plant("orchid")]),
    offer("phone", [plant("orchid")], [plant("pot"), cash(unit)]),
  ]);
  assert.ok(fit);
  assert.equal(fit.fee?.gross, 2 * unit);
  assert.equal(fit.fee?.net, unit);
  const payments = checkoutTransfers(fit).filter(t => t.resource === CKB_RESOURCE);
  assert.deepEqual(payments.map(t => [t.kind, t.quantity]), [["payout", unit], ["protocol-fee", unit]]);
});

test("reopening or editing a saved CKB cap never compounds the fee or increases a small contribution", () => {
  for (const cap of [1, FIT_FEE, FIT_FEE + 1, 200000000, 1_000_000_000_000]) {
    const entry = ckbEntryFromLimit(cap);
    assert.equal(entry.totalOnly ? entry.amount : ckbGiveLimit(entry.amount), cap);
  }
  assert.equal(ckbGiveLimit(MAX_CKB_GIVE_AMOUNT), 1_000_000_000_000);
  for (const invalid of [0, -1, 0.5, NaN, MAX_CKB_GIVE_AMOUNT + 1])
    assert.throws(() => ckbGiveLimit(invalid));
});

test("additional CKB contributors do not multiply a Fit’s success fee", () => {
  const unit = SHANNONS_PER_CKB;
  const fit = verifyFit([
    offer("a", [cash(ckbGiveLimit(unit))], [plant("orchid")]),
    offer("b", [cash(ckbGiveLimit(unit))], [plant("magnolia")]),
    offer("garden", [plant("orchid"), plant("magnolia")], [cash(2 * unit)]),
  ]);
  assert.ok(fit);
  const transfers = checkoutTransfers(fit);
  const total = (kind: string) => transfers
    .filter(t => t.resource === CKB_RESOURCE && t.kind === kind)
    .reduce((n, t) => n + t.quantity, 0);
  assert.equal(total("protocol-fee"), FIT_FEE);
  assert.equal(total("payout"), 2 * unit);
});
