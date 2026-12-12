import { TestAssetNotice } from "./TestAssetNotice";
import { CurrencyNavigation } from "./CurrencyNavigation";
import { useEffect, useState } from "react";
import { PRICE_ASSETS } from "../market/prices";
import type {
  PriceAsset,
  PriceSnapshot,
  referenceConversion,
} from "../market/prices";
import { baseUnits, feeBasisPoints, humanUnits } from "../market/units";
import { Action, GlassPanel } from "../design/system";
import {
  AppShell,
  ErrorNotice,
  PageFooter,
  api,
  useRemote,
} from "./navigation";
import "./market.css";
const assets = Object.keys(PRICE_ASSETS) as PriceAsset[];
type Estimate = ReturnType<typeof referenceConversion>;
const usd = (value: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  }).format(Number(value) / 1e12);
export function CurrencyChoice({
  label,
  value,
  change,
  exclude,
  options = assets,
}: {
  label: string;
  value: PriceAsset;
  change: (value: PriceAsset) => void;
  exclude?: PriceAsset;
  options?: PriceAsset[];
}) {
  return (
    <fieldset className="market-choice">
      <legend>{label}</legend>
      <div>
        {options
          .filter((asset) => asset !== exclude)
          .map((asset) => (
            <label key={asset}>
              <input
                type="radio"
                name={label}
                value={asset}
                checked={value === asset}
                onChange={() => change(asset)}
              />
              <span>{asset === "CWBTC" ? "cWBTC · test" : asset}</span>
            </label>
          ))}
      </div>
    </fieldset>
  );
}
export function Market() {
  const remote = useRemote<PriceSnapshot>("market");
  const [from, setFrom] = useState<PriceAsset>("CKB"),
    [to, setTo] = useState<PriceAsset>("USDT");
  const [quantity, setQuantity] = useState("100"),
    [fee, setFee] = useState("1"),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [quote, setQuote] = useState<{
      value: Estimate;
      fingerprint: string;
    } | null>(null),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const fingerprint = JSON.stringify({ from, to, quantity, fee }),
    estimate = quote?.fingerprint === fingerprint ? quote.value : null;
  const pricesExpired =
    !!remote.data && Date.parse(remote.data.expiresAt) <= now;
  const expired = !!estimate && Date.parse(estimate.expiresAt) <= now;
  function selectFrom(asset: PriceAsset) {
    setFrom(asset);
    if (to === asset) setTo(assets.find((a) => a !== asset)!);
  }
  return (
    <AppShell market>
      <main className="app-page market-page">
        <div className="app-heading">
          <div>
            <h1>Check an exchange rate</h1>
            <p>
              Choose two currencies to estimate what you could receive before asking a provider for a quote.
            </p>
          </div>
          <span className="assist-label">Reference prices</span>
        </div>
        <CurrencyNavigation section="rates" />
        <div className="market-layout">
          <section
            className="market-rates"
            aria-label="Current reference prices"
          >
            <div className="assist-section-title">
              <h2>One market. Two sources.</h2>
              <Action disabled={remote.loading} onClick={remote.refresh}>
                {remote.loading ? "Checking…" : "Refresh prices"}
              </Action>
            </div>
            {remote.error && (
              <ErrorNotice message={remote.error} retry={remote.refresh} />
            )}
            {!remote.data && !remote.error && (
              <p className="app-loading" role="status">
                Checking CoinGecko and CoinPaprika…
              </p>
            )}
            {remote.data && (
              <>
                <ul className="market-rate-list">
                  {remote.data.assets.map((point) => (
                    <li key={point.asset}>
                      <div className="market-rate-head">
                        <h3>{point.asset === "CWBTC" ? "BTC reference for testnet cWBTC" : point.asset}</h3>
                        <strong>
                          {point.reference
                            ? usd(point.reference.usdE12)
                            : "Unavailable"}
                        </strong>
                      </div>
                      <div className="market-rate-state">
                        <span
                          data-status={pricesExpired ? "expired" : point.status}
                        >
                          {pricesExpired
                            ? "Refresh needed"
                            : point.status === "confirmed"
                              ? "Two sources agree"
                              : point.status === "single-source"
                                ? "One fresh source"
                                : point.status === "disputed"
                                  ? "Sources disagree"
                                  : "No fresh price"}
                        </span>
                        {point.disagreementBps !== null && (
                          <span>
                            {(point.disagreementBps / 100).toFixed(2)}%
                            difference
                          </span>
                        )}
                      </div>
                      <TestAssetNotice symbols={[point.asset]} />
                      <details>
                        <summary>Source details</summary>
                        <dl>
                          {point.sources.map((source) => (
                            <div key={source.provider}>
                              <dt>{source.provider}</dt>
                              <dd>
                                {usd(source.usdE12)}
                                <time dateTime={source.updatedAt}>
                                  {new Date(
                                    source.updatedAt,
                                  ).toLocaleTimeString()}{" "}
                                  source time
                                </time>
                              </dd>
                            </div>
                          ))}
                        </dl>
                        {!point.sources.length && (
                          <p>
                            No source met the freshness checks. Try refreshing
                            shortly.
                          </p>
                        )}
                      </details>
                    </li>
                  ))}
                </ul>
                <p className="market-stamp">
                  Checked{" "}
                  <time dateTime={remote.data.checkedAt}>
                    {new Date(remote.data.checkedAt).toLocaleTimeString()}
                  </time>
                  .{" "}
                  {pricesExpired
                    ? "This price check expired. Refresh before comparing current rates."
                    : "Quotes need two fresh prices within 2% of each other."}
                </p>
              </>
            )}
            <div className="market-boundary">
              <h2>Prices aren’t payment routes.</h2>
              <p>Testnet cWBTC uses BTC market prices only as a rehearsal reference. The test token has no monetary value or guaranteed BTC redemption.</p>
              <p>
                CKB payments use Fiber testnet. USDT and USDC here are market
                references; their exact CKB token issuances and funded Fiber
                routes still need verification before they can be paid.
              </p>
              <p>
                A provider could receive one asset and release another. Fiber
                carries the supported payment legs; the provider supplies the
                exchange and liquidity.
              </p>
            </div>
          </section>
          <GlassPanel label="Conversion estimate">
            <section className="market-estimator">
              <h2>Explore an exchange.</h2>
              <p className="market-intro">
                Reference estimate · no reservation or payment
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (pending) return;
                  setPending(true);
                  setError("");
                  try {
                    const value = await api<Estimate>("market/estimate", {
                      from,
                      to,
                      amount: baseUnits(quantity, PRICE_ASSETS[from].decimals),
                      feeBps: feeBasisPoints(fee),
                    });
                    setQuote({ value, fingerprint });
                    setNow(Date.now());
                    remote.refresh();
                  } catch (err) {
                    setError((err as Error).message);
                  } finally {
                    setPending(false);
                  }
                }}
              >
                <fieldset disabled={pending} className="market-form-fields">
                  <CurrencyChoice
                    label="Pay in"
                    value={from}
                    change={selectFrom}
                  />
                  <label>
                    Amount in {from}
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      maxLength={24}
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                    />
                  </label>
                  <CurrencyChoice
                    label="Receive in"
                    value={to}
                    change={setTo}
                    exclude={from}
                  />
                  <label>
                    Provider fee · maximum 5%
                    <div className="market-fee-input">
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        maxLength={4}
                        value={fee}
                        onChange={(e) => setFee(e.target.value)}
                      />
                      <span aria-hidden="true">%</span>
                    </div>
                  </label>
                  {error && <ErrorNotice message={error} />}
                  <Action primary type="submit">
                    {pending
                      ? "Checking rates…"
                      : estimate
                        ? "Refresh estimate"
                        : "Calculate estimate"}
                  </Action>
                </fieldset>
              </form>
              {estimate && (
                <section
                  className="market-estimate-result"
                  aria-label="Reference estimate"
                >
                  <dl>
                    <div>
                      <dt>Gross amount</dt>
                      <dd>
                        {humanUnits(
                          estimate.grossOutput,
                          PRICE_ASSETS[to].decimals,
                        )}{" "}
                        {to}
                      </dd>
                    </div>
                    <div>
                      <dt>Provider fee · {estimate.feeBps / 100}%</dt>
                      <dd>
                        −
                        {humanUnits(
                          estimate.providerFee,
                          PRICE_ASSETS[to].decimals,
                        )}{" "}
                        {to}
                      </dd>
                    </div>
                    <div className="market-net">
                      <dt>After provider fee</dt>
                      <dd>
                        {humanUnits(
                          estimate.netOutput,
                          PRICE_ASSETS[to].decimals,
                        )}{" "}
                        {to}
                      </dd>
                    </div>
                  </dl>
                  <p role="status">
                    {expired
                      ? "Estimate expired. Refresh to use current prices."
                      : `Reference valid until ${new Date(estimate.expiresAt).toLocaleTimeString()}.`}
                  </p>
                </section>
              )}
              <p className="assist-disclosure">
                The separate 10 CKB Fit success fee is shown when reviewing an
                actual Fit with a CKB payout. It is not included in this
                currency estimate.
              </p>
            </section>
          </GlassPanel>
        </div>
        <PageFooter />
      </main>
    </AppShell>
  );
}
