import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Store } from "../src/server/store.ts";
import { InputError } from "../src/matching/model.ts";

test("room spelling matches require an unambiguous nearby item and preserve model numbers", t => {
  const store=new Store(":memory:");t.after(()=>store.db.close());
  const room=store.createRoom("Kora show").id,other=store.createRoom("Elsewhere").id;
  const publish=(name:string)=>store.publish("maker",{room,name,give:[{resource:name,quantity:1}],need:[{resource:"pencil",quantity:1}]});
  publish("kora ticket");publish("thinkpad x1");publish("notebook");
  assert.equal(store.suggestRoomSpelling(room,"KORAN ticket"),"kora ticket");
  assert.equal(store.suggestRoomSpelling(room,"notebok"),"notebook");
  assert.equal(store.suggestRoomSpelling(room,"thinkpad x2"),null);
  assert.equal(store.suggestRoomSpelling(other,"Koran ticket"),null);
  assert.equal(store.suggestRoomSpelling(room,"Kora ticket"),null);
  assert.equal(store.suggestRoomSpelling(room,"CKB"),null);
  assert.ok(store.itemNames("Koran ticket",room).items.some(item=>item.name==="kora ticket"));
  publish("koram ticket");
  assert.equal(store.suggestRoomSpelling(room,"Koran ticket"),null);
  publish("koran ticket");
  assert.equal(store.suggestRoomSpelling(room,"Koran ticket"),null);
});

test("aliases suggest choices without changing the words submitted by either participant", (t) => {
  const store = new Store(":memory:", true);
  t.after(() => store.db.close());
  const room = store.createRoom("Stationery").id;
  const names = (q: string) => store.itemNames(q, room).items.map(item => item.name);
  assert.deepEqual(names("  ＮＴＢＫ "), []);
  assert.deepEqual(names("notebook"), []);
  assert.deepEqual(names("thinkpad"), []);
  assert.deepEqual(names("%"), []);
  assert.throws(() => names("x".repeat(129)), InputError);

  function publish(actor: string, give: string, need: string) {
    return store.publish(actor, {
      room, name: actor, give: [{ resource: give, quantity: 1 }], need: [{ resource: need, quantity: 1 }],
    });
  }
  const first = publish("first", "ntbk", "pen");
  assert.deepEqual(names("ntbk"), ["ntbk"]);
  publish("second", "pen", "notebook");
  assert.deepEqual(names("  ＮＴＢＫ "), ["ntbk", "notebook"]);
  for (const q of ["cuaderno", "buku   tulis", "cahier", "notebooks"]) {
    assert.deepEqual(store.itemNames(q).items, []);
    assert.deepEqual(store.itemNames(q,room).items, [{ name: "notebook", detail: "Paper stationery" }]);
  }
  assert.equal(store.snapshot("first", room).fits.length, 0);
  const third = publish("third", "pen", "ntbk");
  assert.deepEqual(store.snapshot("first", room).fits[0].orders.sort(), [first.id, third.id].sort());
  publish("fourth", "laptop", "stylus");
  assert.deepEqual(names("ntbk"), ["ntbk", "notebook", "laptop"]);
  assert.deepEqual(names("notebook"), ["notebook", "laptop"]);
});

test("empty, typed and translated searches never cross rooms or expose currency names as goods", t => {
  const store = new Store(":memory:");
  t.after(() => store.db.close());
  const orchid = store.createRoom("Orchid exchange").id;
  const school = store.createRoom("School supplies").id;
  store.publish("grower", {room: orchid, name: "Plant", give: [{resource: "phalaenopsis", quantity: 1}], need: [{resource: "CKB", quantity: 1}]});
  store.publish("writer", {room: school, name: "Paper", give: [{resource: "notebook", quantity: 1}], need: [{resource: "pen", quantity: 1}]});
  assert.deepEqual(store.itemNames("",orchid).items, [{name:"phalaenopsis"}]);
  for (const q of ["notebook", "ntbk", "cuaderno", "not", "pen", "CKB", "cWBTC"]) {
    assert.deepEqual(store.itemNames(q,orchid).items, []);
    assert.deepEqual(store.itemNames(q,orchid,true).items, []);
  }
  assert.deepEqual(store.itemNames("cuaderno",school,true).items.map(i=>i.name), ["notebook"]);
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
  assert.deepEqual(store.itemNames("chalk", room).items, []);
  assert.deepEqual(store.itemNames("ckb", room).items, []);
  const other = store.createRoom("Other workshop").id;
  store.publish("owner", { room: other, name: "Laptop", give: [{ resource: "Lenovo ThinkPad X1 Yoga", quantity: 1 }], need: [{ resource: "pencil", quantity: 1 }] });
  // A deployed v1 database has a flat catalogue alongside its original offers.
  store.db.exec(`CREATE TABLE item_names(name TEXT PRIMARY KEY) WITHOUT ROWID;
    INSERT INTO item_names SELECT DISTINCT name FROM room_item_names;
    DROP TABLE room_item_names; DELETE FROM meta WHERE key='room-item-names-v1';
    INSERT OR IGNORE INTO meta VALUES('item-names-v1');`);
  store.db.close();
  store = new Store(path);
  store.configureAssets([], []);
  const matches = store.itemNames("tool", room).items;
  assert.equal(matches.length, 6);
  assert.equal(matches[0].name, "maker tool 0");
  assert.deepEqual(store.itemNames("maker tool 8", room).items, [{ name: "maker tool 8" }]);
  assert.deepEqual(store.itemNames("chalk", room).items, []);
  for (const q of ["", "thinkpad", "lenovo"]) {
    assert.ok(store.itemNames(q, other).items.some(i => i.name === "lenovo thinkpad x1 yoga"));
    assert.ok(!store.itemNames(q, room).items.some(i => i.name === "lenovo thinkpad x1 yoga"));
    assert.ok(!store.itemNames(q).items.some(i => i.name === "lenovo thinkpad x1 yoga"));
  }
  assert.deepEqual(store.itemNames("tool", other).items, []);
});

test("browsing room names reaches every published item without typing or including currencies", (t) => {
  const store = new Store(":memory:");
  t.after(() => store.db.close());
  const room = store.createRoom("Model library").id;
  const other = store.createRoom("Other library").id;
  const models = Array.from({ length: 21 }, (_, i) => "thinkpad model " + i);
  for (const name of models) {
    store.publish("maker", { room, name, give: [{ resource: name, quantity: 1 }], need: [{ resource: "CKB", quantity: 1 }] });
  }
  const first = store.roomItems(room);
  assert.equal(first.items.length, 16);
  assert.ok(first.nextOffset !== null);
  const rest = store.roomItems(room, first.nextOffset);
  assert.equal(rest.nextOffset, null);
  assert.deepEqual([...first.items, ...rest.items].map(item => item.name).sort(), [...models].sort());
  assert.deepEqual(store.roomItems(other), { items: [], nextOffset: null });
  assert.throws(() => store.roomItems(room, -1), InputError);
});
