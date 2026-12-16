// Local UI contracts only. Never connects to a hosted service or sends funds.
const { chromium } = await import(process.env.IF_PLAYWRIGHT_MODULE || "playwright");
import { createServer } from "vite";
import { resolve } from "node:path";
import { mkdirSync, realpathSync } from "node:fs";
import assert from "node:assert/strict";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";
const phase = process.argv[2] || "after";
const root = resolve(process.argv[3] || ".");
const out = resolve("scratch/captures/" + phase);
mkdirSync(out, { recursive: true });
const server = await createServer({
  root,
  cacheDir: resolve("scratch/vite-" + phase),
  server: {
    host: "127.0.0.1",
    port: 4826,
    strictPort: true,
    hmr: false,
    watch: null,
    fs: { allow: [root, resolve("scratch"), realpathSync(resolve("node_modules"))] },
  },
  logLevel: "error",
  plugins: [
    {
      name: "isolated-fixture",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/browser-fiber.ts"))
          return `export const openWallet=async()=>({balances:async()=>({channels:window.testNetwork.channels}),onchainBalance:async a=>a.symbol==="CKB"?"183.99997792":"99.999998",checkout:()=>({nodeId:"node-1"}),peerConnected:async()=>true,address:"ckt1...example",nodeId:"node-1",stop:async()=>{},capacity:{preview:async()=>({requests:[],needs:[],lines:[]})}});export const units=()=>0n;`;
        if (id.endsWith("/payment-wallet-setup.ts"))
          return "export const preparePaymentWallet=async()=>{};";
        if (id.endsWith("/wallet-vault.ts"))
          return 'export const walletMode=async()=>"device";export const walletRecord=async()=>null;export const saveWalletRecord=async()=>{};export const walletKeys=async()=>{};';
      },
    },
  ],
});
await server.listen();
const base = "http://127.0.0.1:4826";
const ckb = {
  symbol: "CKB",
  label: "CKB",
  resource: "ckb",
  decimals: 8,
  typeScript: null,
  network: "CKB testnet",
};
const btc = {
  symbol: "CWBTC",
  label: "Testnet cWBTC",
  resource: "cwbtc",
  decimals: 8,
  typeScript: cwbtcTypeScript,
  network: "CKB testnet",
};
const network = {
  actor: "isolated-test",
  assets: [ckb, btc],
  peer: { pubkey: "peer-1" },
  channels: [ckb, btc].map((a, i) => ({
    channel_id: "0x" + String(i + 1).repeat(64),
    pubkey: "peer-1",
    funding_udt_type_script: a.typeScript,
    state: { state_name: "ChannelReady" },
    enabled: true,
    local_balance: i ? "0x64" : "0x90eedd500",
    remote_balance: i ? "0x5" : "0x47868c00",
    offered_tlc_balance: "0x0",
    received_tlc_balance: "0x0",
  })),
};
const q = (a, n) => ({ asset: a, amount: String(n) });
const terms = {
  customerSends: q(ckb, 300000000),
  providerReceives: q(ckb, 200000000),
  providerSends: q(btc, 5),
  customerReceives: q(btc, 5),
  fee: q(ckb, 100000000),
};
const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [],
  writes = [];
try {
  for (const w of [390, 1366, 320]) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: w === 1366 ? 880 : 844 },
      reducedMotion: "reduce",
      timezoneId: "Africa/Lagos",
    });
    await ctx.addInitScript((n) => {
      window.testNetwork = n;
      window.WebSocket = class {
        addEventListener() {}
        close() {}
      };
    }, network);
    const pg = await ctx.newPage();
    await pg.clock.setFixedTime(new Date("2026-12-16T13:20:00Z"));
    pg.setDefaultTimeout(8500);
    pg.on("pageerror", (e) => {
      errors.push(e.message);
      console.log("PAGE ERROR", e.message);
    });
    pg.on("console", (m) => {
      if (m.type() === "error") console.log(m.text().slice(0, 160));
    });
    let scene = "";
    let complete = false;
    let variant = "";
    await pg.route("**/*", async (r) => {
      const url = new URL(r.request().url());
      if (url.origin !== base) return r.abort();
      if (!url.pathname.startsWith("/api/")) return r.continue();
      const key = url.pathname.slice(5);
      if (r.request().method() !== "GET") writes.push(key);
      const when = "2026-12-16T13:41:00.000Z";
      const receipt = {
        id: "example",
        hash: "0x" + "1".repeat(64),
        source: "currency-order",
        kind: "payout",
        counterparty: "Market exchange",
        direction: "received",
        asset: ckb,
        amount: 200000000,
        verifiedAt: when,
      };
      const order = {
        id: "example",
        role: complete ? "provider" : "customer",
        terms,
        status: complete ? "complete" : "funding",
        pricing: "market",
        approved: true,
        canApprove: false,
        canCancel: !complete,
        configured: true,
        minimumReceived: "4",
        rateStatus: "ready",
        providerFeeCapBps: 100,
        acceptedAt: complete ? when : null,
        expiresAt: "2026-12-16T13:41:00Z",
        requirements: [],
        receipts: complete
          ? [
              { ...receipt, role: "provider" },
              { ...receipt, role: "customer", ...q(btc, 5), hash: "0x" + "2".repeat(64) },
            ]
          : [],
      };
      const fit = {
        id: "wallet:sample",
        current: variant !== "offline",
        configured: true,
        completed: complete,
        confirmed: complete,
        participants: 2,
        confirmations: complete ? 2 : 0,
        payoutsComplete: complete,
        holdsReady: !variant || variant === "receive",
        state: complete ? "complete" : "active",
        legs: ["protocol-fee", "payout"].map((kind, i) => ({
          key: kind,
          kind,
          payer: variant !== "receive",
          recipient: variant === "receive" && !!i,
          from: "Phone",
          to: i ? "Kora ticket" : "I’m In If treasury",
          asset: ckb,
          amount: 100000000,
          state: complete ? (i ? "proven" : "paid") : i ? "open" : "held",
          hash: "0x" + String(i + 1).repeat(64),
          invoice: "test-only",
          payable: !!i && !complete && !variant,
          disclosed: false,
          verifiedAt: complete ? when : undefined,
        })),
      };
      let json =
        key === "session" || key === "checkout/network"
          ? network
          : key === "checkout/history"
            ? { items: [receipt], pageSize: 10 }
            : key === "currency-orders/order"
              ? order
              : key === "checkout"
                ? fit
                : { items: [], count: 0, actions: [] };
      return r.fulfill({ json });
    });
    for (scene of ["order-active", "order-receipt", "ticket-active", "ticket-receipt"]) {
      complete = scene.endsWith("receipt");
      const ticket = scene.startsWith("ticket");
      await pg.goto(base + "/wallet?" + (ticket ? "fit=wallet%3Asample" : "order=example"));
      await pg.locator(".wallet-history").waitFor();
      await pg.evaluate(() => document.fonts.ready);
      await pg.waitForTimeout(300);
      const shot = async (suffix) => {
        const overflow = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert(!overflow, scene + " overflow: " + overflow);
        if (w !== 320) await pg.screenshot({ path: out + "/" + scene + suffix + "-" + w + ".png" });
      };
      if (phase === "before") {
        if (ticket) {
          await pg.locator(".wallet-payment-sheet[open]").waitFor();
          if (complete) await pg.keyboard.press("Escape");
        } else await pg.locator(".held-order").waitFor();
        await shot("");
        if (!complete) {
          if (ticket) await pg.keyboard.press("Escape");
          await shot("-collapsed");
        }
      } else {
        const dialog = pg.locator("dialog.wallet-payment-sheet[open]");
        const dock = pg.locator(".payment-activity");
        if (!complete) {
          await dialog.waitFor();
          await shot("");
          await pg.keyboard.press("Escape");
          await dock.waitFor();
          await shot("-collapsed");
        } else {
          await dock.waitFor();
          await shot("");
        }
        await dock.locator("button").first().click();
        await dialog.waitFor();
        await pg.waitForTimeout(120);
        assert(
          await dialog.evaluate(
            (d) =>
              Math.abs(d.getBoundingClientRect().left + d.offsetWidth / 2 - innerWidth / 2) < 2 &&
              Math.abs(d.getBoundingClientRect().top + d.offsetHeight / 2 - innerHeight / 2) < 2,
          ),
        );
        const overflow = await dialog.evaluate((d) =>
          [...d.querySelectorAll("*")]
            .filter(
              (e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2 && !e.matches("code,.sr-only"),
            )
            .map((e) => [e.className, e.scrollWidth - e.clientWidth]),
        );
        assert.deepEqual(overflow, []);
        if (complete) await shot("-open");
        if (ticket && !complete) {
          await dialog.getByRole("button", { name: "Review payment", exact: true }).click();
          await pg.getByRole("dialog", { name: "Review payment" }).waitFor();
          await pg.keyboard.press("Escape");
          await pg.getByRole("dialog", { name: "Review payment" }).waitFor({ state: "hidden" });
          await dialog.waitFor();
        }
        await pg.keyboard.press("Escape");
        await dock.waitFor();
        assert(
          await dock
            .locator("button")
            .first()
            .evaluate((e) => e === document.activeElement),
        );
        if (!complete && w === 390) {
          complete = true;
          await dock.getByText("Exchange complete", { exact: true }).waitFor({ timeout: 11000 });
          assert((await dialog.count()) === 0);
        }
        if (complete) {
          await dock.locator("button").last().click();
          await dock.waitFor({ state: "detached" });
          assert(!new URL(pg.url()).searchParams.has(ticket ? "fit" : "order"));
          await pg.locator(".wallet-history").waitFor();
          if (!ticket) {
            await pg.locator(".wallet-history-list a").first().click();
            await dialog.waitFor();
            await dialog.getByText("Order details and receipts").click();
            await dialog.getByText("Order reference").waitFor();
          }
        }
      }
      console.log(phase, w, scene, "ok");
    }
    if (w === 390 && phase !== "before") {
      complete = false;
      for (const [mode, expected] of [
        ["other", "Waiting for other reservations"],
        ["offline", "Payment status unavailable"],
        ["receive", "Waiting for payment"],
      ]) {
        variant = mode;
        await pg.goto(base + "/wallet?fit=wallet%3Asample&case=" + mode);
        await pg.locator("dialog.wallet-payment-sheet[open]").waitFor();
        await pg.keyboard.press("Escape");
        await pg.locator(".payment-activity").getByText(expected, { exact: true }).waitFor();
      }
    }
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(writes, []);
} finally {
  await browser.close();
  await server.close();
}
