import assert from "node:assert/strict";
import { test } from "node:test";
import { parseTerms } from "../src/matching/model.ts";
import type { Order } from "../src/matching/model.ts";
import { findFits, verifyFit } from "../src/matching/search.ts";
import { CKB_RESOURCE, LEGACY_FEE_POLICY, SHANNONS_PER_CKB, fitMembers } from "../src/matching/fee.ts";
import { Store, Conflict } from "../src/server/store.ts";
const lots = (items: Record<string, number>) =>
  Object.entries(items).map(([resource, quantity]) => ({ resource, quantity }));
function order(
  id: string,
  give: Record<string, number>,
  need: Record<string, number>,
): Order {
  return {
    id,
    actor: id,
    room: "room",
    name: id,
    ...parseTerms({ give: lots(give), need: lots(need) }),
  };
}
test("Jules net 1200 CKB needs gross 1201, and the matcher allocates the exact gross payout", () => {
  const jules = order("jules", { laptop: 1 }, { CKB: 1200 });
  for (const amount of [1200, 1200.99999999]) {
    const group = [jules, order("buyer", { CKB: amount }, { laptop: 1 })];
    assert.equal(verifyFit(group), null);
    assert.equal(findFits(group).fits.length, 0);
  }
  const group = [jules, order("buyer", { CKB: 1201 }, { laptop: 1 })];
  const fit = verifyFit(group)!;
  assert.equal(fit.id, "wallet:ckb1:buyer~jules");
  assert.deepEqual(fit.fee, {
    policy: "ckb1",
    resource: CKB_RESOURCE,
    recipient: "jules",
    amount: SHANNONS_PER_CKB,
    gross: 1201 * SHANNONS_PER_CKB,
    net: 1200 * SHANNONS_PER_CKB,
  });
  assert.equal(
    fit.transfers.find((t) => t.to === "jules")!.quantity,
    1201 * SHANNONS_PER_CKB,
  );
  assert.equal(
    jules.need[0].quantity,
    1200 * SHANNONS_PER_CKB,
    "quoted terms must stay immutable",
  );
  assert.equal(findFits(group).fits[0].id, fit.id);
});
test("one fee belongs to the primary recipient; secondary cash recipients keep their own minimum", () => {
  const fit = verifyFit([
    order("buyer", { CKB: 1206 }, { laptop: 1, charger: 1 }),
    order("jules", { laptop: 1 }, { CKB: 1200 }),
    order("repair", { charger: 1 }, { CKB: 5 }),
  ])!;
  assert.equal(fit.fee!.recipient, "jules");
  assert.equal(
    fit.transfers.find((t) => t.to === "repair")!.quantity,
    5 * SHANNONS_PER_CKB,
  );
  assert.equal(
    fit.transfers
      .filter((t) => t.resource === CKB_RESOURCE)
      .reduce((sum, t) => sum + t.quantity, 0),
    1206 * SHANNONS_PER_CKB,
  );
});
test("barter and non-CKB trades carry no fee; CKB input normalizes exactly to integer shannons", () => {
  const fit = verifyFit([
    order("a", { clay: 3 }, { kiln: 1 }),
    order("b", { kiln: 1 }, { clay: 3 }),
  ])!;
  assert.equal(fit.fee, undefined);
  assert.equal(fit.id, "a~b");
  const usd = verifyFit([
    order("a", { "usd cent": 5000 }, { dock: 1 }),
    order("b", { dock: 1 }, { "usd cent": 5000 }),
  ])!;
  assert.equal(usd.fee, undefined);
  assert.equal(
    order("small", { CKB: 0.00000001 }, { dock: 1 }).give[0].quantity,
    1,
  );
  assert.throws(
    () => order("fraction", { CKB: 1.000000001 }, { dock: 1 }),
    /eight decimal/,
  );
  assert.throws(
    () => order("duplicate", { CKB: 1, "ckb shannon": 1 }, { dock: 1 }),
    /repeated/,
  );
});
test("fee policy invalidates old pending votes and preserves the approved net minimum", (t) => {
  const db = new Store(":memory:", false);
  t.after(() => db.db.close());
  const room = db.createRoom("CKB payout").id;
  const a = db.publish("buyer", {
    room,
    name: "Buyer",
    give: lots({ CKB: 1201 }),
    need: lots({ laptop: 1 }),
  });
  const b = db.publish("jules", {
    room,
    name: "Jules",
    give: lots({ laptop: 1 }),
    need: lots({ CKB: 1200 }),
  });
  const fit = db.snapshot("buyer", room).fits[0];
  const legacyId = [a.id, b.id].sort().join("~");
  db.db.prepare("INSERT INTO votes VALUES(?,?)").run(legacyId, "buyer");
  db.db.prepare("INSERT INTO votes VALUES(?,?)").run("wallet:ckb10:" + legacyId, "buyer");
  assert.deepEqual(db.snapshot("buyer", room).fits[0].voters, []);
  assert.throws(() => db.approve("buyer", legacyId), Conflict);
  db.approve("buyer", fit.id);
  db.approve("jules", fit.id);
  const agreement = db.snapshot("jules", room).agreements[0];
  assert.equal(agreement.fit.fee!.amount, SHANNONS_PER_CKB);
  assert.equal(
    agreement.members.find((o) => o.actor === "jules")!.need[0].quantity,
    1200 * SHANNONS_PER_CKB,
  );
});

test("members can still reopen an agreement signed with the original 10 CKB policy", t => {
  const store = new Store(":memory:", false);
  t.after(() => store.db.close());
  const members = [order("buyer", {CKB: 1210}, {laptop: 1}), order("seller", {laptop: 1}, {CKB: 1200})];
  const original = verifyFit(members, undefined, true, LEGACY_FEE_POLICY)!;
  const signed = {fit: original, members, acceptedAt: "2026-12-14T12:00:00.000Z"};
  store.db.prepare("INSERT INTO deals(id,record) VALUES(?,?)").run(original.id, JSON.stringify(signed));
  assert.equal(original.fee?.amount, 10 * SHANNONS_PER_CKB);
  assert.deepEqual(store.agreementForMembers(fitMembers(original.id)), signed);
  assert.notEqual(verifyFit(members)?.id, original.id);
});

test("primary-recipient ties are stable across order permutations and CKB precision/caps are exact", () => {
  const group = [
    order("buyer", { CKB: 30 }, { a: 1, b: 1 }),
    order("alpha", { a: 1 }, { CKB: 10 }),
    order("beta", { b: 1 }, { CKB: 10 }),
  ];
  assert.equal(verifyFit(group)!.fee!.recipient, "alpha");
  assert.deepEqual(verifyFit([...group].reverse())!.fee, verifyFit(group)!.fee);
  assert.equal(order("limit", { CKB: 10000 }, { x: 1 }).give[0].quantity, 1e12);
  assert.throws(() => order("over", { CKB: 10000.00000001 }, { x: 1 }));
  assert.equal(
    order("decimal", { CKB: 1234.12345678 }, { x: 1 }).give[0].quantity,
    123412345678,
  );
});
