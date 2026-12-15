import { readFile } from "node:fs/promises";
import { ccc } from "@ckb-ccc/ccc";
import { channelReserve, ckbScript, onchainUnits } from "../app/wallet-asset-balance.ts";
import type { TypeScript } from "../payments/assets.ts";
import { liveFiber, normalizePubkey, rpc, type Wallet } from "../payments/rpc.ts";
import { CapacityOperator, parseCapacityPolicy, type Pending } from "./capacity-operator.ts";
import type { CapacityRequests } from "./capacity-requests.ts";

/** Include token-bearing cells in the maximum CKB exposure. Funding fees are paid in CKB. */
export async function hotWalletExposure(client: ccc.Client, lock: ccc.Script) {
  let total = 0n;
  let cursor: string | undefined;
  const seen = new Set<string>();
  for (let pageIndex = 0; pageIndex < 100; pageIndex++) {
    const page = await client.findCellsPaged(
      { script: lock, scriptType: "lock", scriptSearchMode: "exact", withData: false },
      "asc",
      100,
      cursor,
    );
    for (const cell of page.cells) {
      if (!cell.cellOutput.lock.eq(lock)) throw Error("The indexer returned another funding lock.");
      total += cell.cellOutput.capacity;
    }
    if (page.cells.length < 100) return total;
    if (!page.lastCursor || seen.has(page.lastCursor)) break;
    seen.add(page.lastCursor);
    cursor = page.lastCursor;
  }
  throw Error("The complete dedicated wallet exposure could not be verified.");
}

export function startCapacityOperator(
  service: CapacityRequests,
  peer?: Wallet,
  path = process.env.IF_CAPACITY_POLICY_FILE,
) {
  if (!peer) return () => {};
  const client = new ccc.ClientPublicTestnet();
  const operator = new CapacityOperator(service, {
    async inspect(node, asset) {
      await liveFiber.check(peer);
      const [info, open, pending, connected] = await Promise.all([
        rpc<{ default_funding_lock_script: TypeScript }>(peer, "node_info"),
        rpc<{ channels: Pending[] }>(peer, "list_channels", [{ pubkey: node }]),
        rpc<{ channels: Pending[] }>(peer, "list_channels", [{ pubkey: node, only_pending: true }]),
        liveFiber.isPeerConnected!(peer, node),
      ]);
      const lock = ckbScript(info.default_funding_lock_script);
      const channels = new Map([...open.channels, ...pending.channels].map((c) => [c.channel_id, c]));
      const [hotWalletCkb, hotWalletToken] = await Promise.all([
        hotWalletExposure(client, lock),
        asset.typeScript ? onchainUnits(client, lock, asset.typeScript) : undefined,
      ]);
      return {
        channels: [...channels.values()],
        connected,
        reserve: channelReserve(lock, asset.typeScript),
        hotWalletCkb,
        hotWalletToken,
      };
    },
    async accept(reference, contribution) {
      await liveFiber.check(peer);
      return (
        await rpc<{ channel_id: string }>(peer, "accept_channel", [
          {
            temporary_channel_id: reference,
            funding_amount: "0x" + contribution.toString(16),
            tlc_fee_proportional_millionths: "0x0",
          },
        ])
      ).channel_id;
    },
  });
  let active = false;
  let stopped = false;
  let lastNotice = "";
  let cursor = "";
  function notice(message: string) {
    if (message !== lastNotice) console.warn("Capacity operator. " + message);
    lastNotice = message;
  }
  async function tick() {
    if (active || stopped) return;
    active = true;
    try {
      const opening = service.store.db
        .prepare(
          "SELECT id FROM capacity_requests WHERE state IN ('starting','accepting','opening','peer-review') AND id>? ORDER BY id LIMIT 100",
        )
        .all(cursor);
      cursor = opening.length === 100 ? String(opening[opening.length - 1].id) : "";
      for (const item of opening) {
        try {
          const row = service.get(String(item.id));
          if (row.state === "starting") await service.discover(row);
          else await service.reconcileEvidence(row);
        } catch {
          notice("Check the private peer connection for request " + item.id + ".");
        }
      }
      if (!path) return;
      const rows = operator.pending();
      for (const row of rows) {
        if (stopped) break;
        // Reread the policy for every decision so revocation affects queued requests.
        const policy = parseCapacityPolicy(JSON.parse(await readFile(path, "utf8")), service.assets);
        if (normalizePubkey(peer!.pubkey) !== policy.operatorNode)
          throw Error("The configured pilot budget names a different operator.");
        try {
          await operator.apply(row, policy);
        } catch {
          notice("Review the recorded status of request " + row.id + " in the private capacity queue.");
        }
      }
    } catch {
      notice("Automatic acceptance paused. Check the private policy file, expiry and dedicated wallet.");
    } finally {
      active = false;
    }
  }
  const timer = setInterval(() => void tick(), 10_000);
  timer.unref();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
