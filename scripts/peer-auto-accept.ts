import { execFile } from "node:child_process";
import { mkdir, open, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

type Slot = "buyer" | "seller";
type Policy = { expiresAt: number; buyer: string; seller: string };
type Submit = (args: string[]) => Promise<unknown>;
type Request = Parameters<typeof import("./peer-liquidity.ts").pendingRequests>[0][number];
type Wallet = import("../src/payments/rpc.ts").Wallet;
type Asset = import("../src/payments/assets.ts").FiberAsset;

const child = promisify(execFile);
const roles = ["buyer", "seller"] as const;
const contributionCkb = { buyer: "100", seller: "101" } as const;
const publicKey = /^(02|03)[a-f0-9]{64}$/;
const fileName = "peer-auto-accept.json";
const ledgerName = "peer-auto-accept";
const minimumSpendable = 11_00000000n;

export function parsePilotPolicy(value: unknown, now = Date.now()): Policy {
  if (!value || typeof value !== "object") throw Error("Invalid peer policy.");
  const { network, expiresAt, buyer, seller } = value as Record<string, unknown>;
  const expires = typeof expiresAt === "string" ? Date.parse(expiresAt) : NaN;
  if (network !== "CKB testnet" || !Number.isFinite(expires) || expires > now + 24 * 60 * 60 * 1000 ||
      typeof buyer !== "string" || typeof seller !== "string" ||
      !publicKey.test(buyer) || !publicKey.test(seller) || buyer === seller)
    throw Error("Provide two distinct testnet node keys and an expiry within 24 hours.");
  return { expiresAt: expires, buyer, seller };
}

async function createRecord(path: string, record: object) {
  const file = await open(path, "wx", 0o600);
  try {
    await file.writeFile(JSON.stringify(record) + "\n");
    await file.sync();
  } finally {
    await file.close();
  }
}

// Resolve from the app root so the same reviewed file can run in the existing
// hosted container during a bounded pilot, before a regular deployment.
const appModule = (file: string) => pathToFileURL(resolve(file)).href;

export async function processPilotRequests(
  dataDir: string, policy: Policy, rows: Request[], assets: Asset[], treasury: Wallet,
  submit: Submit, now = Date.now(),
) {
  if (policy.expiresAt <= now) return [];
  const { pendingRequests, reviewRequest } = await import(appModule("scripts/peer-liquidity.ts")) as typeof import("./peer-liquidity.ts");
  const { normalizePubkey } = await import(appModule("src/payments/rpc.ts")) as typeof import("../src/payments/rpc.ts");
  const pending = pendingRequests(rows);
  const outcomes: Array<{ role: Slot; state: "submitted" | "needs-review" }> = [];
  const ledger = resolve(dataDir, ledgerName);
  for (const role of roles) {
    if (Date.now() >= policy.expiresAt) break;
    const candidates = pending.filter(row =>
      normalizePubkey(row.pubkey) === policy[role] && row.funding_udt_type_script === null &&
      BigInt(row.remote_balance) >= minimumSpendable,
    );
    if (candidates.length !== 1) continue;
    const { plan, digest } = reviewRequest(
      pending, assets, treasury, candidates[0].channel_id, policy[role], "CKB", contributionCkb[role],
    );
    await mkdir(ledger, { recursive: true, mode: 0o700 });
    const intent = resolve(ledger, role + ".intent.json");
    try {
      // Fixed slots keep the 201 CKB contribution ceiling even across policy
      // replacement, concurrent workers, and a lost acceptance reply.
      await createRecord(intent, { plan, digest, startedAt: new Date().toISOString() });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw error;
    }
    try {
      await submit([plan.channel, plan.customerNode, "CKB", plan.peerContribution, digest]);
      await createRecord(resolve(ledger, role + ".submitted.json"), { digest });
      outcomes.push({ role, state: "submitted" });
    } catch {
      outcomes.push({ role, state: "needs-review" });
    }
  }
  return outcomes;
}

export async function inspectPilot(dataDir: string, configPath: string, execute: boolean) {
  let raw: string;
  try {
    raw = await readFile(resolve(dataDir, fileName), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const policy = parsePilotPolicy(JSON.parse(raw));
  if (policy.expiresAt <= Date.now()) return [];
  const { readFiberConfig } = await import(appModule("src/payments/service.ts")) as typeof import("../src/payments/service.ts");
  const { assetRegistry } = await import(appModule("src/payments/assets.ts")) as typeof import("../src/payments/assets.ts");
  const { liveFiber, rpc } = await import(appModule("src/payments/rpc.ts")) as typeof import("../src/payments/rpc.ts");
  const { pendingRequests } = await import(appModule("scripts/peer-liquidity.ts")) as typeof import("./peer-liquidity.ts");
  const config = readFiberConfig(configPath);
  if (!config) throw Error("Use the hosted testnet configuration.");
  const treasury = config.wallets.find(wallet => wallet.id === config.protocolWallet)!;
  await liveFiber.check(treasury);
  const { channels } = await rpc<{ channels: Request[] }>(treasury, "list_channels", [{ only_pending: true }]);
  if (!execute) {
    return pendingRequests(channels).filter(row => roles.some(role => row.pubkey === policy[role]))
      .map(row => ({ role: row.pubkey === policy.buyer ? "buyer" : "seller", channel: row.channel_id, liquidCkb: row.funding_udt_type_script === null && BigInt(row.remote_balance) >= minimumSpendable }));
  }
  return processPilotRequests(dataDir, policy, channels, assetRegistry(config.assets), treasury,
    (args) => child(process.execPath, ["scripts/peer-liquidity.ts", "accept", ...args], {
      timeout: 45_000, maxBuffer: 16_000,
    }),
  );
}

export function startPilotPeerAcceptance(dataDir: string, configPath: string) {
  let running = false;
  return setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const events = await inspectPilot(dataDir, configPath, true);
      for (const event of events) console.info("[Fiber pilot]", event);
    } catch {
      console.error("Fiber pilot channel acceptance unavailable. Inspect the private policy and channel records.");
    } finally {
      running = false;
    }
  }, 5_000).unref();
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const command = process.argv[2] ?? "check";
  if (!["check", "once"].includes(command) || process.argv.length > 3 ||
      !process.env.IF_DATA_DIR || !process.env.FIBER_CONFIG) {
    console.error("Use check or once with the existing hosted testnet configuration.");
    process.exitCode = 1;
  } else {
    try {
      console.log(JSON.stringify(await inspectPilot(process.env.IF_DATA_DIR, process.env.FIBER_CONFIG, command === "once")));
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Unable to inspect the pilot.");
      process.exitCode = 1;
    }
  }
}
