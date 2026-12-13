import test from "node:test";
import assert from "node:assert/strict";
import { Fiber } from "@nervosnetwork/fiber-js";
import { coalesceWalletRequests } from "../src/app/wallet-requests.ts";

test("concurrent clicks share the same submission; a later explicit retry is possible after rejection", async () => {
  let requests = 0;
  let fail = true;
  const submit = coalesceWalletRequests(
    (id) => id,
    async (id: string) => {
      requests++;
      if (id === "invoice-a" && fail) throw new Error("route unavailable");
      return id;
    },
  );
  const first = submit("invoice-a");
  const duplicate = submit("invoice-a");
  const other = submit("invoice-b");
  assert.equal(first, duplicate);
  await assert.rejects(first, /route unavailable/);
  assert.equal(await other, "invoice-b");
  fail = false;
  assert.equal(await submit("invoice-a"), "invoice-a");
  assert.equal(requests, 3);
});

test("the shipped Fiber worker wrapper serializes overlapping balance, mutation and invoice replies through shutdown", async (t) => {
  // The real, bundled SDK correlates a reply without request IDs. Let two callers overlap
  // and deliberately return one error, then check the other callers receive their own responses.
  let db: LocalWorker;
  const sent: string[] = [];
  let concurrent = 0;
  let maximum = 0;
  class LocalWorker extends EventTarget {
    postMessage(command: { name?: string; config?: string; args?: unknown[] }) {
      if (!command.name) {
        if (command.config === undefined) db = this;
        setImmediate(() => this.reply({ type: "ready" }));
        return;
      }
      const method = command.name;
      sent.push(method);
      maximum = Math.max(maximum, ++concurrent);
      setTimeout(() => {
        concurrent--;
        if (method === "stop") db.reply({ type: "stopped", ok: true });
        this.reply(
          method === "new_invoice"
            ? { ok: false, error: "bad invoice" }
            : { ok: true, data: { method, argument: command.args?.[0] } },
        );
      }, 2);
    }
    reply(data: unknown) {
      this.dispatchEvent(new MessageEvent("message", { data }));
    }
    terminate() {}
  }
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "Worker");
  Object.defineProperty(globalThis, "Worker", {
    value: LocalWorker,
    configurable: true,
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, "Worker", descriptor);
    else Reflect.deleteProperty(globalThis, "Worker");
  });
  const wallet = new Fiber(64, 64);
  await wallet.start("testnet", new Uint8Array(32));
  const regular = wallet.listChannels({});
  const opened = wallet.openChannel({
    pubkey: "pubkey",
    funding_amount: "0x64",
    public: true,
  });
  const denied = assert.rejects(
    wallet.newInvoice({
      amount: "0x1",
      currency: "Fibt",
      payment_preimage: "0x12",
    }),
    /bad invoice/,
  );
  const peers = wallet.listPeers();
  const invoice = wallet.getInvoice({ payment_hash: "0x12" });
  const payment = wallet.getPayment({ payment_hash: "0x34" });
  const send = wallet.sendPayment({ invoice: "example", dry_run: true });
  const close = wallet.stop();
  await assert.rejects(wallet.nodeInfo(), /stopping|stopped/);
  const [r, o, , p, i, g, s] = await Promise.all([
    regular,
    opened,
    denied,
    peers,
    invoice,
    payment,
    send,
    close,
  ]);
  assert.deepEqual(r, { method: "list_channels", argument: {} });
  assert.deepEqual(o, {
    method: "open_channel",
    argument: { pubkey: "pubkey", funding_amount: "0x64", public: true },
  });
  assert.deepEqual(p, { method: "list_peers", argument: undefined });
  assert.deepEqual(i, {
    method: "get_invoice",
    argument: { payment_hash: "0x12" },
  });
  assert.deepEqual(g, {
    method: "get_payment",
    argument: { payment_hash: "0x34" },
  });
  assert.deepEqual(s, {
    method: "send_payment",
    argument: { invoice: "example", dry_run: true },
  });
  assert.deepEqual(sent, [
    "list_channels",
    "open_channel",
    "new_invoice",
    "list_peers",
    "get_invoice",
    "get_payment",
    "send_payment",
    "stop",
  ]);
  assert.equal(maximum, 1);
});
