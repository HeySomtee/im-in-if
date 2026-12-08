import { test } from "node:test";
import assert from "node:assert/strict";
import { findFits } from "../src/matching/search.ts";
import { parseTerms, type Order } from "../src/matching/model.ts";
function order(id: string, give: string, need: string, quantity = 1): Order {
  return {
    id,
    name: id,
    room: id,
    actor: id,
    ...parseTerms({
      give: [{ resource: give, quantity }],
      need: [{ resource: need, quantity }],
    }),
  };
}
test("unseen three-sided exchange, cross-room discovery and both alternative printers", () => {
  const offers = [
    order("artist", "studio hour", "translation"),
    order("writer", "translation", "prints"),
    order("p1", "prints", "studio hour"),
    order("p2", "prints", "studio hour"),
  ];
  const expected = ["artist~p1~writer", "artist~p2~writer"];
  assert.deepEqual(
    findFits(offers, { room: "artist" }).fits.map((f) => f.id),
    expected,
  );
  assert.deepEqual(
    findFits(offers.reverse(), { room: "artist" }).fits.map((f) => f.id),
    expected,
  );
});
test("partial contributions persist as open IFs until the last three units arrive", () => {
  const offers = [
    order("hall", "seat", "attendance", 40),
    order("group", "attendance", "seat", 32),
    order("five", "attendance", "seat", 5),
  ];
  assert.equal(findFits(offers).fits.length, 0);
  const { fits } = findFits([
    ...offers,
    order("three", "attendance", "seat", 3),
  ]);
  assert.equal(fits.length, 1);
  assert.equal(
    fits[0].transfers
      .filter((t) => t.to === "hall")
      .reduce((sum, t) => sum + t.quantity, 0),
    40,
  );
});
test("an actor cannot fill both sides and nonoverlapping windows cannot Fit", () => {
  const a = order("a", "bike", "tutor"),
    b = order("b", "tutor", "bike");
  assert.equal(findFits([a, { ...b, actor: a.actor }]).fits.length, 0);
  assert.equal(
    findFits(
      [
        { ...a, until: "2040-01-01T00:00:00.000Z" },
        { ...b, from: "2040-01-01T00:00:00.000Z" },
      ],
      { now: "2039-01-01" },
    ).fits.length,
    0,
  );
  assert.equal(findFits([a, b], { budget: 1 }).truncated, true);
});
test("normalizes equal resource labels and rejects fractional quantities", () => {
  const a = order("a", " Clay   BLOCK ", "kiln slot");
  assert.equal(a.give[0].resource, "clay block");
  assert.throws(() => order("a", "clay", "time", 0.5));
});
