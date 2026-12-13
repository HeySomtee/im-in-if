import { createHash } from "node:crypto";
import { open, readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  assetRegistry,
  scriptBytes,
  type FiberAsset,
  type TypeScript,
} from "../src/payments/assets.ts";
import {
  liveFiber,
  normalizePubkey,
  rpc,
  type Wallet,
} from "../src/payments/rpc.ts";
import { readFiberConfig } from "../src/payments/service.ts";
import { baseUnits, humanUnits } from "../src/market/units.ts";

type Request = {
  channel_id: string;
  pubkey: string;
  state: { state_name: string; state_flags?: string };
  is_acceptor: boolean;
  enabled: boolean;
  channel_outpoint: unknown;
  funding_udt_type_script: TypeScript | null;
  local_balance: string;
  remote_balance: string;
};
const usage = `Run on the private testnet service:
  node scripts/peer-liquidity.ts list
  node scripts/peer-liquidity.ts observe
  node scripts/peer-liquidity.ts review <temporary-channel-id> <customer-node-pubkey> <asset-symbol> <peer-contribution>
  node scripts/peer-liquidity.ts accept <temporary-channel-id> <customer-node-pubkey> <asset-symbol> <peer-contribution> <review-digest>
Amounts are human units of the exact channel asset. The peer contribution supplies receiving liquidity to the customer.
Accepting also commits on-chain cell reserves and can incur CKB network fees. Use the customer's original channel reference.
After an interrupted acceptance, inspect the saved intent and current node state before taking another action.`;

export function pendingRequests(rows: Request[]) {
  return rows.filter(
    (r) =>
      r.is_acceptor &&
      !r.enabled &&
      r.channel_outpoint == null &&
      r.state.state_name === "NegotiatingFunding" &&
      !r.state.state_flags &&
      BigInt(r.local_balance) === 0n,
  );
}
function assetFor(row: Request, assets: FiberAsset[]) {
  const script = row.funding_udt_type_script;
  return assets.find((a) =>
    !a.typeScript
      ? !script
      : !!script && scriptBytes(a.typeScript) === scriptBytes(script),
  );
}
function describe(row: Request, asset: FiberAsset) {
  return {
    channel: row.channel_id,
    customerNode: normalizePubkey(row.pubkey),
    asset: asset.symbol,
    typeScript: asset.typeScript,
    customerChannelBalance: humanUnits(
      BigInt(row.remote_balance).toString(),
      asset.decimals,
    ),
  };
}
export function reviewRequest(
  rows: Request[],
  assets: FiberAsset[],
  treasury: Wallet,
  id: string,
  customer: string,
  symbol: string,
  amount: string,
) {
  if (
    !/^0x[0-9a-f]{64}$/.test(id) ||
    !/^(02|03)[0-9a-f]{64}$/.test(normalizePubkey(customer))
  )
    throw Error(
      "Provide the original channel ID and customer node public key.",
    );
  const row = pendingRequests(rows).find(
    (r) =>
      r.channel_id === id &&
      normalizePubkey(r.pubkey) === normalizePubkey(customer),
  );
  if (!row)
    throw Error(
      "The original customer and channel are not awaiting acceptance.",
    );
  const asset = assetFor(row, assets);
  if (!asset || asset.symbol !== symbol)
    throw Error("The approved token does not match the request.");
  const units = baseUnits(amount, asset.decimals, true);
  const plan = {
    network: "CKB testnet",
    treasury: normalizePubkey(treasury.pubkey),
    ...describe(row, asset),
    peerContribution: humanUnits(units, asset.decimals),
    peerContributionBaseUnits: units,
    forwardingFeeMillionths: 0,
  };
  const digest = createHash("sha256")
    .update(JSON.stringify(plan))
    .digest("hex");
  return { plan, digest };
}
async function record(path: string, value: unknown) {
  const fd = await open(path, "wx", 0o600);
  try {
    await fd.writeFile(JSON.stringify(value, null, 2));
    await fd.sync();
  } finally {
    await fd.close();
  }
}
async function main(args: string[]) {
  const [cmd = "list", id, customer, symbol, amount, approved] = args;
  if (cmd === "--help" || cmd === "help") {
    console.log(usage);
    return;
  }
  if (!(
    ((cmd === "list" || cmd === "observe") && args.length <= 1) ||
    (cmd === "review" && args.length === 5) ||
    (cmd === "accept" && args.length === 6)
  ))
    throw Error(usage);
  const cfg =
    process.env.FIBER_CONFIG && readFiberConfig(process.env.FIBER_CONFIG);
  if (!cfg) throw Error("Use the service's private FIBER_CONFIG.");
  const treasury = cfg.wallets.find((w) => w.id === cfg.protocolWallet)!;
  await liveFiber.check(treasury);
  const assets = assetRegistry(cfg.assets);
  if (cmd === "observe") {
    // Read-only private event feed. Funding always uses the separate explicit acceptance command.
    let previous = "";
    for (;;) {
      await liveFiber.check(treasury);
      const rows = (
        await rpc<{ channels: Request[] }>(treasury, "list_channels", [
          { only_pending: true },
        ])
      ).channels;
      const events = JSON.stringify(
        pendingRequests(rows).map((r) => {
          const a = assetFor(r, assets);
          return a
            ? describe(r, a)
            : { channel: r.channel_id, unsupportedAsset: true };
        }),
      );
      if (events !== previous) {
        console.log(new Date().toISOString() + " Pending requests " + events);
        previous = events;
      }
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
  const response = await rpc<{ channels: Request[] }>(
    treasury,
    "list_channels",
    [{ only_pending: true }],
  );
  if (cmd === "list") {
    console.log(
      JSON.stringify(
        pendingRequests(response.channels).map((r) => {
          const asset = assetFor(r, assets);
          return asset
            ? describe(r, asset)
            : { channel: r.channel_id, unsupportedAsset: true };
        }),
        null,
        2,
      ),
    );
    return;
  }
  const { plan, digest } = reviewRequest(
    response.channels,
    assets,
    treasury,
    id,
    customer,
    symbol,
    amount,
  );
  if (cmd === "review") {
    console.log(JSON.stringify({ plan, digest }, null, 2));
    console.log(
      "Cell reserves and on-chain fees are additional. Treasury funds move only when the operator accepts.",
    );
    return;
  }
  if (approved !== digest)
    throw Error("The confirmation must match the exact review digest.");
  if (!process.env.IF_DATA_DIR)
    throw Error("Set IF_DATA_DIR to the persistent service data directory.");
  const dir = resolve(process.env.IF_DATA_DIR, "peer-liquidity");
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const path = resolve(dir, id + ".intent.json");
  try {
    await record(path, {
      plan,
      digest,
      authorizedAt: new Date().toISOString(),
    });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    const saved = JSON.parse(await readFile(path, "utf8"));
    throw Error(
      "An earlier acceptance already exists for this channel (" +
        saved.digest +
        "). Check the original receipt and pending channels.",
    );
  }
  const result = await rpc<{ channel_id: string }>(treasury, "accept_channel", [
    {
      temporary_channel_id: id,
      funding_amount:
        "0x" + BigInt(plan.peerContributionBaseUnits).toString(16),
      tlc_fee_proportional_millionths: "0x0",
    },
  ]);
  await record(resolve(dir, id + ".accepted.json"), {
    digest,
    channel: result.channel_id,
    acceptedAt: new Date().toISOString(),
  });
  console.log(
    "Accepted channel " +
      result.channel_id +
      ". Check ChannelReady before reporting liquidity.",
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(
      e instanceof Error ? e.message : "Unable to inspect the peer.",
    );
    process.exitCode = 1;
  });
}
