import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Store } from "../src/server/store.ts";
import { InputError } from "../src/matching/model.ts";

test("aliases suggest choices without changing the words submitted by either participant", (t) => {
  const store = new Store(":memory:", true);
  t.after(() => store.db.close());
  const names = (q: string) => store.itemNames(q).items.map(item => item.name);
  assert.deepEqual(names("  ＮＴＢＫ "), ["notebook", "laptop"]);
  assert.deepEqual(names("notebook"), ["notebook", "laptop"]);
  for (const q of ["cuaderno", "buku   tulis", "cahier", "notebooks"])
    assert.deepEqual(store.itemNames(q).items, [{ name: "notebook", detail: "Paper stationery" }]);
  assert.deepEqual(names("thinkpad"), []);
  assert.deepEqual(names("%"), []);
  assert.throws(() => names("x".repeat(129)), InputError);

  const room = store.createRoom("Stationery").id;
  function publish(actor: string, give: string, need: string) {
    return store.publish(actor, {
      room, name: actor, give: [{ resource: give, quantity: 1 }], need: [{ resource: need, quantity: 1 }],
    });
  }
  const first = publish("first", "ntbk", "pen");
  assert.deepEqual(names("ntbk"), ["ntbk", "notebook", "laptop"]);
  publish("second", "pen", "notebook");
  assert.equal(store.snapshot("first", room).fits.length, 0);
  const third = publish("third", "pen", "ntbk");
  assert.deepEqual(store.snapshot("first", room).fits[0].orders.sort(), [first.id, third.id].sort());
});

test("previously published names survive withdrawal, catalogue migration and separate accounts", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "if-item-names-"));
  const path = join(directory, "board.db");
  let store = new Store(path);
  t.after(() => { store.db.close(); rmSync(directory, { recursive: true, force: true }); });
  const room = store.createRoom("Workshop").id;
  for (let i = 0; i < 9; i++) {
    const offer = store.publish("maker", {
      room, name: "Bench tools", give: [{ resource: "maker tool " + i, quantity: 1 }],
      need: [{ resource: "CKB", quantity: 1 }],
    });
    store.withdraw("maker", offer.id);
  }
  store.publish("maker", { room, name: "Goods", give: [{ resource: "CHALK", quantity: 2 }], need: [{ resource: "paper", quantity: 1 }] });
  store.configureAssets(["fiber:chalk"], ["CHALK"]);
  assert.deepEqual(store.itemNames("chalk").items, []);
  assert.deepEqual(store.itemNames("ckb").items, []);
  // Simulate the schema on a pre-picker instance with existing board records.
  store.db.exec("DROP TABLE item_names; DELETE FROM meta WHERE key='item-names-v1'");
  store.db.close();
  store = new Store(path);
  store.configureAssets([], []);
  const matches = store.itemNames("tool").items;
  assert.equal(matches.length, 6);
  assert.equal(matches[0].name, "maker tool 0");
  assert.deepEqual(store.itemNames("maker tool 8").items, [{ name: "maker tool 8" }]);
  assert.deepEqual(store.itemNames("chalk").items, []);
});
