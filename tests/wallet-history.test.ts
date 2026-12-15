import assert from "node:assert/strict";
import { test } from "node:test";
import { Store } from "../src/server/store.ts";
import { CKB_RESOURCE } from "../src/matching/fee.ts";
import { nativeCkb } from "../src/payments/assets.ts";
import { walletHistory } from "../src/payments/wallet-history.ts";

test("history returns each actor’s verified legs and original fee split, newest first", () => {
  const store = new Store(":memory:");
  try {
    store.db.exec("CREATE TABLE checkout_invoices(agreement TEXT, leg TEXT, hash TEXT, verified TEXT, state TEXT)");
    const members = ["a", "b", "c", "d"].map(id => ({ id, name: id.toUpperCase(), actor: id, room: "test" }));
    const fit = { id: "wallet:legacy", checkout: "personal-v1", transfers: [
      { from: "a", to: "b", resource: CKB_RESOURCE, quantity: 1100000000 },
      { from: "c", to: "d", resource: "fiber:test", quantity: 23 },
    ], fee: { amount: 1000000000, gross: 1100000000, net: 100000000, recipient: "b", resource: CKB_RESOURCE, policy: "ckb10" } };
    store.db.prepare("INSERT INTO deals VALUES(?,?)").run(fit.id, JSON.stringify({ fit, members }));
    const insert = store.db.prepare("INSERT INTO checkout_invoices VALUES(?,?,?,?,?)");
    insert.run(fit.id, "payout-0", "first", "2026-12-13T12:30:00Z", "proven");
    insert.run(fit.id, "payout-1", "other", "2026-12-13T12:31:00Z", "proven");
    insert.run(fit.id, "fee-a", "fee", null, "held");
    const list = (actor: string, offset = 0) => walletHistory(store, actor, [nativeCkb], offset);
    assert.deepEqual(list("a").items.map(i => [i.hash, i.amount, i.direction]), [["first", 100000000, "sent"]]);
    assert.deepEqual(list("b").items.map(i => [i.hash, i.amount, i.direction]), [["first", 100000000, "received"]]);
    assert.equal(list("d").items[0].asset, null);
    assert.deepEqual(list("stranger").items, []);
    store.db.prepare("UPDATE checkout_invoices SET verified=?,state='paid' WHERE hash='fee'").run("2026-12-13T12:50:00Z");
    assert.deepEqual(list("a").items.map(i => [i.hash, i.amount]), [["fee", 1000000000], ["first", 100000000]]);
    assert.deepEqual(list("b").items.map(i => i.hash), ["first"]);
    assert.deepEqual(list("a", 1).items.map(i => i.hash), ["first"]);
    for (let index = 0; index < 6; index++) {
      const id = "wallet:additional-" + index;
      store.db.prepare("INSERT INTO deals VALUES(?,?)").run(id, JSON.stringify({ fit: { ...fit, id }, members }));
      insert.run(id, "payout-0", "more-" + index, "2026-12-14T00:00:00Z", "proven");
    }
    const latest = list("a");
    assert.equal(latest.hasMore, true);
    assert.deepEqual(latest.items.map(i => i.hash), ["more-0", "more-1", "more-2", "more-3", "more-4", "more-5"]);
    const older = list("a", latest.pageSize);
    assert.equal(older.hasMore, false);
    assert.deepEqual(older.items.map(i => i.hash), ["fee", "first"]);
    store.db.exec(`
      CREATE TABLE currency_held_orders(id TEXT PRIMARY KEY, customer TEXT, provider TEXT);
      CREATE TABLE currency_order_receipts(id TEXT, role TEXT, kind TEXT, hash TEXT, status TEXT, verifiedAt TEXT, asset TEXT, amount TEXT);
      INSERT INTO currency_held_orders VALUES('order','a','b');
    `);
    const receipt = store.db.prepare("INSERT INTO currency_order_receipts VALUES('order',?,?,?,?,?,?,?)");
    const add = (role: string, kind: string, hash: string, state: string) =>
      receipt.run(role, kind, hash, state, "2026-12-15T12:30:00Z", JSON.stringify(nativeCkb), "200000000");
    add("customer", "deposit", "customer-paid", "paid");
    add("customer", "payout", "customer-ready", "ready");
    add("provider", "deposit", "provider-held", "held");
    add("provider", "refund", "provider-refund", "paid");
    assert.deepEqual(list("a").items.slice(0, 1).map(i => [i.hash, i.source, i.direction, i.amount]), [["customer-paid", "currency-order", "sent", "200000000"]]);
    assert.deepEqual(list("b").items.filter(i => i.source === "currency-order").map(i => [i.hash, i.direction]), [["provider-refund", "received"]]);
    assert.deepEqual(list("stranger").items, []);
    assert.throws(() => list("a", -1), /page/);
  } finally { store.db.close(); }
});
