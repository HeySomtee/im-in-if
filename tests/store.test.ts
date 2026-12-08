import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Store, Denied, Conflict } from "../src/server/store.ts";
test("real SQLite retains new offers after restart, commits once, and invalidates overlapping Fits", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ifs-")),
    file = join(dir, "test.db");
  let db = new Store(file, false);
  t.after(() => {
    db.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const room = db.createRoom("Ceramics").id;
  function post(actor: string, give: string, need: string) {
    return db.publish(actor, {
      room,
      name: actor,
      give: [{ resource: give, quantity: 1 }],
      need: [{ resource: need, quantity: 1 }],
    });
  }
  const a = post("potter", "clay", "kiln"),
    b = post("studio", "kiln", "clay");
  post("other studio", "kiln", "clay");
  db.db.close();
  db = new Store(file, false);
  const { fits } = db.snapshot("potter", room);
  assert.equal(fits.length, 2);
  const first = fits.find((f) => f.orders.includes(b.id))!,
    alternative = fits.find((f) => f.id !== first.id)!;
  assert.throws(() => db.approve("stranger", first.id), Denied);
  assert.throws(() => db.withdraw("stranger", a.id), Denied);
  db.approve("potter", first.id);
  db.approve("potter", first.id);
  db.approve("potter", alternative.id);
  assert.equal(db.snapshot("potter").agreements.length, 0);
  db.approve("studio", first.id);
  db.approve("studio", first.id);
  const end = db.snapshot("potter");
  assert.equal(end.agreements.length, 1);
  assert.equal(end.orders.length, 1);
  assert.throws(() => db.approve("other studio", alternative.id), Conflict);
});
test("withdrawal invalidates any pending approvals", (t) => {
  const db = new Store(":memory:", false);
  t.after(() => db.db.close());
  const room = db.createRoom("Clothing").id;
  const post = (actor: string, give: string, need: string) =>
    db.publish(actor, {
      room,
      name: actor,
      give: [{ resource: give, quantity: 1 }],
      need: [{ resource: need, quantity: 1 }],
    });
  const a = post("one", "silk", "linen");
  post("two", "linen", "silk");
  const fit = db.snapshot("one").fits[0];
  db.approve("two", fit.id);
  db.withdraw("one", a.id);
  db.withdraw("one", a.id);
  assert.throws(() => db.approve("one", fit.id), Conflict);
  assert.equal(db.snapshot("two").agreements.length, 0);
});

test("a retried publish with the same request ID creates only one IF", (t) => {
  const db = new Store(":memory:", false);
  t.after(() => db.db.close());
  const room = db.createRoom("Textile").id;
  const fields = {
    room,
    name: "Linen exchange",
    give: [{ resource: "linen", quantity: 3 }],
    need: [{ resource: "wool", quantity: 2 }],
    requestId: "first",
  };
  const first = db.publish("owner", fields);
  assert.equal(db.publish("owner", fields).id, first.id);
  assert.throws(
    () => db.publish("owner", { ...fields, name: "Reused request" }),
    Conflict,
  );
  assert.equal(db.snapshot("owner", room).orders.length, 1);
});

test('an identical publish retry remains idempotent after its offer expires', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-08T10:00:00Z') });
  const db = new Store(':memory:', false);
  t.after(() => db.db.close());
  const room = db.createRoom('Time-bound studio').id;
  const fields = { room, requestId: 'timed-request', name: 'Morning kiln', give: [{ resource: 'kiln hour', quantity: 1 }], need: [{ resource: 'clay kg', quantity: 2 }], until: '2026-12-08T10:01:00Z' };
  const first = db.publish('owner', fields);
  t.mock.timers.tick(120000);
  assert.equal(db.publish('owner', fields).id, first.id);
  assert.throws(() => db.publish('owner', { ...fields, name: 'Changed terms' }), Conflict);
  assert.throws(() => db.publish('owner', { ...fields, requestId: 'new-request' }), Conflict);
  assert.equal(db.snapshot('owner', room).orders.length, 0);
});

test('explicit live proposals return exact votes and reject stale, duplicate and unanchored members', (t) => {
  const db = new Store(':memory:', false);
  t.after(() => db.db.close());
  const room = db.createRoom('Kilns').id;
  const other = db.createRoom('Clay').id;
  const unrelated = db.createRoom('Unrelated').id;
  const a = db.publish('potter', { room, name: 'Potter', give: [{ resource: 'clay', quantity: 5 }], need: [{ resource: 'kiln', quantity: 1 }] });
  const b = db.publish('studio', { room: other, name: 'Studio', give: [{ resource: 'kiln', quantity: 1 }], need: [{ resource: 'clay', quantity: 3 }] });
  const ids = [a.id, b.id];
  const proposal = db.snapshot('potter', room, ids).proposal!;
  assert.equal(proposal.orders.length, 2);
  assert.equal(proposal.transfers.find(l => l.resource === 'clay')!.quantity, 3);
  db.approve('potter', proposal.id);
  assert.deepEqual(db.snapshot('studio', other, ids).proposal!.voters, ['potter']);
  assert.equal(db.snapshot('potter', unrelated, ids).proposal, null);
  assert.equal(db.snapshot('potter', room, [a.id, b.id, a.id]).proposal, null);
  assert.equal(db.snapshot('potter', room, [a.id, 'missing']).proposal, null);
  db.withdraw('studio', b.id);
  assert.equal(db.snapshot('potter', room, ids).proposal, null);
});
