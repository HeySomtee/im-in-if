import { test } from "node:test";
import assert from "node:assert/strict";
import { observation } from "../src/payments/observe.ts";
test("both nodes must report completion for the same hash", () => {
  const hash = "0x" + "a".repeat(64);
  const sender = { payment_hash: hash, status: "Success" },
    receiver = {
      invoice: {
        data: { payment_hash: hash },
        currency: "Fibt",
        amount: "0x64",
      },
      status: "Received",
    };
  assert.equal(observation(hash, sender, receiver).bothReportCompletion, false);
  assert.equal(
    observation(hash, sender, { ...receiver, status: "Paid" })
      .bothReportCompletion,
    true,
  );
  assert.throws(() => observation("0x" + "b".repeat(64), sender, receiver));
});
