import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { Store, Denied } from "../src/server/store.ts";
import { FiberService } from "../src/payments/service.ts";
import { checkoutTransfers } from "../src/matching/checkout.ts";
import { CKB_RESOURCE, FIT_FEE } from "../src/matching/fee.ts";
import { nativeCkb, scriptBytes, tokenAsset } from "../src/payments/assets.ts";
import type { FiberAsset } from "../src/payments/assets.ts";
import type {
  FiberAdapter,
  Channel,
  Wallet,
  Invoice,
  Payment,
} from "../src/payments/rpc.ts";
import { verifyFit } from "../src/matching/search.ts";
import type { Fit } from "../src/matching/model.ts";

const treasury: Wallet = {
  id: "treasury",
  label: "Test treasury",
  endpoint: "http://127.0.0.1:9111",
  pubkey: "02" + "55".repeat(32),
};
const userKey = "03" + "22".repeat(32);
const digest = (hex: string) =>
  "0x" +
  createHash("sha256")
    .update(Buffer.from(hex.slice(2), "hex"))
    .digest("hex");
class Network implements FiberAdapter {
  holds = new Map<string, Invoice>();
  parsed = new Map<string, Invoice>();
  holdCount = 0;
  charges = 0;
  cancelled = 0;
  offline = false;
  lost = false;
  lostCreation = false;
  async check() {
    if (this.offline) throw Error("Offline");
  }
  async invoice(_: Wallet, hash: string) {
    await this.check();
    return this.holds.get(hash) ?? null;
  }
  issue(
    hash: string,
    amount: number,
    pubkey: string,
    reference: string,
    asset: FiberAsset = nativeCkb,
  ): Invoice {
    const value: Invoice = {
      invoice_address: "fibt1" + randomBytes(18).toString("hex"),
      status: "Open",
      invoice: {
        signature: "signed-fixture",
        currency: "Fibt",
        amount: "0x" + amount.toString(16),
        data: {
          timestamp: "0x" + Date.now().toString(16),
          payment_hash: hash,
          attrs: [
            { description: reference },
            { hash_algorithm: "sha256" },
            { payee_public_key: pubkey },
            { expiry_time: "0xe10" },
            ...(asset.typeScript
              ? [{ udt_script: scriptBytes(asset.typeScript) }]
              : []),
          ],
        },
      },
    };
    this.parsed.set(value.invoice_address, value);
    return value;
  }
  async hold(node: Wallet, hash: string, amount: number, ref: string) {
    this.holdCount++;
    const value = this.issue(hash, amount, node.pubkey, ref);
    this.holds.set(hash, value);
    if (this.lostCreation) {
      this.lostCreation = false;
      throw Error("creation reply lost");
    }
    return value;
  }
  async settleHold(_: Wallet, hash: string, secret: string) {
    assert.equal(digest(secret), hash);
    const invoice = this.holds.get(hash)!;
    assert.equal(invoice.status, "Received");
    invoice.status = "Paid";
    this.charges++;
    if (this.lost) {
      this.lost = false;
      throw Error("reply lost");
    }
  }
  async cancelHold(_: Wallet, hash: string) {
    this.holds.get(hash)!.status = "Cancelled";
    this.cancelled++;
  }
  async parse(_: Wallet, encoded: string) {
    return { invoice: this.parsed.get(encoded)!.invoice };
  }
  async create(): Promise<Invoice> {
    throw Error("Operator cannot create user payouts");
  }
  async payment(): Promise<Payment | null> {
    throw Error("Operator cannot observe a private payer session");
  }
  async send(): Promise<Payment> {
    throw Error("Operator cannot send participant funds");
  }
}
const token = tokenAsset({
  symbol: "CWBTC",
  label: "test cWBTC",
  decimals: 8,
  network: "CKB testnet",
  typeScript: {
    code_hash: "0x" + "ab".repeat(32),
    hash_type: "type",
    args: "0x02",
  },
  source: "https://www.fiber.world/",
});
function setup(other = "laptop", tokenOnly = false) {
  const store = new Store(":memory:"),
    network = new Network();
  const cfg = {
    wallets: [treasury],
    protocolWallet: treasury.id,
    assets: [token],
  };
  const service = new FiberService(store, cfg, network),
    room = store.createRoom("Personal checkout").id;
  const pay = tokenOnly ? token.resource : "CKB";
  store.publish("buyer", {
    room,
    name: "Buyer",
    give: [{ resource: pay, quantity: tokenOnly ? 5 : 1210 }],
    need: [{ resource: other, quantity: 1 }],
  });
  store.publish("jules", {
    room,
    name: "Jules",
    give: [{ resource: other, quantity: 1 }],
    need: [{ resource: pay, quantity: tokenOnly ? 5 : 1200 }],
  });
  const fit = store.snapshot("buyer", room).fits[0];
  assert.equal(fit.checkout, "personal-v1");
  store.approve("buyer", fit.id);
  store.approve("jules", fit.id);
  return {
    store,
    network,
    fit,
    id: fit.id,
    service,
    checkout: service.personal,
    cfg,
  };
}
test("either party can inspect the signed payout and peer without disclosing, reserving, sending or proving anything", async (t) => {
  const { store, network, id, checkout } = setup();
  t.after(() => store.db.close());
  const initial = await checkout.snapshot("buyer", id);
  const payout = initial.legs.find(leg => leg.kind === "payout")!;
  const hash = digest("0x" + "11".repeat(32));
  const invoice = network.issue(hash, payout.amount, userKey, payout.reference);
  await checkout.registerInvoice("jules", id, payout.key, invoice.invoice_address);
  const channel: Channel = {
    channel_id: "0x" + "23".repeat(32),
    pubkey: userKey, funding_udt_type_script: null, state: {state_name:"ChannelReady"}, enabled:true,
    local_balance: "0x" + payout.amount.toString(16), remote_balance:"0x0", offered_tlc_balance:"0x0",
    channel_outpoint:"0x" + "11".repeat(36), tlc_expiry_delta:"0x927c00", tlc_fee_proportional_millionths:"0x0",
  };
  let connected = true, reads = 0;
  Object.assign(network, {
    channels: async () => { reads++; if (network.offline) throw Error("Offline"); return [channel]; },
    isPeerConnected: async (_peer: Wallet, key: string) => { assert.equal(key, userKey); return connected; },
  });
  const check = (actor: string) => checkout.inspectPayoutRoute(actor, id, payout.key, hash);
  await assert.rejects(check("other"), Denied);
  await assert.rejects(checkout.inspectPayoutRoute("buyer", id, initial.legs.find(l => l.kind === "protocol-fee")!.key, hash), Denied);
  await assert.rejects(checkout.inspectPayoutRoute("buyer", id, payout.key, digest("0x12")), /changed/);
  assert.equal(reads, 0);
  const first = await check("buyer");
  assert.deepEqual(first, { hash, expiresAt:new Date(Number(BigInt(invoice.invoice.data.timestamp)) + 3600_000).toISOString(), acceptsHints:false, peerStatus:"ready" });
  invoice.invoice.data.attrs.push({ feature:["TRAMPOLINE_ROUTING_OPTIONAL"] });
  assert.equal((await check("jules")).acceptsHints, true);
  connected = false;
  assert.equal((await check("buyer")).peerStatus, "disconnected");
  connected = true;
  channel.offered_tlc_balance = "0x1";
  assert.equal((await check("buyer")).peerStatus, "insufficient");
  channel.offered_tlc_balance = "0x0";
  channel.tlc_fee_proportional_millionths = "0x1";
  assert.equal((await check("buyer")).peerStatus, "insufficient");
  channel.funding_udt_type_script = token.typeScript!;
  assert.equal((await check("buyer")).peerStatus, "no-channel");
  network.offline = true;
  assert.equal((await check("jules")).peerStatus, "unavailable");
  const unchanged = store.db.prepare("SELECT state,disclosed,verified FROM checkout_invoices WHERE hash=?").get(hash);
  assert.deepEqual({ ...unchanged }, {state:"open", disclosed:0, verified:null});
  assert.equal(network.holdCount + network.charges + network.cancelled, 0);
  const beforeExpiry = reads;
  store.db.prepare("UPDATE checkout_invoices SET expires=1 WHERE hash=?").run(hash);
  assert.equal((await check("buyer")).peerStatus, "expired");
  assert.equal(reads, beforeExpiry);
});
test("the buyer supplies 1,210, Jules receives 1,200, and a held 10 is collected once after both confirm", async (t) => {
  const { store, network, checkout, id, service, cfg } = setup();
  t.after(() => store.db.close());
  await assert.rejects(checkout.snapshot("other", id), Denied);
  await assert.rejects(service.snapshot("buyer", id), /own Fiber wallet/);
  const initial = await checkout.snapshot("buyer", id);
  const fee = initial.legs.find((l) => l.kind === "protocol-fee")!,
    payout = initial.legs.find((l) => l.kind === "payout")!;
  assert.equal(fee.amount, FIT_FEE);
  assert.equal(payout.amount, 120000000000);
  assert.equal(fee.amount + payout.amount, 121000000000);
  await assert.rejects(checkout.prepareHold("jules", id, fee.key), Denied);
  const secret = "0x" + randomBytes(32).toString("hex");
  const invoice = network.issue(
    digest(secret),
    payout.amount,
    userKey,
    payout.reference,
  );
  await assert.rejects(
    checkout.registerInvoice("buyer", id, payout.key, invoice.invoice_address),
    Denied,
  );
  await checkout.registerInvoice(
    "jules",
    id,
    payout.key,
    invoice.invoice_address,
  );
  assert.equal((await checkout.snapshot("jules", id)).legs.find(l => l.key === payout.key)?.receivingNode, userKey.toLowerCase().replace(/^0x/, ""));
  assert.equal((await checkout.snapshot("buyer", id)).legs.find(l => l.key === payout.key)?.receivingNode, null);
  assert.equal(
    (await checkout.snapshot("buyer", id)).legs.find(
      (l) => l.key === payout.key,
    )!.invoice,
    null,
  );
  network.lostCreation = true;
  await assert.rejects(
    checkout.prepareHold("buyer", id, fee.key),
    /reply lost/,
  );
  await Promise.all([
    checkout.prepareHold("buyer", id, fee.key),
    checkout.prepareHold("buyer", id, fee.key),
  ]);
  assert.equal(network.holdCount, 1);
  const hold = [...network.holds.values()][0];
  hold.status = "Received";
  network.offline = true;
  assert.equal((await checkout.snapshot("buyer", id)).current, false);
  network.offline = false;
  const ready = await checkout.snapshot("buyer", id);
  assert.equal(ready.holdsReady, true);
  assert.equal(ready.canCancel, true);
  assert.equal(ready.legs.find((l) => l.key === payout.key)!.invoice, null);
  await assert.rejects(
    checkout.releaseInvoice("jules", id, payout.key, digest(secret)),
    Denied,
  );
  assert.equal(
    (await checkout.releaseInvoice("buyer", id, payout.key, digest(secret))).invoice,
    invoice.invoice_address,
  );
  assert.ok(!JSON.stringify(ready).includes(secret));
  assert.equal(network.charges, 0);
  await assert.rejects(
    checkout.prove("jules", id, payout.key, digest(secret), secret),
    Denied,
  );
  await assert.rejects(
    checkout.prove("buyer", id, payout.key, digest(secret), digest(secret)),
    /does not match/,
  );
  await assert.rejects(checkout.confirm("buyer", id), /every payout/);
  await assert.rejects(checkout.cancel("buyer", id), /in flight/);
  await checkout.prove("buyer", id, payout.key, digest(secret), secret);
  await checkout.confirm("jules", id);
  assert.equal(network.charges, 0);
  assert.equal((await checkout.snapshot("buyer", id)).completed, false);
  network.lost = true;
  await assert.rejects(checkout.confirm("buyer", id), /reply lost/);
  assert.equal(network.charges, 1);
  assert.equal(hold.status, "Paid");
  const reopened = new FiberService(store, cfg, network).personal;
  await reopened.resume();
  await reopened.confirm("buyer", id);
  assert.equal((await reopened.snapshot("jules", id)).completed, true);
  assert.equal(network.charges, 1);
});
test("cancellation, expired fee replacement, strict invoice binding and zero charge before completion", async (t) => {
  const { store, network, checkout, id } = setup();
  t.after(() => store.db.close());
  const { legs } = await checkout.snapshot("buyer", id);
  const p = legs.find((l) => l.kind === "payout")!,
    f = legs.find((l) => l.kind === "protocol-fee")!;
  const h = digest("0x" + "cd".repeat(32));
  for (const invoice of [
    network.issue(h, p.amount + 1, userKey, p.reference),
    network.issue(h, p.amount, userKey, "elsewhere"),
    network.issue(h, p.amount, userKey, p.reference, token),
    network.issue(h, p.amount, treasury.pubkey, p.reference),
  ]) {
    await assert.rejects(
      checkout.registerInvoice("jules", id, p.key, invoice.invoice_address),
    );
  }
  const unsigned = network.issue(h, p.amount, userKey, p.reference);
  unsigned.invoice.signature = null;
  await assert.rejects(
    checkout.registerInvoice("jules", id, p.key, unsigned.invoice_address),
    /signed/,
  );
  await checkout.prepareHold("buyer", id, f.key);
  const first = [...network.holds.values()][0];
  first.status = "Expired";
  await checkout.prepareHold("buyer", id, f.key);
  assert.equal(network.holdCount, 2);
  const second = [...network.holds.values()][1];
  second.status = "Received";
  await checkout.cancel("jules", id);
  await checkout.cancel("buyer", id);
  assert.equal(network.charges, 0);
  assert.equal(network.cancelled, 1);
  assert.equal((await checkout.snapshot("buyer", id)).state, "cancelled");
  await assert.rejects(checkout.confirm("buyer", id), /cancelled/);
});
test("cancellation survives treasury outages and a lost release reply without reopening checkout", async (t) => {
  const { store, network, checkout, cfg, id } = setup();
  t.after(() => store.db.close());
  const { legs } = await checkout.snapshot("buyer", id);
  const fee = legs.find((leg) => leg.kind === "protocol-fee")!;
  const payout = legs.find((leg) => leg.kind === "payout")!;
  await checkout.prepareHold("buyer", id, fee.key);
  const [hash, invoice] = [...network.holds.entries()][0];
  invoice.status = "Received";

  network.offline = true;
  await assert.rejects(checkout.cancel("jules", id), /Offline/);
  const pending = await checkout.snapshot("buyer", id);
  assert.equal(pending.state, "cancelling");
  assert.equal(pending.canCancel, false);
  assert.ok(pending.legs.every((leg) => !leg.invoice && !leg.payable));
  await assert.rejects(checkout.prepareHold("buyer", id, fee.key), /closed/);
  await assert.rejects(checkout.releaseInvoice("buyer", id, payout.key, hash), /closed/);
  await assert.rejects(checkout.confirm("buyer", id), /cancelled/);

  const restarted = new FiberService(store, cfg, network).personal;
  network.offline = false;
  const cancel = network.cancelHold.bind(network);
  network.cancelHold = async (wallet, original) => {
    assert.equal(original, hash);
    await cancel(wallet, original);
    throw Error("lost release reply");
  };
  await restarted.resume();
  assert.equal(store.db.prepare("SELECT state FROM checkout_runs WHERE agreement=?").get(id)?.state, "cancelling");
  await restarted.resume();
  const finished = await restarted.snapshot("jules", id);
  assert.equal(finished.state, "cancelled");
  assert.equal(finished.legs.find((leg) => leg.key === fee.key)?.state, "cancelled");
  assert.equal(network.cancelled, 1);
  assert.equal(network.holdCount, 1);
  assert.equal(network.charges, 0);
});
test("a recipient replacing an undisclosed invoice requires a fresh payer review", async (t) => {
  const { store, network, checkout, id } = setup("guitar", true);
  t.after(() => store.db.close());
  const leg = (await checkout.snapshot("buyer", id)).legs[0];
  const first = network.issue(digest("0x" + "21".repeat(32)), leg.amount, userKey, leg.reference, token);
  await checkout.registerInvoice("jules", id, leg.key, first.invoice_address);
  const reviewed = (await checkout.snapshot("buyer", id)).legs[0].hash!;
  const second = network.issue(digest("0x" + "22".repeat(32)), leg.amount, userKey, leg.reference, token);
  await checkout.registerInvoice("jules", id, leg.key, second.invoice_address);
  await assert.rejects(checkout.releaseInvoice("buyer", id, leg.key, reviewed), /invoice changed/);
  const latest = (await checkout.snapshot("buyer", id)).legs[0];
  assert.equal(latest.disclosed, false);
  assert.equal(latest.invoice, null);
  assert.equal((await checkout.releaseInvoice("buyer", id, leg.key, latest.hash!)).invoice, second.invoice_address);
});
test("a token-only settlement has no CKB leg and requires the exact token proof and both participants", async (t) => {
  const { store, network, checkout, id } = setup("guitar", true);
  t.after(() => store.db.close());
  const initial = await checkout.snapshot("buyer", id);
  assert.equal(initial.fee, null);
  assert.equal(initial.holdsReady, true);
  assert.equal(initial.legs.length, 1);
  const p = initial.legs[0],
    secret = "0x" + randomBytes(32).toString("hex");
  await assert.rejects(
    checkout.registerInvoice(
      "jules",
      id,
      p.key,
      network.issue(digest(secret), p.amount, userKey, p.reference)
        .invoice_address,
    ),
  );
  await checkout.registerInvoice(
    "jules",
    id,
    p.key,
    network.issue(digest(secret), p.amount, userKey, p.reference, token)
      .invoice_address,
  );
  await checkout.releaseInvoice("buyer", id, p.key, digest(secret));
  await checkout.prove("buyer", id, p.key, digest(secret), secret);
  await checkout.confirm("buyer", id);
  await checkout.confirm("jules", id);
  assert.equal(network.holdCount, 0);
  assert.equal(network.charges, 0);
  assert.equal(checkout.completed(id), true);
});
test("fee allocation across small contributions conserves everyone's approved spend and keeps legacy receipts unchanged", () => {
  const shares = [6, 4, 2].map((v) => v * 100000000);
  const fit: Fit = {
    id: "allocation",
    orders: [],
    from: null,
    until: null,
    checkout: "personal-v1",
    fee: {
      policy: "ckb10",
      resource: CKB_RESOURCE,
      recipient: "jules",
      gross: 12e8,
      net: 2e8,
      amount: FIT_FEE,
    },
    transfers: shares.map((quantity, i) => ({
      from: String(i),
      to: "jules",
      quantity,
      resource: CKB_RESOURCE,
    })),
  };
  const legs = checkoutTransfers(fit);
  assert.equal(
    legs
      .filter((l) => l.kind === "protocol-fee")
      .reduce((n, l) => n + l.quantity, 0),
    FIT_FEE,
  );
  assert.equal(
    legs.filter((l) => l.kind === "payout").reduce((n, l) => n + l.quantity, 0),
    2e8,
  );
  shares.forEach((v, i) =>
    assert.equal(
      legs
        .filter((l) => l.from === String(i))
        .reduce((n, l) => n + l.quantity, 0),
      v,
    ),
  );
  assert.deepEqual(
    fit.transfers.map((l) => l.quantity),
    shares,
  );
  assert.deepEqual(
    checkoutTransfers({ ...fit, checkout: undefined }).map((l) => l.quantity),
    shares,
  );
});
test("goods-only matching and existing approvals stay separate from personal monetary terms", () => {
  const group = [
    {
      id: "a",
      actor: "a",
      room: "r",
      name: "a",
      from: null,
      until: null,
      give: [{ resource: "pen", quantity: 1 }],
      need: [{ resource: "book", quantity: 1 }],
    },
    {
      id: "b",
      actor: "b",
      room: "r",
      name: "b",
      from: null,
      until: null,
      give: [{ resource: "book", quantity: 1 }],
      need: [{ resource: "pen", quantity: 1 }],
    },
  ];
  assert.deepEqual(verifyFit(group), verifyFit(group, undefined, false));
  const cash = structuredClone(group);
  cash[0].give = [{ resource: CKB_RESOURCE, quantity: 12e8 }];
  cash[1].need = [{ resource: CKB_RESOURCE, quantity: 2e8 }];
  const legacy = verifyFit(cash, undefined, false)!,
    current = verifyFit(cash)!;
  assert.equal(current.id, "wallet:" + legacy.id);
  assert.deepEqual(current.fee, legacy.fee);
});

test("a disclosed expired invoice requires both original parties to confirm the transaction was unpaid; its hash remains retired", async (t) => {
  const { store, network, checkout, id } = setup("guitar", true);
  t.after(() => store.db.close());
  const p = (await checkout.snapshot("buyer", id)).legs[0],
    hash = digest("0x" + "bd".repeat(32));
  const invoice = network.issue(hash, p.amount, userKey, p.reference, token);
  await checkout.registerInvoice("jules", id, p.key, invoice.invoice_address);
  await checkout.releaseInvoice("buyer", id, p.key, hash);
  await assert.rejects(
    checkout.agreeToReplace("buyer", id, p.key, hash),
    /expired/,
  );
  store.db
    .prepare("UPDATE checkout_invoices SET expires=? WHERE hash=?")
    .run(Date.now() - 1, hash);
  await assert.rejects(
    checkout.agreeToReplace("other", id, p.key, hash),
    Denied,
  );
  await checkout.agreeToReplace("buyer", id, p.key, hash);
  await checkout.agreeToReplace("buyer", id, p.key, hash);
  assert.equal((await checkout.snapshot("buyer", id)).legs[0].hash, hash);
  await checkout.agreeToReplace("jules", id, p.key, hash);
  assert.equal((await checkout.snapshot("buyer", id)).legs[0].hash, null);
  await assert.rejects(
    checkout.registerInvoice("jules", id, p.key, invoice.invoice_address),
    /already belongs/,
  );
});
test("two different assets retain independent receivers, fee reservations and proofs throughout a personal currency Fit", async (t) => {
  const { store, network, checkout, id } = setup(token.resource);
  t.after(() => store.db.close());
  const { legs } = await checkout.snapshot("buyer", id),
    fee = legs.find((l) => l.kind === "protocol-fee")!;
  await checkout.prepareHold("buyer", id, fee.key);
  [...network.holds.values()][0].status = "Received";
  const payouts = legs.filter((l) => l.kind === "payout");
  assert.equal(payouts.length, 2);
  for (const p of payouts) {
    const payer = p.payer ? "buyer" : "jules",
      recipient = p.recipient ? "buyer" : "jules",
      secret = "0x" + randomBytes(32).toString("hex");
    const value = network.issue(
      digest(secret),
      p.amount,
      userKey,
      p.reference,
      p.asset,
    );
    await checkout.registerInvoice(recipient, id, p.key, value.invoice_address);
    await checkout.releaseInvoice(payer, id, p.key, digest(secret));
    await checkout.prove(payer, id, p.key, digest(secret), secret);
    assert.equal(network.charges, 0);
  }
  await checkout.confirm("jules", id);
  await checkout.confirm("buyer", id);
  assert.equal(checkout.completed(id), true);
  assert.equal(network.charges, 1);
});
