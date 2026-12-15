import { ccc } from "@ckb-ccc/ccc";
import type { FiberAsset, TypeScript } from "../payments/assets.ts";

export function ckbScript(script: TypeScript) {
  return ccc.Script.from({ codeHash: script.code_hash, hashType: script.hash_type, args: script.args });
}

export function assertWalletAsset(asset: FiberAsset, configured: readonly FiberAsset[]) {
  const entry = configured.find(candidate => candidate.resource === asset.resource);
  if (!entry || asset.network !== "CKB testnet" || entry.network !== asset.network ||
      entry.symbol !== asset.symbol || entry.decimals !== asset.decimals ||
      (!entry.typeScript || !asset.typeScript
        ? entry.typeScript !== asset.typeScript
        : !ckbScript(entry.typeScript).eq(ckbScript(asset.typeScript))))
    throw Error("This wallet cannot verify the selected testnet asset.");
}

export function channelReserve(shutdown: ccc.Script, token?: TypeScript | null) {
  // Fiber v0.11 V2 reserves space for at least 58 lock-argument bytes and 1 CKB for shutdown.
  const lock = ccc.Script.from({ ...shutdown, args: shutdown.args.padEnd(2 + 58 * 2, "0") });
  const cell = ccc.CellOutput.from({ lock, type: token ? ckbScript(token) : undefined });
  return BigInt(cell.occupiedSize + (token ? 16 : 0) + 1) * 100_000_000n;
}

/** Spendable untyped CKB, or the exact token amount in live cells owned by this lock. */
export async function onchainUnits(client: ccc.Client, lock: ccc.Script, token?: TypeScript | null): Promise<bigint> {
  if (!token) return client.getBalance([lock]);
  const type = ckbScript(token);
  const search = { script: lock, scriptType: "lock", scriptSearchMode: "exact", filter: { script: type }, withData: true } as const;
  const pageSize = 100;
  const cursors = new Set<string>();
  let cursor: string | undefined;
  let total = 0n;
  for (;;) {
    const page = await client.findCellsPaged(search, "asc", pageSize, cursor);
    for (const cell of page.cells) {
      if (!cell.cellOutput.lock.eq(lock) || !cell.cellOutput.type?.eq(type)) continue;
      // xUDT may append extension data after its unsigned 128-bit little-endian amount.
      if (!/^0x(?:[0-9a-f]{2}){16,}$/i.test(cell.outputData))
        throw Error("The testnet indexer returned unreadable token cell data.");
      total += ccc.numLeFromBytes(cell.outputData.slice(0, 34));
    }
    if (page.cells.length < pageSize) return total;
    if (!page.lastCursor || cursors.has(page.lastCursor))
      throw Error("The testnet indexer could not finish reading the token balance.");
    cursor = page.lastCursor;
    cursors.add(cursor);
  }
}

export async function readOnchainBalance(client: ccc.Client, lock: ccc.Script, asset?: FiberAsset) {
  const amount = await onchainUnits(client, lock, asset?.typeScript);
  return ccc.fixedPointToString(amount, asset?.decimals ?? 8);
}

export async function checkChannelFunding(
  client: ccc.Client, fundingLock: ccc.Script, shutdown: ccc.Script,
  asset: FiberAsset, quantity: bigint, receiveOnly = false,
) {
  if (receiveOnly) {
    if (!asset.typeScript || quantity !== 0n)
      throw Error("Receiving-only funding requires a token channel with zero tokens committed.");
  } else if (quantity <= 0n || quantity > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw Error("Enter a positive amount within the testnet wallet limit.");
  }
  const reserve = channelReserve(shutdown, asset.typeScript);
  const available = await onchainUnits(client, fundingLock);
  if (receiveOnly && available <= reserve)
    throw Error(`This receiving channel requires ${ccc.fixedPointToString(reserve)} CKB on-chain for the reserve, plus the network fee.`);
  if (!asset.typeScript) {
    if (quantity < reserve)
      throw Error(`This CKB channel requires at least ${ccc.fixedPointToString(reserve)} CKB for the reserve.`);
    if (available <= quantity)
      throw Error("Fund your personal wallet with enough test CKB for the channel and its on-chain fee.");
  } else if (!receiveOnly) {
    // A contributing UDT cell can supply some CKB capacity. Fiber builds the transaction and checks its final fee.
    if (available <= 0n) throw Error("Fund your personal wallet with test CKB for the channel reserve and fee.");
    if (await onchainUnits(client, fundingLock, asset.typeScript) < quantity)
      throw Error("Fund your wallet with the exact testnet token before opening this channel.");
  }
}
