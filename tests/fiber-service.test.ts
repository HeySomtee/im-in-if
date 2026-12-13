import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Store, Conflict, Denied } from "../src/server/store.ts";
import { FiberService } from "../src/payments/service.ts";
import { verifyInvoice } from "../src/payments/rpc.ts";
import type {
  FiberAdapter,
  Invoice,
  Payment,
  Wallet,
} from "../src/payments/rpc.ts";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const wallets: Wallet[] = [
  {
    id: "payer",
    label: "Payer",
    endpoint: "http://127.0.0.1:8227",
    pubkey: "02" + "11".repeat(32),
    pairingHash: hash("payer-code"),
  },
  {
    id: "recipient",
    label: "Jules",
    endpoint: "http://127.0.0.1:8237",
    pubkey: "03" + "22".repeat(32),
    pairingHash: hash("recipient-code"),
  },
  {
    id: "treasury",
    label: "Protocol",
    endpoint: "http://127.0.0.1:8247",
    pubkey: "02" + "33".repeat(32),
  },
];
const config = { wallets, protocolWallet: "treasury" };
/** Explicit test double: these checks prove service recovery, not a real network transfer. */
class FakeFiber implements FiberAdapter {
  invoices = new Map<string, Invoice>();
  payments = new Map<string, Payment>();
  creates = 0;
  sends = 0;
  offline = false;
  loseSendReply = false;
  loseInvoiceReply = false;
  fail = false;
  routingFee = "0x0";
  async check() {
    if (this.offline) throw Error("offline");
  }
  async invoice(_wallet: Wallet, hash: string) {
    await this.check();
    return this.invoices.get(hash) ?? null;
  }
  async create(wallet: Wallet, preimage: string, amount: number) {
    this.creates++;
    const h =
      "0x" +
      createHash("sha256")
        .update(Buffer.from(preimage.slice(2), "hex"))
        .digest("hex");
    const result: Invoice = {
      invoice_address: "test-invoice:" + h,
      status: "Open",
      invoice: {
        currency: "Fibt",
        amount: "0x" + amount.toString(16),
        data: {
          timestamp: "0x" + Date.now().toString(16),
          payment_hash: h,
          attrs: [
            { expiry_time: "0xe10" },
            { hash_algorithm: "sha256" },
            { payee_public_key: wallet.pubkey },
          ],
        },
      },
    };
    this.invoices.set(h, result);
    if (this.loseInvoiceReply) throw Error("invoice reply lost");
    return result;
  }
  async parse(_wallet: Wallet, invoice: string) {
    return { invoice: this.invoices.get(invoice.split(":")[1])!.invoice };
  }
  async payment(_wallet: Wallet, hash: string) {
    await this.check();
    return this.payments.get(hash) ?? null;
  }
  async send(_wallet: Wallet, invoice: string, maxFee: number) {
    assert.equal(maxFee, 0);
    this.sends++;
    const h = invoice.split(":")[1],
      result = {
        payment_hash: h,
        status: this.fail ? "Failed" : "Success",
        fee: this.routingFee,
      };
    this.payments.set(h, result);
    this.invoices.get(h)!.status = this.fail ? "Open" : "Paid";
    if (this.loseSendReply) {
      this.offline = true;
      throw Error("reply lost");
    }
    return result;
  }
}
function setup(file = ":memory:") {
  // Reconstruct the paired-node policy used by the saved December 10 agreements.
  const store = new Store(file, false, false),
    room = store.createRoom("CKB exchange").id;
  const a = store.publish("buyer", {
    room,
    name: "Buyer",
    give: [{ resource: "CKB", quantity: 1210 }],
    need: [{ resource: "laptop", quantity: 1 }],
  });
  const b = store.publish("jules", {
    room,
    name: "Jules",
    give: [{ resource: "laptop", quantity: 1 }],
    need: [{ resource: "CKB", quantity: 1200 }],
  });
  const fit = store.snapshot("buyer", room).fits[0];
  assert.ok(fit.orders.includes(a.id) && fit.orders.includes(b.id));
  store.approve("buyer", fit.id);
  store.approve("jules", fit.id);
  const adapter = new FakeFiber(),
    service = new FiberService(store, config, adapter);
  service.pair("buyer", "payer", "payer-code");
  service.pair("jules", "recipient", "recipient-code");
  return { store, service, adapter, id: fit.id };
}
test("real authorization boundaries, concurrent invoice/send retries and post-completion fee eligibility", async (t) => {
  const { store, service, adapter, id } = setup();
  t.after(() => store.db.close());
  assert.throws(
    () => service.pair("stranger", "payer", "payer-code"),
    Conflict,
  );
  assert.throws(() => service.pair("buyer", "treasury", ""), Denied);
  await assert.rejects(() => service.snapshot("stranger", id), Denied);
  const initial = (await service.snapshot("buyer", id)).agreement!,
    payout = initial.legs.find((l) => l.kind === "payout")!,
    fee = initial.legs.find((l) => l.kind === "protocol-fee")!;
  assert.equal(payout.amount, 121_000_000_000);
  assert.equal(fee.amount, 1_000_000_000);
  assert.equal(fee.ready, false);
  await assert.rejects(() => service.prepare("buyer", id, payout.id), Denied);
  await assert.rejects(() => service.prepare("jules", id, fee.id), Conflict);
  await Promise.all(
    [0, 1, 2].map(() => service.prepare("jules", id, payout.id)),
  );
  assert.equal(adapter.creates, 1);
  const ready = (await service.snapshot("buyer", id)).agreement!.legs[0];
  await assert.rejects(
    () => service.authorize("jules", id, ready.id, ready.amount, ready.hash!),
    Denied,
  );
  await assert.rejects(
    () => service.authorize("buyer", id, ready.id, 1, ready.hash!),
    Conflict,
  );
  await Promise.all(
    [0, 1, 2].map(() =>
      service.authorize("buyer", id, ready.id, ready.amount, ready.hash!),
    ),
  );
  assert.equal(adapter.sends, 1);
  let view = (await service.snapshot("jules", id)).agreement!;
  assert.equal(view.cashPaid, true);
  assert.equal(view.feeReady, false);
  assert.equal(JSON.stringify(view).includes("preimage"), false);
  service.confirmHandover("buyer", id);
  await assert.rejects(() => service.prepare("jules", id, fee.id), Conflict);
  service.confirmHandover("jules", id);
  service.confirmHandover("jules", id);
  await service.prepare("jules", id, fee.id);
  const feeReady = (await service.snapshot("jules", id)).agreement!.legs.find(
    (l) => l.kind === "protocol-fee",
  )!;
  await assert.rejects(
    () => service.authorize("buyer", id, fee.id, fee.amount, feeReady.hash!),
    Denied,
  );
  await service.authorize("jules", id, fee.id, fee.amount, feeReady.hash!);
  view = (await service.snapshot("jules", id)).agreement!;
  assert.equal(
    view.legs.every((l) => l.state === "paid"),
    true,
  );
  assert.equal(adapter.sends, 2);
  assert.equal(view.handovers, 2);
});
test("restart after a lost send response recovers the original payment without a duplicate", async (t) => {
  const directory = mkdtempSync(join(tmpdir(), "if-fiber-")),
    file = join(directory, "board.db");
  let { store, service, adapter, id } = setup(file);
  t.after(() => {
    store.db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const leg = (await service.snapshot("buyer", id)).agreement!.legs[0];
  await service.prepare("jules", id, leg.id);
  const ready = (await service.snapshot("buyer", id)).agreement!.legs[0];
  adapter.loseSendReply = true;
  await service.authorize("buyer", id, leg.id, leg.amount, ready.hash!);
  assert.equal(
    (await service.snapshot("buyer", id)).agreement!.legs[0].state,
    "unknown",
  );
  await assert.rejects(
    () => service.authorize("buyer", id, leg.id, leg.amount, ready.hash!),
    Conflict,
  );
  assert.equal(adapter.sends, 1);
  store.db.close();
  store = new Store(file, false);
  adapter.offline = false;
  adapter.loseSendReply = false;
  service = new FiberService(store, config, adapter);
  const recovered = (await service.snapshot("buyer", id)).agreement!.legs[0];
  assert.equal(recovered.state, "paid");
  assert.equal(recovered.hash, ready.hash);
  await service.authorize("buyer", id, leg.id, leg.amount, ready.hash!);
  assert.equal(adapter.sends, 1);
});
test("a confirmed route failure retries the same bound invoice and never prepares a second fee", async (t) => {
  const { store, service, adapter, id } = setup();
  t.after(() => store.db.close());
  const leg = (await service.snapshot("buyer", id)).agreement!.legs[0];
  await service.prepare("jules", id, leg.id);
  const ready = (await service.snapshot("buyer", id)).agreement!.legs[0];
  adapter.fail = true;
  await service.authorize("buyer", id, leg.id, leg.amount, ready.hash!);
  assert.equal(
    (await service.snapshot("buyer", id)).agreement!.legs[0].state,
    "failed",
  );
  adapter.fail = false;
  await service.authorize("buyer", id, leg.id, leg.amount, ready.hash!);
  assert.equal(
    (await service.snapshot("buyer", id)).agreement!.legs[0].state,
    "paid",
  );
  assert.equal(adapter.creates, 1);
  assert.equal(adapter.sends, 2);
});
test("invoice verification rejects wrong network, asset, recipient, amount, hash and expiry", async () => {
  const adapter = new FakeFiber(),
    invoice = await adapter.create(
      wallets[1],
      "0x" + "01".repeat(32),
      100000000,
    );
  const expected = {
    hash: invoice.invoice.data.payment_hash,
    amount: 100000000,
    recipient: wallets[1],
  };
  verifyInvoice(invoice.invoice, expected);
  const cases = [
    (i: Invoice["invoice"]) => {
      i.currency = "Fibb";
    },
    (i: Invoice["invoice"]) => {
      i.amount = "0x1";
    },
    (i: Invoice["invoice"]) => {
      i.data.payment_hash = "0x" + "00".repeat(32);
    },
    (i: Invoice["invoice"]) => {
      i.data.attrs.push({ udt_type_script: { args: "0x" } });
    },
    (i: Invoice["invoice"]) => {
      i.data.attrs[2] = { payee_public_key: wallets[0].pubkey };
    },
    (i: Invoice["invoice"]) => {
      i.data.timestamp = "0x0";
    },
  ];
  for (const mutate of cases) {
    const bad = structuredClone(invoice.invoice);
    mutate(bad);
    assert.throws(() => verifyInvoice(bad, expected));
  }
});

test("saved attempts reject changed node identities and config rejects aliased nodes", async (t) => {
  const { store, service, adapter, id } = setup();
  t.after(() => store.db.close());
  const leg = (await service.snapshot("buyer", id)).agreement!.legs[0];
  await service.prepare("jules", id, leg.id);
  const ready = (await service.snapshot("buyer", id)).agreement!.legs[0];
  const changed = structuredClone(config);
  changed.wallets[1].pubkey = "02" + "44".repeat(32);
  const rebound = new FiberService(store, changed, adapter);
  await assert.rejects(
    () => rebound.authorize("buyer", id, leg.id, leg.amount, ready.hash!),
    /identities changed/,
  );
  assert.equal(adapter.sends, 0);
  for (const field of ["pubkey", "endpoint"] as const) {
    const duplicate = structuredClone(config);
    duplicate.wallets[1][field] =
      field === "pubkey"
        ? "0x" + wallets[0].pubkey.toUpperCase()
        : "http://localhost:8227/";
    assert.throws(
      () => new FiberService(store, duplicate, adapter),
      /distinct/,
    );
  }
});
test("nonzero and malformed routing fees never become paid receipts", async (t) => {
  for (const routingFee of ["0x1", "garbage", "-1"]) {
    const { store, service, adapter, id } = setup();
    t.after(() => store.db.close());
    adapter.routingFee = routingFee;
    const leg = (await service.snapshot("buyer", id)).agreement!.legs[0];
    await service.prepare("jules", id, leg.id);
    const ready = (await service.snapshot("buyer", id)).agreement!.legs[0];
    await service.authorize("buyer", id, leg.id, leg.amount, ready.hash!);
    const result = (await service.snapshot("buyer", id)).agreement!;
    assert.equal(result.cashPaid, false);
    assert.equal(result.legs[0].state, "unknown");
    assert.equal(result.feeReady, false);
    assert.equal(adapter.sends, 1);
  }
});
test("paid history remains visible without configuration and old agreements never acquire fees", async (t) => {
  const { store, service, adapter, id } = setup();
  t.after(() => store.db.close());
  const leg = (await service.snapshot("buyer", id)).agreement!.legs[0];
  await service.prepare("jules", id, leg.id);
  const ready = (await service.snapshot("buyer", id)).agreement!.legs[0];
  await service.authorize("buyer", id, leg.id, leg.amount, ready.hash!);
  const unavailable = new FiberService(store, null, adapter),
    view = await unavailable.snapshot("buyer", id);
  assert.equal(view.configured, false);
  assert.equal(view.agreement!.legs[0].state, "paid");
  assert.equal(view.agreement!.legs[0].senderStatus, "Success");
  const old = JSON.parse(
    String(
      store.db.prepare("SELECT record FROM deals WHERE id=?").get(id)!.record,
    ),
  );
  delete old.fit.fee;
  old.fit.id = "legacy-" + id;
  store.db
    .prepare("INSERT INTO deals VALUES(?,?)")
    .run(old.fit.id, JSON.stringify(old));
  const legacy = (await service.snapshot("buyer", old.fit.id)).agreement!;
  assert.equal(
    legacy.legs.some((l) => l.kind === "protocol-fee"),
    false,
  );
});
test("lost invoice response recovers its saved hash after restart without creating another invoice", async (t) => {
  const { store, service, adapter, id } = setup();
  t.after(() => store.db.close());
  const leg = (await service.snapshot("buyer", id)).agreement!.legs[0];
  adapter.loseInvoiceReply = true;
  await assert.rejects(() => service.prepare("jules", id, leg.id), Conflict);
  const saved = (await service.snapshot("buyer", id)).agreement!.legs[0];
  assert.ok(saved.hash);
  assert.equal(saved.invoice, null);
  const restarted = new FiberService(store, config, adapter);
  adapter.loseInvoiceReply = false;
  await restarted.prepare("jules", id, leg.id);
  const recovered = (await restarted.snapshot("buyer", id)).agreement!.legs[0];
  assert.equal(recovered.hash, saved.hash);
  assert.equal(recovered.state, "invoice_ready");
  assert.equal(adapter.creates, 1);
});
test("slow observational polling is coalesced instead of queuing ahead of authorization", async (t) => {
  const { store, service, adapter, id } = setup();
  t.after(() => store.db.close());
  const leg = (await service.snapshot("buyer", id)).agreement!.legs[0];
  await service.prepare("jules", id, leg.id);
  const ready = (await service.snapshot("buyer", id)).agreement!.legs[0];
  let release!: () => void;
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });
  let checks = 0;
  adapter.check = async () => {
    checks++;
    await blocked;
  };
  const first = service.snapshot("buyer", id);
  await new Promise((resolve) => setImmediate(resolve));
  await Promise.all(
    Array.from({ length: 20 }, () => service.snapshot("buyer", id)),
  );
  assert.equal(checks, 2);
  const send = service.authorize("buyer", id, leg.id, leg.amount, ready.hash!);
  release();
  await Promise.all([first, send]);
  assert.equal(adapter.sends, 1);
  assert.equal((await service.snapshot("buyer", id)).agreement!.cashPaid, true);
});

test("contradictory sender evidence blocks an invoice-ready authorization without sending", async (t) => {
  for (const invalid of ["receiver-open", "wrong-hash", "wrong-fee"]) {
    const { store, service, adapter, id } = setup();
    t.after(() => store.db.close());
    const leg = (await service.snapshot("buyer", id)).agreement!.legs[0];
    await service.prepare("jules", id, leg.id);
    const ready = (await service.snapshot("buyer", id)).agreement!.legs[0];
    adapter.payments.set(ready.hash!, {
      payment_hash:
        invalid === "wrong-hash" ? "0x" + "00".repeat(32) : ready.hash!,
      status: "Success",
      fee: invalid === "wrong-fee" ? "0x1" : "0x0",
    });
    await assert.rejects(
      () => service.authorize("buyer", id, leg.id, leg.amount, ready.hash!),
      Conflict,
    );
    assert.equal(adapter.sends, 0);
    assert.equal(
      (await service.snapshot("buyer", id)).agreement!.legs[0].state,
      "unknown",
    );
  }
});
