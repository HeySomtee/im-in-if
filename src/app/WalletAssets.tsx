import { useId, useRef, useState, type ReactNode } from "react";
import type { Channel } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets";
import { humanUnits } from "../market/units";
import { Action } from "../design/system";
import { Pagination, readDraft, writeDraft } from "./navigation";
import { assetRows, maxPins, symbolOf, validPins, type Balances } from "./asset-ledger";
import "./wallet-assets.css";

const pageSize = 6;
const pinsKey = "wallet-pinned-assets";

function Quantity({ value }: { value: string }) {
  const [whole, fraction] = value.split(".");
  return <span className="asset-quantity" data-empty={value === "0"}>
    {whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}{fraction && <span>.{fraction}</span>}
  </span>;
}

function Direction({ label, value, decimals, fallback }: {
  label: string; value?: bigint; decimals: number; fallback: string;
}) {
  return <span className="asset-direction">
    <span className="asset-mobile-label">{label}</span>
    <Quantity value={value == null ? fallback : humanUnits(String(value), decimals)}/>
  </span>;
}

type Props = {
  assets: FiberAsset[]; balances: Balances; channels?: Channel[]; channelError: boolean;
  pending: { resource: string }[]; busy: boolean; selected: string;
  onSelect: (resource: string) => void;
  onRefresh: () => void; refreshing: boolean;
  tools: ReactNode; peer: ReactNode; children: ReactNode;
};

export function WalletAssets({ assets, balances, channels, channelError, pending, busy, selected,
  onSelect, onRefresh, refreshing, tools, peer, children }: Props) {
  const [pins, setPins] = useState(() => validPins(readDraft<unknown>(pinsKey, () => []), assets));
  const [query, setQuery] = useState("");
  const [hideZero, setHideZero] = useState(false);
  const [offset, setOffset] = useState(0);
  const [expanded, setExpanded] = useState("");
  const [pinMessage, setPinMessage] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const id = useId();
  const rows = assetRows(assets, balances, channels, pending, pins, query, hideZero);
  const start = Math.max(0, Math.min(offset, (Math.ceil(rows.length / pageSize) - 1) * pageSize));
  const unavailable = channelError ? "Unavailable" : "Checking…";
  function togglePin(asset: FiberAsset, pinned: boolean) {
    if (!pinned && pins.length === maxPins) {
      setPinMessage("You can pin three assets. Unpin one to add another.");
      return;
    }
    const next = pinned ? pins.filter(p => p !== asset.resource) : [...pins, asset.resource];
    setPins(next);
    writeDraft(pinsKey, next);
    setPinMessage("");
    // Keep the focused control in view when an asset moves to another page.
    const ordered = assetRows(assets, balances, channels, pending, next, query, hideZero);
    const position = ordered.findIndex(row => row.asset.resource === asset.resource);
    setOffset(Math.max(0, Math.floor(position / pageSize) * pageSize));
  }
  function resetFilters() {
    setQuery(""); setHideZero(false); setOffset(0);
    search.current?.focus();
  }
  return <section className="wallet-ledger wallet-assets" aria-labelledby="wallet-balance">
    <div className="asset-commands">
      <div className="asset-title">
        <h2 id="wallet-balance">Assets</h2>
        {peer}
      </div>
      {tools}
    </div>
    <div className="asset-filters">
      {assets.length <= 4 && <span className="asset-hint">Select a currency to manage its Fiber channels</span>}
      {assets.length > 4 && <>
        <label className="asset-search">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.75"/><path d="m16 16 5 5"/></svg>
          <input ref={search} type="search" autoComplete="off" aria-label="Search assets" placeholder="Search assets" maxLength={80} value={query}
            onChange={e => { setQuery(e.target.value); setOffset(0); }}/>
        </label>
        <label className="asset-hide"><input type="checkbox" checked={hideZero} onChange={e => { setHideZero(e.target.checked); setOffset(0); }}/>Hide zero</label>
      </>}
      <button type="button" className="asset-refresh" title="Refresh balances" aria-label="Refresh balances" aria-busy={refreshing}
        disabled={refreshing} onClick={onRefresh}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/></svg>
        <span>{refreshing ? "Checking…" : "Refresh balances"}</span>
      </button>
    </div>
    {pinMessage && <p role="status" className="asset-pin-message">{pinMessage}</p>}
    <div className="asset-columns" aria-hidden="true">
      <span>Currency</span><span>On-chain</span><span>Can send</span><span>Can receive</span>
    </div>
    <ul className="asset-list" aria-label="On-chain balances and Fiber channels">
      {rows.slice(start, start + pageSize).map(({ asset, onChain, capacity, opening, needsReview, pinned }) => {
        const symbol = symbolOf(asset);
        const open = selected === asset.resource && expanded === asset.resource;
        const status = opening ? "Opening" : needsReview ? "Review" : capacity?.ready ? "Ready" : "";
        const rowId = id + asset.symbol;
        return <li key={asset.resource} className="asset-item" data-open={open}>
          <button type="button" className="asset-pin" title={pinned ? "Unpin " + symbol : "Pin " + symbol}
            aria-label={(pinned ? "Unpin " : "Pin ") + symbol} aria-pressed={pinned} onClick={() => togglePin(asset, pinned)}>
            <svg width="17" height="17" viewBox="0 0 24 24" strokeWidth="1.65" stroke="currentColor" fill={pinned ? "currentColor" : "none"} strokeLinejoin="round" aria-hidden="true"><path d="m12 2.6 2.85 5.9 6.55.95-4.74 4.63 1.12 6.46L12 17.5l-5.78 3.04 1.12-6.46L2.6 9.45l6.55-.95z"/></svg>
          </button>
          <button type="button" className="asset-summary" disabled={busy} aria-expanded={open}
            data-wide={symbol.length > 8 || (onChain?.length ?? 0) > 13}
            aria-controls={open ? rowId : undefined} aria-label={symbol + " Fiber channels"} aria-describedby={rowId + "-values"}
            onClick={() => { if (!open) onSelect(asset.resource); setExpanded(open ? "" : asset.resource); }}>
            <span className="asset-name">
              <strong>{symbol}</strong>
              {status && <small data-ready={status === "Ready"}>{status}</small>}
            </span>
            <span className="asset-onchain">
              <span className="asset-mobile-label">On-chain</span>
              <Quantity value={onChain === undefined ? "Checking…" : onChain === null ? "Unavailable" : onChain}/>
            </span>
            <Direction label="Can send" value={capacity?.outgoing} decimals={asset.decimals} fallback={unavailable}/>
            <Direction label="Can receive" value={capacity?.incoming} decimals={asset.decimals} fallback={unavailable}/>
            <svg className="asset-caret" width="16" height="16" viewBox="0 0 20 20" strokeWidth="1.65" fill="none" stroke="currentColor" aria-hidden="true"><path d="m4 7 6 6 6-6"/></svg>
          </button>
          <span className="sr-only" id={rowId + "-values"}>
            On-chain {onChain ?? (onChain === null ? "unavailable" : "checking")}.
            {status} {capacity ? "Can send " + humanUnits(String(capacity.outgoing), asset.decimals) + ". Can receive " + humanUnits(String(capacity.incoming), asset.decimals) : unavailable}
          </span>
          {open && <div id={rowId} className="asset-inspector">{children}</div>}
        </li>;
      })}
    </ul>
    {rows.length === 0 && <div className="asset-no-results">
      <p role="status">{query ? "No matching assets" : hideZero ? "All balances are zero" : "No currencies are available"}</p>
      {(query || hideZero) && <Action onClick={resetFilters}>Clear filters</Action>}
    </div>}
    {assets.length > pageSize && rows.length > 0 &&
      <Pagination total={rows.length} offset={start} limit={pageSize} change={setOffset} scope="Assets" />}
    {assets.some(a => a.symbol === "CWBTC") &&
      <p className="wallet-token-note">Test cWBTC has no monetary value or BTC redemption.</p>}
  </section>;
}
