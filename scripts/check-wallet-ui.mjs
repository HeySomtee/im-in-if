// Run against an isolated --dev server. Fixture provider, fresh browser profile, zero spends.
// Set IF_PLAYWRIGHT_MODULE to an installed Playwright module path when it is not a project dependency.
const { chromium } = await import(
  process.env.IF_PLAYWRIGHT_MODULE || "playwright"
);
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, existsSync, writeFileSync, copyFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { ccc } from "@ckb-ccc/ccc";
const origin = process.env.IF_WALLET_CHECK_URL || "http://127.0.0.1:4317";
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname))
  throw Error("Use an isolated local server.");
mkdirSync("scratch/wallet-ux-check", { recursive: true });
const addr = await new ccc.SignerCkbPrivateKey(
  new ccc.ClientPublicTestnet(),
  "0x" + "12".repeat(32),
).getRecommendedAddress();
const addr2 = await new ccc.SignerCkbPrivateKey(
  new ccc.ClientPublicTestnet(),
  "0x" + "13".repeat(32),
).getRecommendedAddress();
const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({
  viewport: { width: 1366, height: 900 },
  permissions: ["clipboard-read", "clipboard-write"],
  reducedMotion: "reduce",
});
const page = await context.newPage(),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shots = [];
const runDir = mkdtempSync(resolve("scratch/wallet-ux-check/run-"));
async function shot(name) {
  const original = resolve(runDir, name + ".png");
  await page.screenshot({ path: original, fullPage: true });
  const stamp = new Date()
    .toLocaleString("sv-SE", { timeZone: "Africa/Lagos" })
    .replace(/[-:]/g, "")
    .replace(" ", "-");
  let copy;
  do { copy = resolve(
    runDir + "/" +
      name +
      "-" +
      stamp +
      "-" +
      randomBytes(3).toString("hex") +
      ".png",
  );
  } while (existsSync(copy));
  copyFileSync(original, copy, 1);
  shots.push(copy);
}
try {
  await context.addInitScript(
    ({ addr, addr2 }) => {
      const listeners = new Map();
      window.walletFixture = {
        addr,
        addr2,
        network: "nervos_testnet",
        calls: 0,
      };
      window.utxoGlobal = {
        ckbSigner: {
          connect: async () => {
            window.walletFixture.calls++;
            sessionStorage.setItem(
              "fixture-connects",
              String(
                Number(sessionStorage.getItem("fixture-connects") || 0) + 1,
              ),
            );
            localStorage.setItem("fixture-authorized", "1");
          },
          isConnected: async () =>
            localStorage.getItem("fixture-authorized") === "1",
          getNetwork: async () => window.walletFixture.network,
          switchNetwork: async (n) => {
            window.walletFixture.network = n;
          },
          getAccount: async () => [window.walletFixture.addr],
          on: (event, fn) => {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event).add(fn);
          },
          removeListener: (event, fn) => listeners.get(event)?.delete(fn),
        },
      };
      window.fixtureChange = (address, network) => {
        if (address) window.walletFixture.addr = address;
        if (network) window.walletFixture.network = network;
        [
          ...(listeners.get(network ? "networkChanged" : "accountsChanged") ||
            []),
        ].forEach((fn) => fn());
      };
    },
    { addr, addr2 },
  );
  await context.route("https://testnet.ckbapp.dev/**", async (route) => {
    const q = route.request().postDataJSON();
    if (q.method === "get_cells_capacity")
      return route.fulfill({
        json: {
          jsonrpc: "2.0",
          id: q.id,
          result: {
            capacity: "0x" + 1903999926580n.toString(16),
            block_hash: "0x" + "00".repeat(32),
            block_number: "0x1",
          },
        },
      });
    await route.continue();
  });
  await page.goto(origin + "/#rooms");
  await page.locator(".fiber-wallet > summary").click();
  await page.getByRole("button", { name: /UTXO Global/ }).click();
  await page
    .locator(".wallet-header-balance")
    .filter({ hasText: "19,039.9992658 CKB" })
    .waitFor({ timeout: 45000 });
  await page.locator(".fiber-wallet > summary").click();
  await page.locator(".wallet-desktop-copy button").focus();
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), addr);
  await page.locator(".fiber-wallet > summary").focus();
  await page.keyboard.press("Enter");
  assert.notEqual(await page.locator(".fiber-wallet").getAttribute("open"), null);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".fiber-wallet").getAttribute("open"), null);
  const session = await page.evaluate(() =>
    fetch("/api/session").then((r) => r.json()),
  );
  await page.reload();
  await page
    .locator(".wallet-header-balance")
    .filter({ hasText: "19,039.9992658 CKB" })
    .waitFor({ timeout: 45000 });
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("fixture-connects")),
    "1",
  );
  assert.equal(
    (await page.evaluate(() => fetch("/api/session").then((r) => r.json())))
      .actor,
    session.actor,
  );
  const mode = await page.evaluate(
    async (actor) =>
      (await import("/src/app/wallet-vault.ts")).walletMode(actor),
    session.actor,
  );
  assert.equal(
    mode,
    "device",
    "new account wallet must be prepared automatically",
  );
  await shot("connected-wallet-desktop");
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    if (
      width <= 760 &&
      (await page.locator(".fiber-wallet").getAttribute("open")) === null
    )
      await page.locator(".fiber-wallet>summary").click();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
    if (width === 390) {
      await page
        .getByRole("button", { name: "Disconnect wallet", exact: true })
        .waitFor();
    }
    if (width === 390) await shot("connected-wallet-phone");
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.evaluate(() => window.fixtureChange(window.walletFixture.addr2));
  await page
    .locator(".wallet-desktop-label")
    .filter({ hasText: addr2.slice(-6) })
    .waitFor();
  await page
    .getByRole("button", { name: "Disconnect wallet", exact: true })
    .click();
  await page.reload();
  await page
    .locator(".fiber-wallet>summary")
    .filter({ hasText: "Connect wallet" })
    .waitFor();
  assert.equal(
    await page.evaluate(() =>
      localStorage.getItem("im-in-if.connected-wallet"),
    ),
    null,
  );
  await page.locator(".fiber-wallet>summary").click();
  await page.getByRole("button", { name: /UTXO Global/ }).click();
  await page.locator(".wallet-header-balance").waitFor();
  await page.evaluate(() => window.fixtureChange(null, "nervos"));
  await page
    .locator(".fiber-wallet>summary")
    .filter({ hasText: "Connect wallet" })
    .waitFor();

  // Actual IndexedDB + WebCrypto: race safety, no legacy overwrite, actor isolation, backup roundtrip.
  const vaultResult = await page.evaluate(async () => {
    const v = await import("/src/app/wallet-vault.ts");
    const id = "qa-race-" + crypto.randomUUID();
    await Promise.all(Array.from({ length: 8 }, () => v.provisionWallet(id)));
    const first = await v.walletKeys(id, "", false, () => {
      throw Error("not creating");
    });
    await v.provisionWallet(id);
    const again = await v.walletKeys(id, "", false, () => {
      throw Error("not creating");
    });
    if (String(first) !== String(again)) throw Error("identity replaced");
    const record = await v.walletRecord("identity/" + id);
    if (record.key.extractable) throw Error("wrapping key extractable");
    const other = id + "-other";
    await v.provisionWallet(other);
    if (String(await v.onchainKey(other, "")) === String(first.slice(32)))
      throw Error("actor reused");
    const pass = "test-only-recovery-password";
    const backup = await v.exportDepositKey(id, pass);
    const recovered = await v.recoverDepositKey(
      new File([backup], "recovery.json"),
      pass,
    );
    if (String(recovered) !== String(first.slice(32)))
      throw Error("backup changed deposit identity");
    let refused = false;
    try {
      await v.recoverDepositKey(
        new File([backup], "recovery.json"),
        "wrong-password",
      );
    } catch {
      refused = true;
    }
    if (!refused) throw Error("wrong backup password accepted");
    const legacy = id + "-legacy";
    await v.walletKeys(legacy, pass, true, () =>
      crypto.getRandomValues(new Uint8Array(32)),
    );
    const before = await v.walletRecord("identity/" + legacy);
    await v.provisionWallet(legacy);
    if ((await v.walletMode(legacy)) !== "passphrase")
      throw Error("legacy replaced");
    const after = await v.walletRecord("identity/" + legacy);
    if (
      String(new Uint8Array(before.sealed)) !==
      String(new Uint8Array(after.sealed))
    )
      throw Error("legacy changed");
    await v.walletKeys(legacy, pass, false, () => {
      throw Error("not creating");
    });
    let legacyRefused = false;
    try {
      await v.onchainKey(legacy, "wrong-password");
    } catch {
      legacyRefused = true;
    }
    if (!legacyRefused) throw Error("legacy password bypass");
    // Actor binding must reject copying another actor's envelope.
    await v.saveWalletRecord("identity/" + id + "-tampered", record);
    let bound = false;
    try {
      await v.onchainKey(id + "-tampered", "");
    } catch {
      bound = true;
    }
    if (!bound) throw Error("actor binding missing");
    return {
      race: true,
      nonextractable: true,
      legacy: true,
      backup: true,
      wrongPasswordRejected: true,
      actorBinding: true,
    };
  });
  const preAddress = await page.evaluate(
    async (actor) =>
      (await import("/src/app/wallet-vault.ts")).walletRecord(
        "address/" + actor,
      ),
    session.actor,
  );
  await page.goto(origin + "/wallet");
  await page
    .getByRole("button", { name: "Close wallet", exact: true })
    .waitFor({ timeout: 120000 });
  async function readReceivingAddress() {
    await page.getByRole("button", { name: "Receive on-chain", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Receive on-chain", exact: true });
    const address = await dialog.locator("code").innerText();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    return address;
  }
  const nodeAddress = await readReceivingAddress();
  assert.equal(
    preAddress,
    nodeAddress,
    "automatically prepared address must match actual Fiber node",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("automatic-in-app-wallet-phone");
  await page.getByRole("button", { name: "Close wallet", exact: true }).click();
  await page
    .getByRole("button", { name: "Open wallet", exact: true })
    .waitFor();
  await page.reload();
  await page
    .getByRole("button", { name: "Close wallet", exact: true })
    .waitFor({ timeout: 120000 });
  assert.equal(
    await readReceivingAddress(),
    nodeAddress,
  );

  await page.getByRole("button", { name: "Close wallet", exact: true }).click();
  await page.goto(origin + "/fund-wallet?mode=backup");
  await page.getByLabel("Recovery-file password").waitFor();
  await page
    .getByLabel("Recovery-file password")
    .fill("browser-recovery-password");
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download encrypted deposit key" })
    .click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /im-in-if-testnet-deposit/);
  await page.goto(origin + "/fund-wallet?mode=withdraw");
  await page.getByRole("button", { name: "Continue to withdrawal" }).waitFor();
  assert.equal(
    await page.getByLabel("Wallet passphrase", { exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "Continue to withdrawal" }).click();
  await page.getByRole("button", { name: "Review transfer" }).waitFor();
  assert.equal(errors.length, 0, errors.join("\n"));
  writeFileSync(
    "scratch/wallet-ux-check/result.json",
    JSON.stringify(
      {
        walletRestoredWithoutPrompt: true,
        sessionPersisted: true,
        copyFullAddress: true,
        disconnectedStaysDisconnected: true,
        accountChanges: true,
        wrongNetworkCleared: true,
        automaticWallet: true,
        addressMatchedFiber: true,
        refreshSameWallet: true,
        vaultResult,
        shots,
        errors,
        payments: 0,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify({ passed: true, shots, errors, payments: 0 }));
} finally {
  await browser.close();
}
