import type { Channel } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets.ts";
import { assetChannels, channelStage } from "./wallet-capacity.ts";

export type Balances = Record<string, string | null | undefined>;
export const symbolOf = (asset: FiberAsset) => asset.symbol === "CWBTC" ? "cWBTC" : asset.symbol;
export const maxPins = 3;

export function validPins(value: unknown, assets: readonly FiberAsset[]) {
  if (!Array.isArray(value)) return [];
  const known = new Set(assets.map(asset => asset.resource));
  return [...new Set(value.filter((id): id is string => typeof id === "string" && known.has(id)))].slice(0, maxPins);
}

export function assetRows(
  assets: readonly FiberAsset[], balances: Balances, channels: readonly Channel[] | undefined,
  pending: readonly { resource: string }[], pins: readonly string[], query: string, hideZero: boolean,
) {
  const term = query.trim().toLowerCase();
  return assets.filter(a => [a.symbol, a.label].some(v => v.toLowerCase().includes(term))).map(asset => {
    const onChain = balances[asset.resource];
    const state = channels && assetChannels(channels, asset);
    const capacity = state?.capacity;
    const opening = !!state?.openings.length || pending.some(r => r.resource === asset.resource);
    const needsReview = !!state?.unresolved || !!state?.rows.some(c => channelStage(c) === "disabled");
    // A missing balance, a live request or inbound capacity can all require attention.
    const empty = !!onChain && /^0+(?:\.0+)?$/.test(onChain) &&
      capacity?.outgoing === 0n && capacity.incoming === 0n && !opening && !needsReview;
    return { asset, onChain, capacity, opening, needsReview, empty, pinned: pins.includes(asset.resource) };
  }).filter(row => !hideZero || !row.empty).sort((a, b) => Number(b.pinned) - Number(a.pinned));
}

/** Limit indexer load. Focus changes and manual refreshes share the same active reads. */
export function balanceReader(
  assets: readonly FiberAsset[],
  read: (asset: FiberAsset) => Promise<string>,
  publish: (resource: string, value: string | null) => void,
) {
  let closed = false;
  let current: Promise<void> | undefined;
  function refresh() {
    if (closed || current) return current;
    let index = 0;
    async function worker() {
      while (!closed && index < assets.length) {
        const asset = assets[index++];
        let value: string | null;
        try { value = await read(asset); } catch { value = null; }
        if (!closed) publish(asset.resource, value);
      }
    }
    current = Promise.all(Array.from({ length: Math.min(3, assets.length) }, worker))
      .then(() => { current = undefined; });
    return current;
  }
  return { refresh, close() { closed = true; } };
}
