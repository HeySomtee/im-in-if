import { useEffect, useState } from "react";
import { CurrencyMark, CurrencyNavigation, assetSymbol } from "./CurrencyNavigation";
import { PRICE_ASSETS, type PriceAsset, type PriceSnapshot } from "../market/prices";
import { feeBasisPoints } from "../market/units";
import { Action } from "../design/system";
import { AppShell, ErrorNotice, PageFooter, useRemote } from "./navigation";
import { exchangePreview, exchangeFee, exchangeTotal } from "./exchange-preview";
import { TestAssetNotice } from "./TestAssetNotice";
import "./market.css";

const assets = Object.keys(PRICE_ASSETS) as PriceAsset[];
const usd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 8,
});
const price = (units: string) => usd.format(Number(units) / 1e12);

function CurrencyChoice({ label, value, change }: {
  label: string; value: PriceAsset; change: (value: PriceAsset) => void;
}) {
  return <div className="market-choice">
    <CurrencyMark asset={value} />
    <select aria-label={label} value={value} onChange={e => change(e.target.value as PriceAsset)}>
      {assets.map(asset => <option key={asset} value={asset}>{assetSymbol(asset)}</option>)}
    </select>
  </div>;
}

export function Market() {
  const remote = useRemote<PriceSnapshot>("market", 15_000);
  const [from, setFrom] = useState<PriceAsset>("CKB");
  const [to, setTo] = useState<PriceAsset>("CWBTC");
  const [quantity, setQuantity] = useState("100");
  const [fee, setFee] = useState("1");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const expired = !!remote.data && Date.parse(remote.data.expiresAt) <= now;
  function calculate() {
    try {
      const draft = { from, to, amount: quantity, minimum: "", fixedOutput: "" };
      const estimate = exchangePreview(draft, feeBasisPoints(fee), false,
        !remote.error && remote.data ? remote.data : undefined, now);
      return { estimate, total: quantity ? exchangeTotal(quantity, from) : undefined };
    } catch (error) {
      return { estimate: { note: (error as Error).message, net: undefined }, total: undefined };
    }
  }
  const { estimate, total } = calculate();
  function reverse() {
    setFrom(to); setTo(from);
    setQuantity(estimate.net ?? "");
  }
  return (
    <AppShell market>
      <main className="app-page currency-page market-page">
        <div className="app-heading">
          <h1>Currencies</h1>
          <a className="desk-link" href="#providers/mine">Your provider IF</a>
        </div>
        <CurrencyNavigation section="rates" />
        <div className="market-layout">
          <section className="market-estimator" aria-label="Conversion estimate">
            <h2>Exchange calculator</h2>
            <div className="market-conversion">
              <div>
                <label htmlFor="rate-amount">Amount to exchange</label>
                <input id="rate-amount" type="text" inputMode="decimal" maxLength={24}
                  placeholder="0.00" value={quantity} onChange={e => setQuantity(e.target.value)} />
                <CurrencyChoice label="Pay in" value={from} change={next => {
                  if (next === to) setTo(from);
                  setFrom(next);
                }} />
              </div>
              <button type="button" onClick={reverse} aria-label="Reverse currencies" className="market-swap">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M8 20V4L4 8m12-4v16l4-4" />
                </svg>
              </button>
              <div>
                <span>Estimated payout after fees</span>
                <output aria-live="polite">{estimate.net ?? "—"}</output>
                <CurrencyChoice label="Receive in" value={to} change={next => {
                  if (next === from) setFrom(to);
                  setTo(next);
                }} />
              </div>
            </div>
            {estimate.note && <p className="rate-note" role="status">{estimate.note}</p>}
            <dl className="rate-breakdown">
              <div><dt><label htmlFor="rate-fee">Provider fee estimate</label></dt>
                <dd className="market-fee-input"><input id="rate-fee" type="text" inputMode="decimal"
                  maxLength={4} value={fee} onChange={e => setFee(e.target.value)} /><span>%</span></dd>
              </div>
              <div><dt>Success fee</dt><dd>{exchangeFee(from, to)}</dd></div>
              <div><dt>Estimated total</dt><dd>{total ? total + " " + assetSymbol(from) : "—"}</dd></div>
            </dl>
            <a className="ui-action ui-primary" href={"#providers?" + new URLSearchParams({from, to})}>
              Find a provider
            </a>
            <p className="rate-note">Estimate only. Check the provider’s fee and payout before approving.</p>
          </section>
          <section className="market-rates" aria-label="Current reference prices">
            <div className="assist-section-title">
              <h2>Market rates</h2>
              <Action disabled={remote.loading} onClick={remote.refresh}>
                {remote.loading ? "Checking…" : "Refresh prices"}
              </Action>
            </div>
            {remote.error && <ErrorNotice message={remote.error} retry={remote.refresh} />}
            {!remote.data && !remote.error && <p className="app-loading" role="status">Checking both price sources…</p>}
            {remote.data && <>
              <ul className="market-rate-list">
                {remote.data.assets.map(point => (
                  <li key={point.asset}>
                    <details>
                      <summary>
                        <CurrencyMark asset={point.asset} />
                        <span>
                          <strong>{assetSymbol(point.asset)}</strong>
                          <small>{point.asset === "CWBTC" ? "BTC reference" : point.asset === "CKB" ? "Nervos" : "Reference only"}</small>
                        </span>
                        <span>
                          <strong>{point.reference ? price(point.reference.usdE12) : "Unavailable"}</strong>
                          <small data-status={expired || remote.error ? "expired" : point.status}>
                            {expired || remote.error ? "Refresh needed" : point.status === "confirmed" ? "Two sources agree" :
                              point.status === "single-source" ? "One fresh source" :
                              point.status === "disputed" ? "Sources disagree" : "No fresh price"}
                          </small>
                        </span>
                        <svg className="rate-chevron" aria-hidden="true" viewBox="0 0 16 16"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>
                      </summary>
                      <dl>
                        {point.sources.map(source => <div key={source.provider}>
                          <dt>{source.provider} <time dateTime={source.updatedAt}>{new Date(source.updatedAt).toLocaleTimeString()}</time></dt>
                          <dd>{price(source.usdE12)}</dd>
                        </div>)}
                        {point.disagreementBps !== null && <div><dt>Difference</dt><dd>{(point.disagreementBps / 100).toFixed(2)}%</dd></div>}
                      </dl>
                      {!point.sources.length && <p>No fresh prices. Try refreshing shortly.</p>}
                    </details>
                  </li>
                ))}
              </ul>
              <p className="rate-note">Checked <time dateTime={remote.data.checkedAt}>{new Date(remote.data.checkedAt).toLocaleTimeString()}</time>
                {" · "}Quotes require two fresh prices within 2%.</p>
            </>}
            <TestAssetNotice symbols={[from, to, "CWBTC"]} />
            <details className="market-boundary">
              <summary>Which currencies can I exchange?</summary>
              <p>Providers supply liquidity. Fiber carries supported payments on CKB testnet. USDT and USDC are price references only.</p>
            </details>
          </section>
        </div>
        <PageFooter />
      </main>
    </AppShell>
  );
}
