import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Store, Conflict } from "../src/server/store.ts";
import { Negotiation } from "../src/server/negotiation.ts";
import { Providers } from "../src/market/providers.ts";
import { ProviderSettlements } from "../src/market/settlement.ts";
import { FiberService } from "../src/payments/service.ts";
import {
  nativeCkb,
  assetRegistry,
  scriptBytes,
  type FiberAsset,
} from "../src/payments/assets.ts";
import {
  verifyInvoice,
  type FiberAdapter,
  type Wallet,
  type Invoice,
  type Payment,
} from "../src/payments/rpc.ts";
import type { PriceSnapshot } from "../src/market/prices.ts";
const token = {
  symbol: "USDT",
  label: "Synthetic USDT fixture",
  decimals: 6,
  network: "CKB testnet",
  typeScript: {
    code_hash: "0x" + "11".repeat(32),
    hash_type: "type",
    args: "0x" + "22".repeat(32),
  },
  source: "https://example.test/test-fixture-only",
};
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
class Fake implements FiberAdapter {
  invoices = new Map<string, Invoice>();
  payments = new Map<string, Payment>();
  sends = 0;
  routes = 0;
  blocked = false;
  badAsset = false;
  blockedAsset = "";
  routeWait: Promise<void> | null = null;
  lostSend = false;
  lostInvoice = false;
  async check() {}
  async route(_from: Wallet, _to: Wallet, _amount: number, asset: FiberAsset) {
    this.routes++;
    if (this.routeWait) await this.routeWait;
    if (this.blocked || this.blockedAsset === asset.symbol)
      throw new Error("Route unavailable");
    return { fee: "0x0" };
  }
  async invoice(_w: Wallet, h: string) {
    return this.invoices.get(h) ?? null;
  }
  async payment(_w: Wallet, h: string) {
    return this.payments.get(h) ?? null;
  }
  async create(
    w: Wallet,
    p: string,
    n: number,
    _d: string,
    asset: FiberAsset = nativeCkb,
  ) {
    const hash =
      "0x" +
      createHash("sha256")
        .update(Buffer.from(p.slice(2), "hex"))
        .digest("hex");
    const i: Invoice = {
      invoice_address: hash,
      status: "Open",
      invoice: {
        currency: "Fibt",
        amount: "0x" + n.toString(16),
        data: {
          payment_hash: hash,
          timestamp: "0x" + Date.now().toString(16),
          attrs: [
            { hash_algorithm: "sha256" },
            { expiry_time: "0xe10" },
            { payee_public_key: w.pubkey },
            ...(asset.typeScript
              ? [
                  {
                    udt_script: this.badAsset
                      ? "0x00"
                      : scriptBytes(asset.typeScript),
                  },
                ]
              : []),
          ],
        },
      },
    };
    this.invoices.set(hash, i);
    if (this.lostInvoice) {
      this.lostInvoice = false;
      throw Error("Lost invoice reply");
    }
    return i;
  }
  async parse(_w: Wallet, i: string) {
    return { invoice: this.invoices.get(i)!.invoice };
  }
  async send(_w: Wallet, i: string) {
    this.sends++;
    const p = { payment_hash: i, status: "Success", fee: "0x0" };
    this.payments.set(i, p);
    this.invoices.get(i)!.status = "Paid";
    if (this.lostSend) {
      this.lostSend = false;
      throw Error("Lost reply after completion");
    }
    return p;
  }
}
function fixture(
  t: any,
  withToken = true,
  path = ":memory:",
  extra: unknown[] = [],
  personal = false,
) {
  // This suite exercises stored agreements from the original operator-node settlement.
  const store = new Store(path, false, personal);
  t.after(() => {
    if (store.db.isOpen) store.db.close();
  });
  const wallets = ["buyer", "provider", "recipient", "treasury"].map(
    (id, i) => ({
      id,
      label: id,
      endpoint: `http://127.0.0.1:${8300 + i}`,
      pubkey: "02" + String(i + 1).padStart(64, "0"),
      pairingHash: digest(id),
    }),
  );
  const adapter = new Fake(),
    config = {
      wallets,
      protocolWallet: "treasury",
      assets: withToken ? [token, ...extra] : [],
    },
    fiber = new FiberService(store, config, adapter);
  for (const role of ["buyer", "provider", "recipient"])
    fiber.pair(role, role, role);
  const prices = {
    read: async () =>
      ({
        checkedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 60000).toISOString(),
        referenceOnly: true,
        assets: ["CKB", "USDT", "USDC"].map((asset) => ({
          asset,
          status: "confirmed",
          reference: {
            provider: "CoinGecko",
            usdE12: asset === "CKB" ? "10000000000" : "1000000000000",
            updatedAt: new Date().toISOString(),
          },
          sources: ["CoinGecko", "CoinPaprika"].map((provider) => ({
            provider,
            usdE12: asset === "CKB" ? "10000000000" : "1000000000000",
            updatedAt: new Date().toISOString(),
          })),
          disagreementBps: 0,
        })),
      }) as PriceSnapshot,
  };
  const providers = new Providers(store, prices),
    negotiation = new Negotiation(store),
    settlement = new ProviderSettlements(store, providers, fiber, negotiation);
  return {
    store,
    adapter,
    fiber,
    providers,
    negotiation,
    settlement,
    config,
    prices,
  };
}
async function quote(f: ReturnType<typeof fixture>, from = "CKB", to = "USDT") {
  const p =
    f.providers.mine("provider") ??
    f.providers.save("provider", {
      requestId: randomUUID(),
      name: "Liquidity fixture",
      inputs: ["CKB", "USDT"],
      outputs: [
        { asset: "USDT", capacity: "500000000" },
        { asset: "CKB", capacity: "500000000000" },
      ],
      feeBps: 100,
    });
  const q = await f.providers.estimate("buyer", {
    requestId: randomUUID(),
    id: p.id,
    version: p.version,
    from,
    to,
    amount: from === "CKB" ? "120000000000" : "10000000",
    minimum: "1",
  });
  f.providers.reserve("buyer", {
    requestId: randomUUID(),
    id: q.id,
    confirm: true,
  });
  return q;
}
async function payAll(f: ReturnType<typeof fixture>, fit: string) {
  let state = (await f.fiber.snapshot("buyer", fit)).agreement!;
  for (const leg of state.legs.filter((l) => l.kind === "payout")) {
    await f.fiber.prepare(leg.to, fit, leg.id);
    const current = (
      await f.fiber.snapshot(leg.from, fit)
    ).agreement!.legs.find((l) => l.id === leg.id)!;
    await f.fiber.authorize(
      leg.from,
      fit,
      leg.id,
      current.amount,
      current.hash!,
    );
  }
}
test("exact token identity, decimals and duplicate attributes are bound into invoice verification", async (t) => {
  const f = fixture(t),
    asset = assetRegistry([token])[1],
    wallet = {
      id: "x",
      label: "x",
      pubkey: "02" + "01".repeat(32),
      endpoint: "http://localhost:8227",
    },
    invoice = await f.adapter.create(
      wallet,
      "0x" + "33".repeat(32),
      1,
      "test",
      asset,
    );
  verifyInvoice(invoice.invoice, {
    hash: invoice.invoice.data.payment_hash,
    amount: 1,
    recipient: wallet,
    asset,
  });
  assert.throws(() =>
    verifyInvoice(invoice.invoice, {
      hash: invoice.invoice.data.payment_hash,
      amount: 1,
      recipient: wallet,
    }),
  );
  const alternate = assetRegistry([
    { ...token, typeScript: { ...token.typeScript, args: "0x00" } },
  ])[1];
  assert.throws(() =>
    verifyInvoice(invoice.invoice, {
      hash: invoice.invoice.data.payment_hash,
      amount: 1,
      recipient: wallet,
      asset: alternate,
    }),
  );
  invoice.invoice.data.attrs.push({
    udt_script: scriptBytes(asset.typeScript!),
  });
  assert.throws(() =>
    verifyInvoice(invoice.invoice, {
      hash: invoice.invoice.data.payment_hash,
      amount: 1,
      recipient: wallet,
      asset,
    }),
  );
  assert.throws(() => assetRegistry([token, token]));
  assert.throws(() => assetRegistry([{ ...token, network: "mainnet" }]));
  assert.throws(() =>
    assetRegistry([
      { ...token, typeScript: { ...token.typeScript, hash_type: "__proto__" } },
    ]),
  );
});
test("provider settlement requires exact configured assets and both explicit approvals, then verifies both asset legs", async (t) => {
  const f = fixture(t),
    q = await quote(f),
    plan = f.settlement.create("buyer", { quote: q.id });
  assert.equal(f.adapter.sends, 0);
  assert.equal(plan.fit.fee?.amount, 1000000000);
  assert.equal(f.settlement.create("buyer", { quote: q.id }).id, plan.id);
  await assert.rejects(() =>
    f.settlement.approve("stranger", {
      id: plan.id,
      digest: plan.digest,
      confirm: true,
    }),
  );
  await f.settlement.approve("buyer", {
    id: plan.id,
    digest: plan.digest,
    confirm: true,
  });
  assert.equal(f.store.db.prepare("SELECT count(*) n FROM deals").get()!.n, 0);
  await f.settlement.approve("provider", {
    id: plan.id,
    digest: plan.digest,
    confirm: true,
  });
  assert.equal(f.providers.quote("buyer", q.id).state, "committed");
  assert.throws(
    () => f.providers.cancel("buyer", { id: q.id, requestId: randomUUID() }),
    Conflict,
  );
  assert.throws(() => f.fiber.confirmHandover("buyer", plan.fit.id), Conflict);
  await payAll(f, plan.fit.id);
  assert.equal(f.adapter.sends, 2);
  assert(
    (await f.fiber.snapshot("buyer", plan.fit.id)).agreement!.paymentsComplete,
  );
  await f.settlement.reconcile("buyer", plan.id);
  const remaining = f.providers
    .mine("provider")!
    .outputs.find((o) => o.asset === "USDT")!.capacity;
  assert.equal(remaining, String(500000000n - BigInt(q.conversion.netOutput)));
  await f.settlement.reconcile("buyer", plan.id);
  assert.equal(
    f.providers.mine("provider")!.outputs.find((o) => o.asset === "USDT")!
      .capacity,
    remaining,
  );
  assert.equal(f.providers.quote("buyer", q.id).state, "fulfilled");
  const offline = new FiberService(f.store, null, f.adapter);
  assert.equal(
    (await offline.snapshot("buyer", plan.fit.id)).agreement!.legs.filter(
      (l) => l.state === "paid",
    ).length,
    2,
  );
});
test("a token payout cannot verify or authorize against a substituted invoice asset", async (t) => {
  const f = fixture(t),
    q = await quote(f),
    p = f.settlement.create("buyer", { quote: q.id });
  for (const a of ["buyer", "provider"])
    await f.settlement.approve(a, {
      id: p.id,
      digest: p.digest,
      confirm: true,
    });
  const leg = (await f.fiber.snapshot("buyer", p.fit.id)).agreement!.legs.find(
    (l) => l.asset.symbol === "USDT",
  )!;
  f.adapter.badAsset = true;
  await assert.rejects(
    () => f.fiber.prepare(leg.to, p.fit.id, leg.id),
    Conflict,
  );
  assert.equal(f.adapter.sends, 0);
});
test("missing token configuration, blocked routes and expired reservations do not create agreements", async (t) => {
  const f = fixture(t, false),
    q = await quote(f);
  assert.throws(
    () => f.settlement.create("buyer", { quote: q.id }),
    /configured exact/,
  );
  const g = fixture(t),
    quote2 = await quote(g),
    p = g.settlement.create("buyer", { quote: quote2.id });
  g.adapter.blocked = true;
  await assert.rejects(
    () =>
      g.settlement.approve("buyer", {
        id: p.id,
        digest: p.digest,
        confirm: true,
      }),
    Conflict,
  );
  assert.equal(g.settlement.get("buyer", p.id).voters.length, 0);
  g.store.db
    .prepare(
      "UPDATE provider_quotes SET expires='2000-01-01T00:00:00.000Z' WHERE id=?",
    )
    .run(quote2.id);
  assert.equal(g.settlement.get("buyer", p.id).canApprove, false);
  assert.equal(g.store.db.prepare("SELECT count(*) n FROM deals").get()!.n, 0);
});
test("CKB output preserves the provider fee and checks recipient net after both fees and cannot release committed inventory", async (t) => {
  const f = fixture(t),
    q = await quote(f, "USDT", "CKB"),
    p = f.settlement.create("buyer", { quote: q.id });
  assert.equal(
    f.providers.quote("buyer", q.id).heldOutput,
    q.conversion.netOutput,
  );
  for (const a of ["buyer", "provider"])
    await f.settlement.approve(a, {
      id: p.id,
      digest: p.digest,
      confirm: true,
    });
  assert.throws(() => f.settlement.cancel("buyer", p.id), Conflict);
  f.store.db
    .prepare(
      "UPDATE provider_quotes SET expires='2000-01-01T00:00:00.000Z' WHERE id=?",
    )
    .run(q.id);
  assert.equal(f.providers.quote("buyer", q.id).state, "committed");
  assert(
    BigInt(
      f.providers.mine("provider")!.outputs.find((o) => o.asset === "CKB")!
        .reserved,
    ) > 0n,
  );
});
test("provider completes a real three-person Opening and source changes invalidate outstanding votes", async (t) => {
  const f = fixture(t),
    q = await quote(f),
    asset = f.fiber.assets.find((a) => a.symbol === "USDT")!,
    room = f.store.createRoom("Token laptop fixture").id;
  const buyer = f.store.publish("buyer", {
      room,
      name: "Buyer",
      give: [{ resource: "CKB", quantity: 1210 }],
      need: [{ resource: "demo laptop", quantity: 1 }],
    }),
    recipient = f.store.publish("recipient", {
      room,
      name: "Token recipient",
      give: [{ resource: "demo laptop", quantity: 1 }],
      need: [
        { resource: asset.resource, quantity: Number(q.conversion.netOutput) },
      ],
    });
  const opening = f.negotiation.share("buyer", {
    requestId: randomUUID(),
    room,
    title: "A token payout",
    members: [buyer.id, recipient.id],
  });
  const p = f.settlement.create("buyer", { quote: q.id, opening: opening.id });
  assert.equal(p.members.length, 3);
  await f.settlement.approve("buyer", {
    id: p.id,
    digest: p.digest,
    confirm: true,
  });
  f.store.withdraw("recipient", recipient.id);
  assert.equal(f.settlement.get("provider", p.id).canApprove, false);
  await assert.rejects(
    () =>
      f.settlement.approve("provider", {
        id: p.id,
        digest: p.digest,
        confirm: true,
      }),
    Conflict,
  );
});
test("a barter agreement completes through participant confirmations with no fee or Fiber payment", async (t) => {
  const f = fixture(t),
    room = f.store.createRoom("Barter").id;
  f.store.publish("buyer", {
    room,
    name: "Book",
    give: [{ resource: "book", quantity: 1 }],
    need: [{ resource: "print", quantity: 1 }],
  });
  f.store.publish("provider", {
    room,
    name: "Print",
    give: [{ resource: "print", quantity: 1 }],
    need: [{ resource: "book", quantity: 1 }],
  });
  const fit = f.store.snapshot("buyer", room).fits[0];
  for (const a of ["buyer", "provider"]) f.store.approve(a, fit.id);
  for (const a of ["buyer", "provider"]) f.fiber.confirmHandover(a, fit.id);
  const state = (await f.fiber.snapshot("buyer", fit.id)).agreement!;
  assert(state.completed);
  assert.equal(state.legs.length, 0);
  assert.equal(f.adapter.sends, 0);
});

test("normalized reserved assets cannot bypass publishing, counteroffers, acceptance or legacy completion", async (t) => {
  const f = fixture(t, false),
    room = f.store.createRoom("Reserved asset validation").id;
  for (const resource of ["USDT", "ＵＳＤＴ", "CWBTC", "ＣＷＢＴＣ", "FIBER:" + "a".repeat(64)])
    assert.throws(
      () =>
        f.store.publish("buyer", {
          room,
          name: "Rejected currency",
          give: [{ resource, quantity: 1 }],
          need: [{ resource: "book", quantity: 1 }],
        }),
      /configured exact/,
    );
  const a = f.store.publish("buyer", {
      room,
      name: "Book",
      give: [{ resource: "book", quantity: 1 }],
      need: [{ resource: "print", quantity: 1 }],
    }),
    b = f.store.publish("provider", {
      room,
      name: "Print",
      give: [{ resource: "print", quantity: 1 }],
      need: [{ resource: "book", quantity: 1 }],
    });
  const o = f.negotiation.share("buyer", {
    room,
    requestId: randomUUID(),
    title: "Shared books",
    members: [a.id, b.id],
  });
  assert.throws(
    () =>
      f.negotiation.counter("buyer", {
        id: o.id,
        version: 1,
        target: b.id,
        requestId: randomUUID(),
        give: [{ resource: "USDT", quantity: 1 }],
        need: [{ resource: "book", quantity: 1 }],
      }),
    /configured exact/,
  );
  const fit = f.store.snapshot("buyer", room).fits[0];
  for (const actor of ["buyer", "provider"]) f.store.approve(actor, fit.id);
  const saved = JSON.parse(
    String(
      f.store.db.prepare("SELECT record FROM deals WHERE id=?").get(fit.id)!
        .record,
    ),
  );
  for (const resource of ["usdt", "cwbtc", "ＣＷＢＴＣ"]) {
    saved.fit.transfers[0].resource = resource;
    f.store.db.prepare("UPDATE deals SET record=? WHERE id=?").run(JSON.stringify(saved), fit.id);
    assert.equal((await f.fiber.snapshot("buyer", fit.id)).agreement!.paymentsComplete, false);
    assert.throws(() => f.fiber.confirmHandover("buyer", fit.id), Conflict);
  }
});
test("a third monetary asset is bound and route-checked in a multi-person Fit", async (t) => {
  const usdc = {
    ...token,
    symbol: "USDC",
    label: "Synthetic USDC fixture",
    typeScript: { ...token.typeScript, args: "0x" + "44".repeat(32) },
  };
  const f = fixture(t, true, ":memory:", [usdc]),
    q = await quote(f),
    room = f.store.createRoom("Three assets").id,
    usd = f.fiber.assets.find((a) => a.symbol === "USDT")!,
    extra = f.fiber.assets.find((a) => a.symbol === "USDC")!;
  const buyer = f.store.publish("buyer", {
      room,
      name: "Buyer",
      give: [
        { resource: "CKB", quantity: 1210 },
        { resource: extra.resource, quantity: 1000000 },
      ],
      need: [{ resource: "demo laptop", quantity: 1 }],
    }),
    recipient = f.store.publish("recipient", {
      room,
      name: "Recipient",
      give: [{ resource: "demo laptop", quantity: 1 }],
      need: [
        { resource: usd.resource, quantity: Number(q.conversion.netOutput) },
        { resource: extra.resource, quantity: 1000000 },
      ],
    });
  const o = f.negotiation.share("buyer", {
      requestId: randomUUID(),
      room,
      title: "Three exact assets",
      members: [buyer.id, recipient.id],
    }),
    p = f.settlement.create("buyer", { quote: q.id, opening: o.id });
  assert.equal(p.assets.length, 3);
  f.adapter.blockedAsset = "USDC";
  await assert.rejects(
    () =>
      f.settlement.approve("buyer", {
        id: p.id,
        digest: p.digest,
        confirm: true,
      }),
    /No payment was sent/,
  );
  assert.equal(f.settlement.get("buyer", p.id).voters.length, 0);
  assert.equal(f.adapter.sends, 0);
});
test("changes during a route check cannot commit stale participant terms", async (t) => {
  const f = fixture(t),
    q = await quote(f),
    room = f.store.createRoom("Route race").id,
    asset = f.fiber.assets[1];
  const buyer = f.store.publish("buyer", {
      room,
      name: "Buyer",
      give: [{ resource: "CKB", quantity: 1210 }],
      need: [{ resource: "object", quantity: 1 }],
    }),
    recipient = f.store.publish("recipient", {
      room,
      name: "Recipient",
      give: [{ resource: "object", quantity: 1 }],
      need: [
        { resource: asset.resource, quantity: Number(q.conversion.netOutput) },
      ],
    });
  const o = f.negotiation.share("buyer", {
      room,
      title: "Race",
      members: [buyer.id, recipient.id],
      requestId: randomUUID(),
    }),
    p = f.settlement.create("buyer", { quote: q.id, opening: o.id });
  let release!: () => void;
  f.adapter.routeWait = new Promise<void>((r) => (release = r));
  const pending = f.settlement.approve("buyer", {
    id: p.id,
    digest: p.digest,
    confirm: true,
  });
  await new Promise((r) => setImmediate(r));
  f.store.withdraw("recipient", recipient.id);
  release();
  await assert.rejects(() => pending, Conflict);
  assert.equal(f.settlement.get("buyer", p.id).voters.length, 0);
});
test("provider fee and CKB recipient minimum both survive exact settlement", async (t) => {
  const f = fixture(t),
    q = await quote(f, "USDT", "CKB"),
    p = f.settlement.create("buyer", { quote: q.id });
  assert.equal(q.conversion.grossOutput, "100000000000");
  assert.equal(q.conversion.providerFee, "1000000000");
  assert.equal(q.conversion.netOutput, "99000000000");
  assert.equal(q.recipientNet, "98000000000");
  assert.equal(p.fit.fee!.gross, 99000000000);
  assert.equal(p.fit.fee!.net, 98000000000);
  const provider = f.providers.mine("provider")!;
  await assert.rejects(
    () =>
      f.providers.estimate("buyer", {
        requestId: randomUUID(),
        id: provider.id,
        version: provider.version,
        from: "USDT",
        to: "CKB",
        amount: "10000000",
        minimum: "98100000000",
      }),
    /recipient minimum/,
  );
});
test("expired unsent invoices renew once, retain history and never replace sent payments", async (t) => {
  const f = fixture(t),
    q = await quote(f),
    p = f.settlement.create("buyer", { quote: q.id });
  for (const actor of ["buyer", "provider"])
    await f.settlement.approve(actor, {
      id: p.id,
      digest: p.digest,
      confirm: true,
    });
  let leg = (await f.fiber.snapshot("buyer", p.fit.id)).agreement!.legs.find(
    (l) => l.kind === "payout",
  )!;
  await f.fiber.prepare(leg.to, p.fit.id, leg.id);
  leg = (await f.fiber.snapshot(leg.to, p.fit.id)).agreement!.legs.find(
    (l) => l.id === leg.id,
  )!;
  const old = leg.hash!,
    invoice = f.adapter.invoices.get(old)!;
  invoice.invoice.data.timestamp = "0x1";
  invoice.status = "Expired";
  assert(
    (await f.fiber.snapshot(leg.to, p.fit.id)).agreement!.legs.find(
      (l) => l.id === leg.id,
    )!.canRenew,
  );
  await Promise.all([
    f.fiber.renew(leg.to, p.fit.id, leg.id, old),
    f.fiber.renew(leg.to, p.fit.id, leg.id, old),
  ]);
  const renewed = (
    await f.fiber.snapshot(leg.to, p.fit.id)
  ).agreement!.legs.find((l) => l.id === leg.id)!;
  assert.notEqual(renewed.hash, old);
  assert.equal(renewed.previousInvoices.length, 1);
  await f.fiber.renew(leg.to, p.fit.id, leg.id, old);
  assert.equal(
    (await f.fiber.snapshot(leg.to, p.fit.id)).agreement!.legs.find(
      (l) => l.id === leg.id,
    )!.hash,
    renewed.hash,
  );
  assert.equal(f.adapter.sends, 0);
  f.adapter.lostSend = true;
  await f.fiber.authorize(
    leg.from,
    p.fit.id,
    leg.id,
    leg.amount,
    renewed.hash!,
  );
  await assert.rejects(
    () => f.fiber.renew(leg.to, p.fit.id, leg.id, renewed.hash!),
    /previously sent/,
  );
  await f.fiber.authorize(
    leg.from,
    p.fit.id,
    leg.id,
    leg.amount,
    renewed.hash!,
  );
  assert.equal(f.adapter.sends, 1);
});
function temporaryStorePath(t: import("node:test").TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "im-in-if-assets-"));
  t.after(() => {
    const resolved = resolve(dir),
      parent = resolve(tmpdir());
    if (
      !resolved.startsWith(parent + sep) ||
      !resolved.slice(parent.length + 1).startsWith("im-in-if-assets-")
    )
      throw Error("Unsafe cleanup path");
    rmSync(resolved, { recursive: true, force: true });
  });
  return join(dir, "test.db");
}
test("participants can release a prior checkout policy reservation after reopening the database", async (t) => {
  const path = temporaryStorePath(t);
  const original = fixture(t, true, path);
  const quoted = await quote(original);
  const review = original.settlement.create("buyer", { quote: quoted.id });
  await original.settlement.approve("buyer", { id: review.id, digest: review.digest, confirm: true });
  original.store.db.close();

  const current = fixture(t, true, path, [], true);
  try {
    const pending = current.settlement.get("provider", review.id);
    assert.equal(pending.canApprove, false);
    assert.equal(pending.canCancel, true);
    assert.equal(pending.quoteTerms.state, "held");
    assert.match(pending.reason, /payment terms changed/i);
    assert.throws(() => current.settlement.cancel("outsider", review.id), /other participants/);
    await assert.rejects(current.settlement.approve("provider", { id: review.id, digest: review.digest, confirm: true }), /payment terms changed/i);
    const released = current.settlement.cancel("provider", review.id);
    assert.equal(released.quoteTerms.state, "cancelled");
    assert.equal(released.canCancel, false);
    assert.equal(current.settlement.cancel("buyer", review.id).quoteTerms.state, "cancelled");
    assert.equal(current.providers.mine("provider")?.outputs.find(o => o.asset === "USDT")?.reserved, "0");

    const fresh = await quote(current);
    const replacement = current.settlement.create("buyer", { quote: fresh.id });
    assert.equal(replacement.canApprove, true);
    assert.ok(replacement.fit.checkout);
    current.store.db.prepare("UPDATE provider_quotes SET expires=? WHERE id=?").run("2000-01-01T00:00:00.000Z", fresh.id);
    const expired = current.settlement.get("buyer", replacement.id);
    assert.equal(expired.quoteTerms.state, "expired");
    assert.equal(expired.canCancel, false);
    assert.equal(expired.canApprove, false);
    assert.equal(current.providers.mine("provider")?.outputs.find(o => o.asset === "USDT")?.reserved, "0");
    assert.equal(current.adapter.sends, 0);
  } finally {
    current.store.db.close();
  }
});
test("committed inventory and paid asset receipts survive a real SQLite restart without duplicate sends", async (t) => {
  const path = temporaryStorePath(t),
    f = fixture(t, true, path),
    q = await quote(f),
    p = f.settlement.create("buyer", { quote: q.id });
  for (const actor of ["buyer", "provider"])
    await f.settlement.approve(actor, {
      id: p.id,
      digest: p.digest,
      confirm: true,
    });
  await payAll(f, p.fit.id);
  f.store.db.close();
  const store = new Store(path),
    fiber = new FiberService(store, f.config, f.adapter),
    providers = new Providers(store, f.prices),
    settlement = new ProviderSettlements(
      store,
      providers,
      fiber,
      new Negotiation(store),
    );
  try {
    assert.equal(settlement.get("buyer", p.id).state, "committed");
    assert.equal(providers.quote("buyer", q.id).state, "committed");
    assert(
      (await fiber.snapshot("buyer", p.fit.id)).agreement!.paymentsComplete,
    );
    await settlement.reconcile("buyer", p.id);
    await settlement.reconcile("buyer", p.id);
    assert.equal(providers.quote("buyer", q.id).state, "fulfilled");
    assert.equal(f.adapter.sends, 2);
  } finally {
    store.db.close();
  }
});

test("lost invoice creation replies remain recoverable even after expiry", async (t) => {
  const f = fixture(t),
    q = await quote(f),
    p = f.settlement.create("buyer", { quote: q.id });
  for (const actor of ["buyer", "provider"])
    await f.settlement.approve(actor, {
      id: p.id,
      digest: p.digest,
      confirm: true,
    });
  const leg = (await f.fiber.snapshot("buyer", p.fit.id)).agreement!.legs.find(
    (l) => l.kind === "payout",
  )!;
  f.adapter.lostInvoice = true;
  await assert.rejects(() => f.fiber.prepare(leg.to, p.fit.id, leg.id));
  const old = [...f.adapter.invoices.values()][0];
  old.invoice.data.timestamp = "0x1";
  old.status = "Expired";
  await f.fiber.prepare(leg.to, p.fit.id, leg.id);
  const recovered = (
    await f.fiber.snapshot(leg.to, p.fit.id)
  ).agreement!.legs.find((l) => l.id === leg.id)!;
  assert.equal(recovered.state, "expired");
  assert(recovered.canRenew);
  await f.fiber.renew(leg.to, p.fit.id, leg.id, recovered.hash!);
  assert.equal(f.adapter.invoices.size, 2);
  assert.equal(f.adapter.sends, 0);
});

test("configured token aliases cannot become barter and remain reserved when configuration disappears", async (t) => {
  const extra = {
    ...token,
    symbol: "RUSD",
    label: "Synthetic RUSD fixture",
    typeScript: { ...token.typeScript, args: "0x" + "55".repeat(32) },
  };
  const f = fixture(t, true, ":memory:", [extra]),
    room = f.store.createRoom("Token aliases").id;
  for (const resource of ["RUSD", "ＲＵＳＤ", "rusd"])
    assert.throws(
      () =>
        f.store.publish("buyer", {
          room,
          name: "Alias",
          give: [{ resource, quantity: 1000000 }],
          need: [{ resource: "book", quantity: 1 }],
        }),
      /configured exact/,
    );
  new FiberService(f.store, null, f.adapter);
  assert(f.store.isMonetary("RUSD"));
  assert.throws(
    () =>
      f.store.publish("buyer", {
        room,
        name: "Unavailable alias",
        give: [{ resource: "RUSD", quantity: 1000000 }],
        need: [{ resource: "book", quantity: 1 }],
      }),
    /configured exact/,
  );
});

test("personal currency reservation releases capacity after cancellation and reconciles a finished run once",async t=>{
  const f=fixture(t,true,":memory:",[],true);
  for(const end of ["cancelled","complete"]){
    const q=await quote(f),p=f.settlement.create("buyer",{quote:q.id});
    assert.ok(p.fit.checkout);
    for(const actor of ["buyer","provider"])await f.settlement.approve(actor,{id:p.id,digest:p.digest,confirm:true});
    await f.settlement.syncPersonalInventory();assert.equal(f.providers.quote("buyer",q.id).state,"committed");
    // The separate settlement tests exercise the real transition. This fixture isolates its inventory consequence.
    f.store.db.prepare("INSERT INTO checkout_runs VALUES(?,?)").run(p.fit.id,end);
    await f.settlement.syncPersonalInventory();await f.settlement.syncPersonalInventory();
    assert.equal(f.providers.quote("buyer",q.id).state,end==="complete"?"fulfilled":"cancelled");
    assert.equal(f.adapter.sends,0);
  }
});
