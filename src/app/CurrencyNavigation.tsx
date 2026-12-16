import type { PriceAsset } from "../market/prices";
import "./currency-workspace.css";

export function assetSymbol(asset: PriceAsset) {
  return asset === "CWBTC" ? "cWBTC" : asset;
}

const marks = {
  CKB: "M5 8.5 12 4.5l7 4v7l-7 4-7-4zm0 0 7 4 7-4m-7 4v7m-4-13 7 4",
  CWBTC: "M8 6.5h5a2.75 2.75 0 0 1 0 5.5H9h5a2.75 2.75 0 0 1 0 5.5H8m2-11v11m1-13v2m3-2v2m-3 11v2m3-2v2",
  USDT: "M6 6.5h12M12 6.5v12m-2-8.5c-9 .3-8 4 2 4s11-3.7 2-4",
  USDC: "M15 8.5c-1-2.5-6-2-6 .8 0 3.5 6 2 6 5 0 3.2-5.3 3.4-6 .9M12 5.5V7m0 10v1.5M6 6a8.5 8.5 0 0 0 0 12M18 6a8.5 8.5 0 0 1 0 12",
};

export function CurrencyMark({ asset }: { asset: PriceAsset }) {
  return <svg aria-hidden="true" className="currency-mark" data-coin={asset} viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="11.5" fill="currentColor" fillOpacity=".09" stroke="currentColor" strokeOpacity=".38" />
    <path d={marks[asset]} fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

const destinations = [
  ["rates", "Rates", "#market", "M3 18h18M4 14l5-5 4 3 7-7m-5 0h5v5"],
  ["providers", "Providers", "#providers", "M4 10v10h16V10M3 10l2-6h14l2 6c0 4-6 4-6 0 0 4-6 4-6 0 0 4-6 4-6 0M10 20v-5h4v5"],
  ["requests", "Requests", "#providers/requests", "M3 8h17l-4-4m5 12H4l4 4"],
  ["fits", "Fits", "#currency-fits", "M14 7l1.5-1.5a4 4 0 1 1 5.6 5.6L17 15a4 4 0 0 1-5.6 0M10 17l-1.5 1.5a4 4 0 1 1-5.6-5.6L7 9a4 4 0 0 1 5.6 0M8 16l8-8"],
] as const;

export function CurrencyNavigation({ section }: { section: typeof destinations[number][0] }) {
  return (
    <nav className="currency-nav" aria-label="Currency sections">
      {destinations.map(([key, name, url, path]) =>
        <a key={key} href={url} aria-current={section === key ? "page" : undefined}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
            <path d={path} />
          </svg>
          {name}
        </a>)}
    </nav>
  );
}
