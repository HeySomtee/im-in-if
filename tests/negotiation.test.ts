import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store, Conflict, Denied } from "../src/server/store.ts";
import { Negotiation } from "../src/server/negotiation.ts";
import { verifyFit } from "../src/matching/search.ts";
import { InputError } from "../src/matching/model.ts";
const request = () => ({ requestId: randomUUID() });
function fixture(path = ":memory:") {
  const store = new Store(path),
    service = new Negotiation(store),
    room = store.createRoom("Studio exchange").id;
  const a = store.publish("potter", {
    room,
    name: "Clay",
    give: [{ resource: "clay kg", quantity: 10 }],
    need: [{ resource: "kiln hour", quantity: 3 }],
  });
  const b = store.publish("studio", {
    room,
    name: "Kiln",
    give: [{ resource: "kiln hour", quantity: 2 }],
    need: [{ resource: "clay kg", quantity: 8 }],
  });
  return { store, service, room, a, b };
}
test("Openings are explicitly shared, paginated, searchable and owned; share retries persist once", (t) => {
  const { store, service, room, a, b } = fixture();
  t.after(() => store.db.close());
  assert.equal(service.list("potter").total, 0);
  assert.throws(
    () =>
      service.share("stranger", {
        room,
        title: "Private draft",
        members: [a.id, b.id],
        ...request(),
      }),
    Denied,
  );
  const input = {
    room,
    title: "One kiln hour away",
    members: [a.id, b.id],
    ...request(),
  };
  const { id } = service.share("potter", input);
  assert.equal(service.share("potter", input).id, id);
  assert.throws(
    () => service.share("potter", { ...input, title: "Different" }),
    Conflict,
  );
  assert.deepEqual(service.get("studio", id).opening.gaps, [
    { resource: "kiln hour", quantity: 1 },
  ]);
  assert.equal(service.list("studio", { mine: true }).total, 1);
  assert.equal(service.list("stranger", { mine: true }).total, 0);
  for (let n = 0; n < 65; n++)
    service.share("potter", {
      room,
      title: "Exchange " + n,
      members: [a.id],
      ...request(),
    });
  assert.equal(service.list("studio").items.length, 20);
  assert.equal(service.list("studio", { offset: 20 }).items.length, 20);
  assert.equal(service.list("studio", { q: "Exchange 64" }).total, 1);
  assert.throws(() => service.list("studio", { offset: -1 }), InputError);
});
test("counteroffer acceptance creates immutable replacement and requires new approvals", (t) => {
  const { store, service, room, a, b } = fixture();
  t.after(() => store.db.close());
  const { id } = service.share("potter", {
    room,
    title: "Kiln capacity",
    members: [a.id, b.id],
    ...request(),
  });
  const terms = {
    give: [{ resource: "kiln hour", quantity: 3 }],
    need: b.need,
  };
  const counter = service.counter("potter", {
    id,
    version: 1,
    target: b.id,
    ...terms,
    ...request(),
  });
  assert.equal(
    service.get("studio", id).counters[0].preview.fit?.orders.length,
    2,
  );
  assert.deepEqual(
    store.snapshot("studio", room).orders.find((o) => o.id === b.id)!.give,
    b.give,
  );
  assert.throws(
    () =>
      service.respond("potter", {
        counter: counter.id,
        version: 1,
        accept: true,
        ...request(),
      }),
    Denied,
  );
  const accept = {
    counter: counter.id,
    version: 1,
    accept: true,
    ...request(),
  };
  const result = service.respond("studio", accept);
  assert.deepEqual(service.respond("studio", accept), result);
  const current = service.get("studio", id).opening;
  assert.equal(current.version, 2);
  assert.ok(current.fit);
  assert.notEqual(result.replacement, b.id);
  assert.equal(
    store.snapshot(
      "studio",
      room,
      current.members.map((o) => o.id),
    ).proposal!.voters.length,
    0,
  );
  assert.equal(
    store.db.prepare("SELECT state FROM offers WHERE id=?").get(b.id)!.state,
    "withdrawn",
  );
  assert.equal(
    service.get("studio", id).counters[0].original.give[0].quantity,
    2,
  );
  store.approve("potter", current.fit!.id);
  store.approve("studio", current.fit!.id);
  assert.equal(store.snapshot("studio", room).agreements.length, 1);
  const completed = service.get("potter", id).opening;
  assert.equal(completed.stale, true);
  assert.equal(completed.agreementId, current.fit!.id);
  assert.equal(completed.fit?.id, completed.agreementId);
  for (const member of completed.members) {
    assert.throws(() => service.connect(member.actor, {
      id, version: completed.version, order: member.id, remove: true, ...request(),
    }), Conflict);
  }
  assert.throws(() => service.close("potter", {id, version: completed.version, ...request()}), Conflict);
  assert.deepEqual(service.get("studio", id).opening.members, completed.members);
  assert.equal(store.agreementForMembers(completed.members.map(order => order.id))?.fit.id, completed.agreementId);
});
test("changed terms cannot inherit approval, and committed terms cannot be revised", (t) => {
  const { store, service, room, a } = fixture();
  t.after(() => store.db.close());
  const c = store.publish("artist", {
    room,
    name: "Kiln",
    give: a.need,
    need: a.give,
  });
  const fit = verifyFit([a, c])!;
  store.approve("potter", fit.id);
  const { id } = service.share("potter", {
    room,
    title: "A live exchange",
    members: [a.id, c.id],
    ...request(),
  });
  const counter = service.counter("artist", {
    id,
    version: 1,
    target: a.id,
    give: [{ resource: "clay kg", quantity: 11 }],
    need: a.need,
    ...request(),
  });
  service.respond("potter", {
    counter: counter.id,
    version: 1,
    accept: true,
    ...request(),
  });
  const current = service.get("potter", id).opening;
  assert.notEqual(current.fit!.id, fit.id);
  assert.deepEqual(
    store.snapshot(
      "potter",
      room,
      current.members.map((o) => o.id),
    ).proposal!.voters,
    [],
  );
  assert.throws(() => store.approve("artist", fit.id), Conflict);
  const next = service.counter("artist", {
    id,
    version: 2,
    target: current.members.find((o) => o.actor === "potter")!.id,
    give: [{ resource: "clay kg", quantity: 12 }],
    need: a.need,
    ...request(),
  });
  store.approve("potter", current.fit!.id);
  store.approve("artist", current.fit!.id);
  assert.throws(
    () =>
      service.respond("potter", {
        counter: next.id,
        version: 2,
        accept: true,
        ...request(),
      }),
    Conflict,
  );
});
test("linking checks ownership, duplicate participants, stale revisions and lost replies", (t) => {
  const { store, service, room, a, b } = fixture();
  t.after(() => store.db.close());
  const { id } = service.share("potter", {
    room,
    title: "Join us",
    members: [a.id],
    ...request(),
  });
  assert.throws(
    () =>
      service.connect("potter", { id, version: 1, order: b.id, ...request() }),
    Denied,
  );
  const connect = { id, version: 1, order: b.id, ...request() };
  service.connect("studio", connect);
  service.connect("studio", connect);
  assert.equal(service.get("potter", id).opening.version, 2);
  for (const actor of ["potter", "visitor"]) {
    assert.throws(() => service.connect(actor, {
      id, version: 2, order: b.id, remove: true, ...request(),
    }), Denied);
  }
  assert.deepEqual(service.get("studio", id).opening.members.map(order => order.id), [a.id, b.id]);
  assert.equal(service.get("studio", id).opening.version, 2);
  assert.throws(
    () => service.close("potter", { id, version: 1, ...request() }),
    Conflict,
  );
  assert.throws(
    () => service.close("studio", { id, version: 2, ...request() }),
    Denied,
  );
  const second = store.publish("potter", {
    room,
    name: "Another",
    give: a.give,
    need: a.need,
  });
  assert.throws(
    () =>
      service.connect("potter", {
        id,
        version: 2,
        order: second.id,
        ...request(),
      }),
    Conflict,
  );
  const counter = service.counter("potter", {
    id,
    version: 2,
    target: b.id,
    give: [{ resource: "kiln hour", quantity: 3 }],
    need: b.need,
    ...request(),
  });
  service.connect("studio", {
    id,
    version: 2,
    order: b.id,
    remove: true,
    ...request(),
  });
  assert.throws(
    () =>
      service.respond("studio", {
        counter: counter.id,
        version: 3,
        accept: true,
        ...request(),
      }),
    Conflict,
  );
  assert.equal(service.get("studio", id).counters[0].canRespond, false);
});
test("the final contributor can leave a shared proposal after its creator has left", (t) => {
  const {store, service, room, a, b} = fixture();
  t.after(() => store.db.close());
  const {id} = service.share("potter", {room, title: "Trade invitation", members: [a.id,b.id], ...request()});
  service.connect("potter", {id, version:1, order:a.id, remove:true, ...request()});
  const leave = {id, version:2, order:b.id, remove:true, ...request()};
  service.connect("studio", leave);
  service.connect("studio", leave);
  const opening = service.get("potter", id).opening;
  assert.deepEqual(opening.members, []);
  assert.equal(opening.state, "closed");
  assert.equal(opening.version, 3);
  assert.deepEqual(new Set(store.snapshot("studio",room).page.ids), new Set([a.id,b.id]));
});

test("restart retains counteroffers and expiry prevents acceptance; samples remain isolated", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "if-negotiation-")),
    file = join(dir, "test.db");
  const f = fixture(file);
  let store = f.store;
  t.after(() => {
    store.db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  t.mock.timers.enable({
    apis: ["Date"],
    now: new Date("2026-12-10T10:00:00Z"),
  });
  const { id } = f.service.share("potter", {
    room: f.room,
    title: "Before noon",
    members: [f.a.id, f.b.id],
    ...request(),
  });
  const input = {
    id,
    version: 1,
    target: f.b.id,
    give: [{ resource: "kiln hour", quantity: 3 }],
    need: f.b.need,
    until: "2026-12-10T10:01:00Z",
    ...request(),
  };
  const counter = f.service.counter("potter", input);
  store.db.close();
  store = new Store(file);
  const service = new Negotiation(store);
  assert.equal(service.counter("potter", input).id, counter.id);
  t.mock.timers.tick(120000);
  assert.throws(
    () =>
      service.respond("studio", {
        counter: counter.id,
        version: 1,
        accept: true,
        ...request(),
      }),
    Conflict,
  );
  const expired = service.get("studio", id).counters[0];
  assert.equal(expired.expired, true);
  assert.equal(expired.canRespond, false);
  assert.equal(expired.canDecline, true);
  service.respond("studio", {
    counter: counter.id,
    version: 1,
    accept: false,
    ...request(),
  });
  assert.equal(service.get("studio", id).counters[0].state, "declined");
  store.ensureDefaultRooms();
  const example = store
    .snapshot("potter", "exchange")
    .orders.find((o) => o.actor.startsWith("sample-"))!;
  assert.throws(
    () =>
      service.share("potter", {
        room: "exchange",
        title: "Example",
        members: [example.id, f.a.id],
        ...request(),
      }),
    Denied,
  );
});

test("a cross-room Opening keeps a reviewable Fit after disconnecting its original-room anchor", (t) => {
  const { store, service, room, a } = fixture();
  t.after(() => store.db.close());
  const other = store.createRoom("Other studio").id;
  const b = store.publish("buyer", {
    room: other,
    name: "Ink",
    give: [{ resource: "ink", quantity: 1 }],
    need: [{ resource: "paper", quantity: 1 }],
  });
  const c = store.publish("seller", {
    room: other,
    name: "Paper",
    give: b.need,
    need: b.give,
  });
  const { id } = service.share("potter", {
    room,
    title: "Across rooms",
    members: [a.id],
    ...request(),
  });
  service.connect("buyer", { id, version: 1, order: b.id, ...request() });
  service.connect("seller", { id, version: 2, order: c.id, ...request() });
  service.connect("potter", {
    id,
    version: 3,
    order: a.id,
    remove: true,
    ...request(),
  });
  const opening = service.get("buyer", id).opening;
  assert.ok(opening.fit);
  assert.equal(opening.reviewRoom, other);
  assert.equal(
    store.snapshot(
      "buyer",
      opening.reviewRoom,
      opening.members.map((o) => o.id),
    ).proposal?.id,
    opening.fit.id,
  );
});
