import { TestAssetNotice } from "./TestAssetNotice";
import { useEffect, useRef, useState } from "react";
import type {
  Provider,
  ProviderQuote,
  Providers as ProviderService,
} from "../market/providers";
import { PRICE_ASSETS } from "../market/prices";
import { orderLimitIssue } from "../market/order-limits";
import type { PriceAsset, PriceSnapshot } from "../market/prices";
import { baseUnits, humanUnits, feeBasisPoints } from "../market/units";
import { Action } from "../design/system";
import {
  AppShell,
  ErrorNotice,
  PageFooter,
  Pagination,
  SearchBox,
  api,
  readDraft,
  removeDraft,
  updateQuery,
  useRemote,
  writeDraft,
} from "./navigation";
import { exchangeInput, exchangePreview, exchangeFee, exchangeTotal } from "./exchange-preview";
import { CurrencyNavigation, CurrencyMark, assetSymbol as symbol } from "./CurrencyNavigation";
import { currencyFitUrl } from "./CurrencyFits";
import type { OrderStatus } from "../market/held-order-types";
import "./providers.css";
import "./exchange-ticket.css";
const assets = Object.keys(PRICE_ASSETS) as PriceAsset[];
const providerUrl = (id: string) => `#providers/${encodeURIComponent(id)}`;
const quoteUrl = (id: string) => `#providers/quote/${encodeURIComponent(id)}`;
const money = (value: string, asset: PriceAsset) =>
  `${humanUnits(value, PRICE_ASSETS[asset].decimals)} ${asset === "CWBTC" ? "cWBTC" : asset}`;
type Pricing = NonNullable<ProviderQuote["pricing"]>;
type ExchangePurpose = "order" | "fit" | "watch";
type ListedQuote = ProviderQuote & { orderStatus?: OrderStatus };
const orderUrl = (id: string) => "/wallet?order=" + encodeURIComponent(id);
function orderLabel(status?: OrderStatus) {
  if (!status || status === "draft") return "Customer reviewing";
  return {
    funding:"Preparing the holds", "awaiting-provider":"Waiting for provider", settling:"Sending payouts",
    releasing:"Releasing holds", refunding:"Returning funds", complete:"Exchange complete",
    cancelled:"Cancelled", expired:"Expired", attention:"Needs review",
  }[status];
}
function customerAmounts(quote: ProviderQuote) {
  const { from, to, input, netOutput } = quote.conversion;
  const give = BigInt(input) + (from === "CKB" ? BigInt(quote.feeAmount) : 0n);
  const receive = BigInt(quote.recipientNet ?? (
    BigInt(netOutput) - (to === "CKB" ? BigInt(quote.feeAmount) : 0n)
  ));
  return { give: String(give), receive: String(receive > 0n ? receive : 0n) };
}
function useProviderAction(key: string) {
  const inFlight = useRef(false);
  const retry = useRef(
    readDraft<{ fingerprint: string; requestId: string } | null>(
      key,
      () => null,
    ),
  );
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [failedAction, setFailedAction] = useState("");
  async function send<T>(
    action: string,
    input: Record<string, unknown>,
  ): Promise<T | null> {
    if (inFlight.current) return null;
    inFlight.current = true;
    setPending(true);
    setError("");
    const fingerprint = JSON.stringify({ action, input });
    if (retry.current?.fingerprint !== fingerprint)
      retry.current = { fingerprint, requestId: crypto.randomUUID() };
    writeDraft(key, retry.current);
    try {
      const result = await api<T>("providers/" + action, {
        ...input,
        requestId: retry.current.requestId,
      });
      retry.current = null;
      removeDraft(key);
      return result;
    } catch (err) {
      setFailedAction(action);
      setError((err as Error).message);
      return null;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  return { pending, error, send, failedAction, clearError: () => setError("") };
}
function AssetList({ values }: { values: PriceAsset[] }) {
  return <span className="desk-assets">{values.map(asset => (
    <span key={asset}><CurrencyMark asset={asset} />{symbol(asset)}</span>
  ))}</span>;
}

function Inventory({ provider }: { provider: Provider }) {
  return (
    <section className="provider-inventory" aria-label="Shared output capacity">
      <div className="assist-section-title">
        <h2>Available to send</h2>
        <span>Declared capacity</span>
      </div>
      <ul>
        {provider.outputs.map((output) => (
          <li key={output.asset}>
            <div>
              <strong><CurrencyMark asset={output.asset} />{symbol(output.asset)}</strong>
              <span>{money(output.available, output.asset)} available</span>
            </div>
            <dl>
              <div>
                <dt>Total capacity</dt>
                <dd>{money(output.capacity, output.asset)}</dd>
              </div>
              <div>
                <dt>Reserved</dt>
                <dd>{money(output.reserved, output.asset)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <p>
        Reservations share this balance for 30 minutes. Approved Fits hold their amount until the payouts are verified.
      </p>
    </section>
  );
}
export function ProviderDirectory({ params }: { params: URLSearchParams }) {
  const q = params.get("q") ?? "",
    from = params.get("from") ?? "",
    to = params.get("to") ?? "",
    offset = params.get("offset") ?? "0";
  const search = new URLSearchParams({ q, offset });
  if (from) search.set("from", from);
  if (to) search.set("to", to);
  const remote = useRemote<ReturnType<ProviderService["list"]>>(
    "providers?" + search,
    5000,
  );
  return (
    <AppShell market>
      <main className="app-page currency-page provider-directory">
        <div className="app-heading">
          <h1>Currencies</h1>
          <a className="desk-link" href="#providers/mine">Your provider IF</a>
        </div>
        <CurrencyNavigation section="providers" />
        <div className="desk-filters">
        <SearchBox
          label="Search providers"
          placeholder="Search providers"
          value={q}
          onSearch={(q) => updateQuery({ q, offset: 0 })}
        />
        <div className="provider-filters">
          <label>
            Pay in
            <select
              value={from}
              onChange={(e) => updateQuery({ from: e.target.value, to: e.target.value === to ? "" : to, offset: 0 })}
            >
              <option value="">Any currency</option>
              {assets.map((a) => (
                <option key={a} value={a}>{symbol(a)}</option>
              ))}
            </select>
          </label>
          <label>
            Receive in
            <select
              value={to}
              onChange={(e) => updateQuery({ to: e.target.value, from: e.target.value === from ? "" : from, offset: 0 })}
            >
              <option value="">Any currency</option>
              {assets.map((a) => (
                <option key={a} value={a}>{symbol(a)}</option>
              ))}
            </select>
          </label>
        </div>
        </div>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {!remote.data && !remote.error && (
          <p role="status" className="app-loading">
            Finding provider IFs…
          </p>
        )}
        {remote.data && (
          <>
            {remote.data.items.length ? (
              <ul className="provider-results">
                {remote.data.items.map(provider => (
                  <li key={provider.id}>
                    <a href={providerUrl(provider.id) + (!provider.own && (from || to)
                      ? "?" + new URLSearchParams({from, to}) : "")}>
                      <div className="desk-provider">
                        <h2>{provider.name}</h2>
                        <span>{provider.own ? "Your listing · " : ""}{provider.feeBps / 100}% fee</span>
                      </div>
                      <div className="desk-route">
                        <div><small>{provider.own ? "You accept" : "You pay"}</small>
                          <AssetList values={provider.inputs} /></div>
                        <div><small>{provider.own ? "You send" : "You receive"}</small>
                          <AssetList values={provider.outputs.map(o => o.asset)} /></div>
                      </div>
                      <div className="desk-open">
                        {provider.own ? "Manage listing" : "View exchange terms"}
                        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                          <path d="M2 8h12m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                        </svg>
                      </div>
                      {provider.note && <p>{provider.note}</p>}
                      {!provider.outputs.some(o => (!to || o.asset === to) && BigInt(o.available) > 0n) &&
                        <p>Currently fully reserved</p>}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="app-empty">
                <h2>
                  {q || from || to
                    ? "No providers match these conditions."
                    : "No providers yet"}
                </h2>
                <p>
                  {q || from || to
                    ? "Try another currency or provider name."
                    : "Create a listing to show which currencies you accept and how much you can send."}
                </p>
                {q || from || to ? (
                  <Action
                    onClick={() =>
                      updateQuery({ q: "", from: "", to: "", offset: 0 })
                    }
                  >
                    Clear filters
                  </Action>
                ) : (
                  <a className="ui-action ui-primary" href="#providers/mine">
                    Create a provider IF
                  </a>
                )}
              </div>
            )}
            <Pagination
              {...remote.data}
              disabled={remote.loading}
              change={(offset) => updateQuery({ offset })}
            />
          </>
        )}
        <p className="provider-boundary">Providers declare their available amounts. Payments depend on funded Fiber routes.</p>
        <PageFooter />
      </main>
    </AppShell>
  );
}
type ProviderDraft = {
  name: string;
  note: string;
  inputs: PriceAsset[];
  outputs: { asset: PriceAsset; enabled: boolean; capacity: string }[];
  fee: string;
};
function providerDraft(provider: Provider | null): ProviderDraft {
  return {
    name: provider?.name ?? "",
    note: provider?.note ?? "",
    inputs: provider?.inputs ?? ["CKB"],
    outputs: assets.map((asset) => ({
      asset,
      enabled: provider
        ? provider.outputs.some((o) => o.asset === asset)
        : asset === "USDT",
      capacity: provider?.outputs.find((o) => o.asset === asset)
        ? humanUnits(
            provider.outputs.find((o) => o.asset === asset)!.capacity,
            PRICE_ASSETS[asset].decimals,
          )
        : "",
    })),
    fee: String((provider?.feeBps ?? 100) / 100),
  };
}
function ProviderEditor({ provider }: { provider: Provider | null }) {
  const key = `im-in-if.provider-draft.${provider?.id ?? "new"}.${provider?.version ?? 0}`;
  const [draft, setDraft] = useState(() =>
      readDraft(key, () => providerDraft(provider)),
    ),
    [review, setReview] = useState<Record<string, unknown> | null>(null),
    [error, setError] = useState("");
  const action = useProviderAction(key + ".request"),
    heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => writeDraft(key, draft), [key, draft]);
  useEffect(() => {
    if (review) heading.current?.focus();
  }, [review]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (action.pending) return;
    setError("");
    if (!review) {
      try {
        if (!draft.name.trim()) throw Error("Give this provider IF a name.");
        if (!draft.inputs.length)
          throw Error("Choose at least one accepted currency.");
        const outputs = draft.outputs
          .filter((o) => o.enabled)
          .map((o) => ({
            asset: o.asset,
            capacity:
              o.capacity.trim() === "0"
                ? "0"
                : baseUnits(o.capacity, PRICE_ASSETS[o.asset].decimals, true),
          }));
        if (
          !outputs.length ||
          !outputs.some((o) => draft.inputs.some((a) => a !== o.asset))
        )
          throw Error("Choose output capacity for a different currency.");
        setReview({
          ...(provider ? { id: provider.id, version: provider.version } : {}),
          name: draft.name.trim(),
          note: draft.note.trim(),
          inputs: draft.inputs,
          outputs,
          feeBps: feeBasisPoints(draft.fee),
        });
      } catch (err) {
        setError((err as Error).message);
      }
      return;
    }
    const saved = await action.send<Provider>("save", review);
    if (saved) {
      removeDraft(key);
      location.hash = providerUrl(saved.id);
    }
  }
  return (
    <form className="app-form provider-editor" onSubmit={submit}>
      <fieldset disabled={action.pending}>
        {review ? (
          <>
            <h2 ref={heading} tabIndex={-1}>
              Review your provider IF.
            </h2>
            <p className="provider-review-name">{draft.name}</p>
            <dl className="provider-review-terms">
              <div>
                <dt>Accepted currencies</dt>
                <dd>{draft.inputs.join(", ")}</dd>
              </div>
              {draft.outputs
                .filter((o) => o.enabled)
                .map((o) => (
                  <div key={o.asset}>
                    <dt>{o.asset} shared capacity</dt>
                    <dd>
                      {o.capacity} {o.asset}
                    </dd>
                  </div>
                ))}
              <div>
                <dt>Provider fee</dt>
                <dd>{draft.fee}% of output</dd>
              </div>
            </dl>
            <p className="provider-boundary">
              These terms will be public. Reservations share one capacity pool,
              survive reload and release on expiry. Publishing does not prove
              liquidity, fund a channel or approve a Fit.
            </p>
            <div className="app-form-actions">
              <Action primary type="submit">
                {action.pending
                  ? "Saving…"
                  : provider
                    ? "Save provider IF"
                    : "Publish provider IF"}
              </Action>
              <Action onClick={() => setReview(null)}>Edit terms</Action>
            </div>
          </>
        ) : (
          <>
            <label>
              Provider IF name
              <input
                required
                maxLength={80}
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Name your exchange"
              />
            </label>
            <fieldset className="provider-checks">
              <legend>I accept</legend>
              <div>
                {assets.map((asset) => (
                  <label key={asset}>
                    <input
                      type="checkbox"
                      checked={draft.inputs.includes(asset)}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          inputs: e.target.checked
                            ? [...draft.inputs, asset]
                            : draft.inputs.filter((a) => a !== asset),
                        })
                      }
                    />
                    <CurrencyMark asset={asset} /><span>{symbol(asset)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="provider-output-fields provider-checks">
              <legend>I can send</legend>
              <div>
                {draft.outputs.map((output, index) => (
                  <label key={output.asset}>
                    <input type="checkbox" checked={output.enabled}
                      onChange={e => setDraft({ ...draft, outputs: draft.outputs.map((o, i) =>
                        i === index ? { ...o, enabled: e.target.checked } : o) })} />
                    <CurrencyMark asset={output.asset} /><span>{symbol(output.asset)}</span>
                  </label>
                ))}
              </div>
              {draft.outputs.map((output, index) => output.enabled && (
                <label key={output.asset} className="provider-capacity">
                  <span>{symbol(output.asset)} available</span>
                  <input type="text" inputMode="decimal" maxLength={24} required
                    value={output.capacity} placeholder="0.00"
                    onChange={e => setDraft({ ...draft, outputs: draft.outputs.map((o, i) =>
                      i === index ? { ...o, capacity: e.target.value } : o) })} />
                </label>
              ))}
            </fieldset>
            <label>
              Provider fee · maximum 5%
              <div className="market-fee-input">
                <input
                  required
                  type="text"
                  inputMode="decimal"
                  maxLength={4}
                  value={draft.fee}
                  onChange={(e) => setDraft({ ...draft, fee: e.target.value })}
                />
                <span aria-hidden="true">%</span>
              </div>
            </label>
            <details className="provider-note">
              <summary>Add a note</summary>
              <label>
                <span className="sr-only">Provider note</span>
                <textarea
                  maxLength={280}
                  rows={2}
                  value={draft.note}
                  onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                  placeholder="Useful context for people requesting a quote"
                />
              </label>
            </details>
            <div className="app-form-actions">
              <Action primary type="submit">
                Review provider IF
              </Action>
              <a href={provider ? providerUrl(provider.id) : "#providers"}>
                Cancel
              </a>
            </div>
            <p className="provider-boundary">
              Listing moves no funds. Testnet cWBTC has no monetary value.
            </p>
          </>
        )}
        {(error || action.error) && (
          <ErrorNotice message={error || action.error} />
        )}
      </fieldset>
    </form>
  );
}
export function MyProvider() {
  const remote = useRemote<{ provider: Provider | null }>("providers/mine");
  return (
    <AppShell market>
      <main className="app-page app-create provider-create">
        <a className="app-back" href="#providers">
          Back to providers
        </a>
        <div className="app-heading">
          <div>
            <h1>
              {remote.data?.provider
                ? "Your provider IF"
                : "Create a provider IF"}
            </h1>
          </div>
        </div>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {!remote.data && !remote.error && (
          <p role="status">Loading your provider terms…</p>
        )}
        {remote.data && (
          <ProviderEditor
            key={`${remote.data.provider?.id}:${remote.data.provider?.version}`}
            provider={remote.data.provider}
          />
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}

function AmountField({ id, title, currencyLabel, asset, options, value, required, onChange, onAsset, estimate }: {
  estimate?: string;
  id: string; title: string; currencyLabel: string; asset: PriceAsset; options: PriceAsset[];
  value: string; required: boolean; onChange: (text: string) => void; onAsset: (asset: PriceAsset) => void;
}) {
  return (
    <div className="exchange-amount">
      <label htmlFor={id}>{title}</label>
      {estimate && <button type="button" className="exchange-use-estimate"
        onClick={() => onChange(estimate)}>Use estimate</button>}
      <div>
        <input id={id} type="text" inputMode="decimal" placeholder="0.00" required={required} maxLength={24}
          aria-label={title + " · " + symbol(asset)} value={value} onChange={e => onChange(e.target.value)}
          aria-describedby={id === "exchange-receive" ? "quote-pricing-note" : undefined} />
        <div className="exchange-unit">
          <CurrencyMark asset={asset} />
          {options.length === 1 ? <span>{symbol(asset)}</span> :
            <select aria-label={currencyLabel} value={asset} onChange={e => onAsset(e.target.value as PriceAsset)}>
              {options.map(a => <option key={a} value={a}>{symbol(a)}</option>)}
            </select>}
        </div>
      </div>
    </div>
  );
}

function ProviderRequestForm({ provider, settlementAssets }: { provider: Provider; settlementAssets: string[] }) {
  const viable = provider.inputs.filter((asset) =>
    provider.outputs.some((o) => o.asset !== asset),
  );
  // A previous draft used a fee-inclusive input. Never reinterpret it as a larger order.
  const filter = new URLSearchParams(location.hash.split("?")[1]);
  const chosenFrom = viable.find(a => a === filter.get("from")) ??
    viable.find(a => a !== filter.get("to")) ?? viable[0];
  const chosenTo = provider.outputs.find(o => o.asset !== chosenFrom && o.asset === filter.get("to"))?.asset ??
    provider.outputs.find(o => o.asset !== chosenFrom)!.asset;
  const key = ["im-in-if.provider-request-net", provider.id, provider.version, chosenFrom, chosenTo].join(".");
  const [draft, setDraft] = useState(() =>
    readDraft(key, () => ({
      from: chosenFrom,
      to: chosenTo,
      amount: "",
      minimum: "",
      pricing: "market" as Pricing,
      fixedOutput: "",
      purpose: "order" as ExchangePurpose,
    })),
  );
  const action = useProviderAction(key + ".retry"),
    [error, setError] = useState("");
  const fixed = draft.pricing === "fixed";
  const supported = settlementAssets.includes(draft.from) && settlementAssets.includes(draft.to);
  const purpose = supported ? (draft.purpose ?? "order") : "watch";
  const direct = supported && purpose === "order";
  const watch = purpose === "watch";
  const exact = fixed && !watch;
  const prices = useRemote<PriceSnapshot>(exact ? null : "market", 15000);
  const output = provider.outputs.find(item => item.asset === draft.to)!;
  const estimate = exchangePreview(draft, provider.feeBps, exact, prices.error ? undefined : prices.data ?? undefined);
  let total: string | undefined;
  try { total = exchangeTotal(draft.amount, draft.from); } catch { /* Partial input is validated at submission. */ }
  let limitIssue: string | undefined;
  if (direct && draft.amount.trim()) {
    try {
      const amount = exchangeInput(draft.amount, draft.from);
      const payout = (exact ? draft.fixedOutput : draft.minimum).trim();
      // A blank field can be filled with the smallest transferable unit.
      const target = payout ? baseUnits(payout, PRICE_ASSETS[draft.to].decimals, true) : "1";
      if (target === "0") {
        limitIssue = "Enter a payout greater than zero.";
      } else {
        limitIssue = orderLimitIssue({
          from: draft.from, to: draft.to, amount, feeBps: provider.feeBps, available: output.available,
          target,
        });
      }
    } catch { /* Let the existing amount fields handle partial decimal input. */ }
  }
  const overCapacity = estimate.required !== undefined && estimate.required > BigInt(output.available);
  useEffect(() => writeDraft(key, draft), [key, draft]);
  return (
    <form
      className="provider-quote-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          if (limitIssue) return;
          const amount = exchangeInput(draft.amount, draft.from);
          const quote = await action.send<ProviderQuote>("estimate", {
            id: provider.id,
            version: provider.version,
            from: draft.from,
            to: draft.to,
            amount: String(amount),
            pricing: exact ? "fixed" : "market",
            ...(direct ? { execution: "fiber-held-v1" } : {}),
            ...(watch ? {watchOnly:true} : {}),
            ...(exact
              ? { fixedOutput: baseUnits(draft.fixedOutput, PRICE_ASSETS[draft.to].decimals) }
              : { minimum: draft.minimum.trim()
                  ? baseUnits(draft.minimum, PRICE_ASSETS[draft.to].decimals, true)
                  : "0" }),
          });
          if (quote) {
            if (quote.execution === "fiber-held-v1") location.assign(orderUrl(quote.id));
            else location.hash = quoteUrl(quote.id);
          }
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <fieldset disabled={action.pending || provider.state !== "open"}>
        <div className="exchange-ticket">
          <div className="exchange-entry">
            <fieldset className="exchange-purpose">
              <legend className="sr-only">What would you like to do?</legend>
              <div>
                {([["order","Currency exchange","Exchange"],["fit","Complete a room Fit","Room Fit"],["watch","Watch price","Watch price"]] as const).map(([value,label,short]) =>
                  <label key={value}>
                    <input type="radio" aria-label={label} name="exchange-purpose" checked={purpose === value} disabled={!supported && value !== "watch"}
                      onChange={() => setDraft({ ...draft, purpose: value })}/>
                    <span>{short}</span>
                  </label>)}
              </div>
            </fieldset>
            {!watch && <fieldset className="exchange-pricing">
              <legend>Pricing</legend>
              <div>
                {(["market", "fixed"] as const).map((pricing) => (
                  <label key={pricing}>
                    <input type="radio" name="pricing" checked={(draft.pricing ?? "market") === pricing}
                      onChange={() => setDraft({ ...draft, pricing })} />
                    <span>{pricing === "market" ? "Market price" : "Fixed amount"}</span>
                  </label>
                ))}
              </div>
            </fieldset>}
            <div className="exchange-amounts">
              <AmountField id="exchange-pay" title="Amount to exchange" currencyLabel="Pay with" asset={draft.from} options={viable}
                value={draft.amount} required onChange={amount => setDraft({...draft, amount})}
                onAsset={from => setDraft({...draft, from, amount: "", minimum: "", fixedOutput: "",
                  to: draft.to === from ? provider.outputs.find(o => o.asset !== from)!.asset : draft.to})} />
              <AmountField id="exchange-receive" title={exact ? "Receive exactly" : direct ? "Minimum you receive" : "Minimum to receive (optional)"}
                currencyLabel="Receive" asset={draft.to} options={provider.outputs.map(o => o.asset).filter(a => a !== draft.from)}
                value={exact ? draft.fixedOutput : draft.minimum} required={exact || direct}
                estimate={direct && !exact && !overCapacity ? estimate.net : undefined}
                onChange={value => setDraft({...draft, [exact ? "fixedOutput" : "minimum"]: value})}
                onAsset={to => setDraft({...draft, to, minimum: "", fixedOutput: ""})} />
            </div>
            <p id="quote-pricing-note">{watch ? supported ? "Track the price without holding funds." : "Only price watches are available for this pair."
              : purpose === "fit" ? "Use this exchange to complete a shared room proposal."
              : exact ? "The provider can accept or decline your exact payout."
              : "The order waits if the payout drops below your minimum."}</p>
          </div>
          <section className="exchange-summary" aria-label="Exchange summary">
            <div className="exchange-route" aria-hidden="true">
              <span>{symbol(draft.from)}</span>
              <svg viewBox="0 0 160 28" preserveAspectRatio="none" fill="none" stroke="currentColor">
                <path opacity=".45" d="M0 8h48l12 12h40l12-12h48M0 20h48L60 8h40l12 12h48"/>
                <path d="M0 14h160m-6-5 5 5-5 5"/>
                <path fill="currentColor" d="m80 10 4 4-4 4-4-4z"/>
              </svg>
              <span>{symbol(draft.to)}</span>
            </div>
            <div className="exchange-estimate" aria-live="polite" aria-atomic="true">
              <h2>{exact ? "Requested payout" : "Estimated payout"}</h2>
              <strong>{estimate.net ?? "—"} <small>{symbol(draft.to)}</small></strong>
              <p data-warning={!!limitIssue || !!estimate.below || overCapacity}>{limitIssue ?? estimate.note ?? (estimate.below ? "Below your minimum at this price." :
                overCapacity ? "Above the provider’s available amount." :
                exact ? "After fees, subject to approval." : "After fees at the current market price.")}</p>
            </div>
            <dl>
              <div><dt>Provider fee</dt><dd>{provider.feeBps / 100}%</dd></div>
              <div><dt>Success fee</dt><dd>{exchangeFee(draft.from, draft.to)}</dd></div>
              <div><dt>Available</dt><dd>{money(output.available, draft.to)}</dd></div>
              <div className="exchange-total" aria-live="polite"><dt>{watch ? "Estimated total" : "Total you pay"}</dt><dd>{total ?? "—"} {symbol(draft.from)}</dd></div>
            </dl>
            {!limitIssue && (error || action.error) && <ErrorNotice message={error || action.error} />}
            <Action primary type="submit" disabled={!!limitIssue}>
              {provider.state !== "open" ? "New requests paused" : action.pending ? "Opening…" : direct ? "Review order" : watch ? "Watch this price" :
                exact ? "Send fixed offer" : "Review market quote"}
            </Action>
          </section>
        </div>
      </fieldset>
      <div className="exchange-foot">
        <details>
          <summary>Capacity and settlement</summary>
          <p>The provider declares availability. Each payment needs approval and a working Fiber route.</p>
          <Inventory provider={provider} />
        </details>
        <TestAssetNotice symbols={[draft.from, draft.to]} marketReference={!exact} />
      </div>
    </form>
  );
}
export function ProviderDetail({ id }: { id: string }) {
  const remote = useRemote<Provider & { settlementAssets?: string[] }>(
      "provider?id=" + encodeURIComponent(id),
      3000,
    ),
    provider = remote.data;
  const action = useProviderAction(`im-in-if.provider-pause.${id}`);
  return (
    <AppShell market>
      <main className="app-page provider-detail">
        <a className="app-back" href="#providers">
          All provider IFs
        </a>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {!provider && !remote.error && (
          <p role="status">Loading provider terms…</p>
        )}
        {provider && (
          <>
            <div className="exchange-heading">
              <h1>{provider.name}</h1>
              <span data-open={provider.state === "open"}>
                {provider.state === "open" ? "Open for requests" : "New requests paused"}
              </span>
              {provider.note && <p>{provider.note}</p>}
            </div>
            {provider.own ? (
              <section className="provider-detail-main">
                <div className="provider-flow">
                  <div><small>I accept</small><AssetList values={provider.inputs} /></div>
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M3 12h18m-6-6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
                  <div><small>I send</small><AssetList values={provider.outputs.map(o => o.asset)} /></div>
                </div>
                <div className="provider-owner-actions">
                  <a className="ui-action ui-primary" href="#providers/mine">
                    Edit your terms
                  </a>
                  <Action
                    danger={provider.state === "open"}
                    disabled={action.pending || !!remote.error}
                    onClick={async () => {
                      if (
                        await action.send("pause", {
                          id,
                          version: provider.version,
                          paused: provider.state === "open",
                        })
                      )
                        remote.refresh();
                    }}
                  >
                    {provider.state === "open"
                      ? "Pause new requests"
                      : "Reopen requests"}
                  </Action>
                  <a
                    className="app-back"
                    href={`#providers/requests?provider=${encodeURIComponent(id)}`}
                  >
                    Incoming orders
                  </a>
                  {action.error && <ErrorNotice message={action.error} />}
                  <p className="provider-boundary">
                    Pausing stops new reservations. Existing reservations keep
                    their exact terms until released or expired.
                  </p>
                </div>
                <Inventory provider={provider} />
                <TestAssetNotice symbols={[...provider.inputs,...provider.outputs.map(o=>o.asset)]} marketReference={false} />
              </section>
            ) : remote.error ? (
              <p>Refresh to verify these terms before requesting a quote.</p>
            ) : (
              <ProviderRequestForm key={provider.id + ":" + provider.version + ":" + location.hash} provider={provider} settlementAssets={provider.settlementAssets ?? []} />
            )}
          </>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
function quoteStateLabel(quote: ProviderQuote, state = quote.state) {
  switch (state) {
    case "cancelled": return "Released";
    case "expired": return "Expired";
    case "held": return "Reserved";
    case "committed": return "Fit in progress";
    case "fulfilled": return "Payouts verified";
    case "quoted": return quote.pricing === "fixed"
      ? (quote.fixedAccepted ? "Fixed offer accepted" : "Awaiting provider")
      : "Market quote";
  }
}

function reviewGuidance(quote: ProviderQuote, state: ProviderQuote["state"], marketMissing: boolean, belowMinimum: boolean) {
  switch (state) {
    case "expired": return "These terms expired. The amounts above are from the saved request.";
    case "cancelled": return "This request was released. The amounts above are from the saved request.";
    case "fulfilled": return "Open the currency Fit to check the individual payment and fee receipts.";
    case "committed": return "Continue in the currency Fit to check payment progress.";
    case "held": {
      const time = new Date(quote.expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const next = quote.fitId ? "Open the currency Fit to review it." : quote.providerOwn
        ? "The customer can now prepare the currency Fit." : "Prepare the Fit for both people to approve.";
      return <>These amounts are held until <time dateTime={quote.expiresAt}>{time}</time>. {next}</>;
    }
  }
  if (state === "quoted" && !quote.pricing) return "These are the original quote’s terms. Open a live quote for today’s price.";
  if (marketMissing) return "Waiting for a fresh market price. The quote checks again automatically.";
  if (belowMinimum) return "Waiting for the market to reach " + money(quote.minimum, quote.conversion.to) + " after fees.";
  if (quote.watchOnly) return "Your price watch updates automatically. You can place a separate exchange order from the provider.";
  if (quote.pricing === "fixed" && !quote.fixedAccepted) {
    if (quote.providerOwn && !quote.canAcceptFixed && quote.unavailableReason) return quote.unavailableReason;
    return quote.providerOwn
      ? "Accept the customer’s exact terms to let them reserve. Funds stay in your wallet."
      : "Waiting for the provider to accept your exact amounts.";
  }
  if (quote.unavailableReason) return quote.unavailableReason;
  if (quote.providerOwn) return "The customer can reserve these amounts when ready.";
  if (quote.pricing === "fixed") return "The provider accepted your offer. Reserving holds these amounts for 30 minutes. Payment comes later.";
  return "This price follows the market. Reserving holds these amounts for 30 minutes. Payment comes later.";
}

function QuoteBreakdown({ quote, hideMarket }: { quote: ProviderQuote; hideMarket: boolean }) {
  const c = quote.conversion;
  const fixed = quote.pricing === "fixed";
  return (
    <details className="quote-breakdown">
      <summary>Fee breakdown and pricing</summary>
      <dl className="provider-quote-amounts">
        <div><dt>Amount to exchange</dt><dd>{money(c.input, c.from)}</dd></div>
        {!hideMarket && <>
          <div><dt>Output before fees</dt><dd>{money(c.grossOutput, c.to)}</dd></div>
          <div><dt>Provider fee · {c.feeBps / 100}%</dt><dd>{money(c.providerFee, c.to)}</dd></div>
        </>}
        <div><dt>Success fee</dt><dd>{quote.feeAmount ? money(String(quote.feeAmount), "CKB") : "None"}</dd></div>
      </dl>
      <p>{c.from === "CKB" ? "The success fee is included in the customer’s total and comes from the provider’s gross CKB payout." :
        c.to === "CKB" ? "The customer receives the CKB payout after the fee deduction." : "There is no CKB payout on this route."}
        {" "}The success fee is collected only after a completed Fit.</p>
      {!fixed && !hideMarket && c.prices.length > 0 && (
        <details className="quote-evidence">
          <summary>Price sources</summary>
          {c.prices.map((point) => (
            <div key={point.asset}>
              <h3>{point.asset}</h3>
              {point.sources.map((s) => (
                <p key={s.provider}>{s.provider} · USD {(Number(s.usdE12) / 1e12).toFixed(8)} ·{" "}
                  <time dateTime={s.updatedAt}>{new Date(s.updatedAt).toLocaleString()}</time></p>
              ))}
            </div>
          ))}
        </details>
      )}
    </details>
  );
}

export function ProviderQuoteReview({ id }: { id: string }) {
  const remote = useRemote<ListedQuote>("providers/quote/live?id=" + encodeURIComponent(id), 15_000);
  const quote = remote.data;
  const action = useProviderAction("im-in-if.provider-quote-action." + id);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const onReturn = () => { if (!document.hidden) remote.refresh(); };
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [remote.refresh]);
  const timedOut = (quote?.state === "held" || quote?.state === "quoted") &&
    !!quote.expiresAt && Date.parse(quote.expiresAt) <= now;
  const state = timedOut ? "expired" : quote?.state;
  const closed = state === "expired" || state === "cancelled";
  const legacy = state === "quoted" && !quote?.pricing;
  const renewable = closed || legacy;
  const provider = useRemote<Provider>(renewable && quote?.own
    ? "provider?id=" + encodeURIComponent(quote.provider) : null);
  const fixed = quote?.pricing === "fixed";
  const liveMarket = state === "quoted" && quote?.pricing === "market";
  const marketMissing = !!quote && liveMarket && (!!remote.error || !!quote.marketError ||
    Date.parse(quote.conversion.expiresAt) <= now);
  const missingSavedPrice = closed && quote?.pricing === "market" && quote.conversion.grossOutput === "0";
  const amounts = quote ? customerAmounts(quote) : null;
  const belowMinimum = !!quote && !!amounts && liveMarket && !marketMissing &&
    BigInt(amounts.receive) < BigInt(quote.minimum);
  const waitingApproval = fixed && state === "quoted" && !quote?.fixedAccepted;
  const needsApproval = waitingApproval && quote?.providerOwn;
  const canHold = !!quote?.canReserve && state === "quoted" && !legacy && !waitingApproval &&
    !marketMissing && !belowMinimum;
  const canRenew = !!provider.data && provider.data.state === "open" && !!quote &&
    provider.data.inputs.includes(quote.conversion.from) &&
    provider.data.outputs.some((o) => o.asset === quote.conversion.to);
  const title = closed ? "No exchange made" : quote?.watchOnly ? "Your price watch" : state === "held" ? "Exchange terms reserved" :
    state === "fulfilled" ? "Exchange payouts verified" : state === "committed" ? "Exchange in progress" :
    fixed ? "Fixed exchange offer" : legacy ? "Saved quote" : "Market quote";
  async function confirm(actionName: "reserve" | "accept-fixed") {
    if (!quote?.termsKey) return;
    await action.send(actionName, { id, termsKey: quote.termsKey, confirm: true });
    remote.refresh();
  }
  async function seePrice() {
    if (!quote || !canRenew || !provider.data) return;
    const next = await action.send<ProviderQuote>("estimate", {
      id: quote.provider, version: provider.data.version, from: quote.conversion.from,
      to: quote.conversion.to, amount: quote.conversion.input, pricing: "market",
      minimum: fixed ? (quote.fixedOutput ?? quote.minimum) : quote.minimum,
      ...(quote.watchOnly ? {watchOnly:true} : {}),
    });
    if (next) location.hash = quoteUrl(next.id);
  }
  return (
    <AppShell market>
      <main className="app-page provider-quote-page">
        <a className="app-back" href={quote?.providerOwn ? "#providers/requests?role=incoming" : "#providers/requests"}>Back to currency requests</a>
        {remote.error && <ErrorNotice message={remote.error} retry={remote.refresh} />}
        {!quote && !remote.error && <p role="status">Loading your quote…</p>}
        {quote?.execution && <section className="app-empty order-entry" aria-label="Currency order">
          <h1>{orderLabel(quote.orderStatus)}</h1>
          <p>{quote.pricing === "fixed" ? "Fixed exchange" : "Market order"} with {quote.providerName}</p>
          <p>{quote.pricing === "fixed" ? "Customer receives " : "Minimum after fees "}{money(quote.fixedOutput ?? quote.minimum, quote.conversion.to)}</p>
          {quote.orderStatus ? <a className="ui-action ui-primary" href={orderUrl(id)}>Open order</a>
            : quote.own ? <Action primary disabled={starting} onClick={async()=>{
                setStarting(true); setStartError("");
                try { await api("currency-orders/start",{id}); location.assign(orderUrl(id)); }
                catch (err) { setStartError((err as Error).message); setStarting(false); }
              }}>Continue order</Action> : <p>The customer is still preparing this order.</p>}
          {startError && <ErrorNotice message={startError}/>}
        </section>}
        {quote && !quote.execution && state && amounts && <>
          <div className="app-heading"><div>
            <h1>{title}</h1>
            <p>{quote.providerOwn ? "Request to " : "With "}<a href={providerUrl(quote.provider)}>{quote.providerName}</a></p>
          </div></div>
          <div className="quote-review-surface">
            <div className="quote-review-main">
              <div className="quote-line-label">
                <span>{renewable ? "Saved estimate" : state === "quoted"
                  ? fixed ? "Proposed terms" : "Market estimate" : "Agreed terms"}</span>
                <span>{closed ? quoteStateLabel(quote, state) : state === "held" ? "Reserved" :
                  state === "quoted" && fixed && quote.fixedAccepted ? "Provider accepted" : null}</span>
              </div>
              <dl className="quote-exchange-totals">
                <div><dt>{closed ? "Proposed payment" : quote.providerOwn ? "Customer pays" : "You pay"}</dt>
                  <dd>{money(amounts.give, quote.conversion.from)}</dd></div>
                <div><dt>{closed ? "Proposed payout" : quote.providerOwn ? "Customer receives" : "You receive"} after fees</dt>
                  <dd>{missingSavedPrice ? "No price recorded" : marketMissing ? "Price unavailable" : money(amounts.receive, quote.conversion.to)}</dd></div>
              </dl>
              <p className="quote-fees">{quote.conversion.feeBps / 100}% provider fee
                {quote.feeAmount > 0 && " · " + money(String(quote.feeAmount), "CKB") + " success fee"}</p>
              <div className="quote-next">
                <div className="quote-message" role="status">
                  <p>{reviewGuidance(quote, state, marketMissing, belowMinimum)}</p>
                </div>
                {quote.watchOnly && !closed && <a className="app-back" href={providerUrl(quote.provider)}>Back to provider</a>}
                {action.error && <ErrorNotice message={action.error} />}
                {canHold && <Action primary disabled={action.pending || remote.loading || !!remote.error || !quote.termsKey}
                  onClick={() => void confirm("reserve")}>{action.pending ? "Saving…" : "Reserve for 30 minutes"}</Action>}
                {needsApproval && <Action primary
                  disabled={action.pending || remote.loading || !!remote.error || !quote.termsKey || !quote.canAcceptFixed}
                  onClick={() => void confirm("accept-fixed")}>{action.pending ? "Saving…" : "Accept fixed offer"}</Action>}
                {quote.own && renewable && <>
                  {provider.error && <ErrorNotice message={provider.error} retry={provider.refresh} />}
                  <Action primary disabled={action.pending || provider.loading || !!provider.error || !canRenew}
                    onClick={() => void seePrice()}>{action.pending ? "Checking price…" : "See live price again"}</Action>
                  {provider.data && !canRenew && <p>This provider is no longer offering this route. <a href="#providers">Browse providers</a></p>}
                </>}
                {state === "held" && quote.own && !quote.fitId && <a className="ui-action ui-primary"
                  href={"#currency-fits/new?quote=" + encodeURIComponent(id)}>Prepare a currency Fit</a>}
                {((state === "held" && quote.fitId) || state === "committed" || state === "fulfilled") &&
                  <a className="ui-action ui-primary" href={quote.fitId ? currencyFitUrl(quote.fitId) : "#currency-fits"}>
                    {quote.fitId ? "Open currency Fit" : "Open your currency Fits"}
                  </a>}
              </div>
            </div>
            <div className="quote-review-details">
              {BigInt(quote.minimum) > 0n && !fixed && <p className="quote-target">
                Minimum after fees <strong>{money(quote.minimum, quote.conversion.to)}</strong></p>}
              <QuoteBreakdown quote={quote} hideMarket={marketMissing || missingSavedPrice} />
              <TestAssetNotice symbols={[quote.conversion.from, quote.conversion.to]} marketReference={!fixed} />
              {quote.canCancel && !closed && <Action danger={state === "held" || fixed} className="quote-release" disabled={action.pending || !!remote.error}
                onClick={async () => { if (await action.send("cancel", { id })) remote.refresh(); }}>
                {state === "held" ? "Release reservation" : fixed ? quote.providerOwn && !quote.fixedAccepted ? "Decline offer" : "Cancel offer" : "Close quote"}
              </Action>}
            </div>
          </div>
        </>}
        <PageFooter />
      </main>
    </AppShell>
  );
}
function QuoteHistoryRow({ quote }: { quote: ListedQuote }) {
  const { from, to, input, netOutput } = quote.conversion;
  const { give, receive } = customerAmounts(quote);
  const incoming = quote.providerOwn;
  const market = quote.pricing === "market";
  const pendingPrice = market && (quote.state === "quoted" || quote.conversion.grossOutput === "0");
  const done = quote.orderStatus === "complete" || quote.state === "fulfilled";
  const waitingForYou = incoming && (quote.orderStatus === "awaiting-provider" ||
    (!quote.execution && quote.state === "quoted" && quote.pricing === "fixed" && !quote.fixedAccepted));
  const status = waitingForYou ? "Review needed" :
    quote.execution ? (quote.orderStatus === "draft" && quote.own ? "Ready for review" : orderLabel(quote.orderStatus)) :
    quote.state === "cancelled" || quote.state === "expired" ? quoteStateLabel(quote) :
    quote.watchOnly ? "Price watch" : quoteStateLabel(quote);
  const outgoingAsset = incoming ? to : from;
  const incomingAsset = incoming ? from : to;
  const send = incoming ? (pendingPrice ? symbol(to) : money(netOutput, to)) : money(give, from);
  const get = incoming ? money(input, from) : pendingPrice
    ? (quote.minimum !== "0" ? "Min. " + money(quote.minimum, to) : symbol(to))
    : money(receive, to);
  const date = new Date(quote.created).toLocaleString([], {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return (
    <li>
      <a className="desk-request" href={quote.execution && quote.orderStatus ? orderUrl(quote.id) + (done ? "&receipt=1" : "") : quoteUrl(quote.id)}>
        <div className="desk-request-title">
          <h2>{incoming ? (quote.pricing === "fixed" ? "Fixed offer" : "Market request") + " #" + quote.id.slice(0, 6) : quote.providerName}</h2>
          <span data-state={done ? "done" : waitingForYou ? "review" : undefined}>{status}</span>
        </div>
        <dl className="desk-route">
          <div><dt>{done ? "You sent" : incoming && pendingPrice ? "At market price" : "You send"}</dt>
            <dd><CurrencyMark asset={outgoingAsset} />{send}</dd></div>
          <div><dt>{done ? "You received" : "You receive"}</dt>
            <dd><CurrencyMark asset={incomingAsset} />{get}</dd></div>
        </dl>
        <div className="desk-request-meta">
          <time dateTime={quote.created}>{date}</time>
          <span>{incoming ? quote.providerName : (quote.watchOnly ? "Watch" : market ? "Market" : quote.pricing === "fixed" ? "Fixed" : "Quote") + " · #" + quote.id.slice(0, 6)}</span>
        </div>
        <span className="desk-open">{quote.execution && quote.orderStatus ? done ? "View receipt" : "Open order" : "Review"}
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M2 8h12m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </span>
      </a>
    </li>
  );
}

export function ProviderRequests({ params }: { params: URLSearchParams }) {
  const incoming = params.get("role") === "incoming" || !!params.get("provider");
  const query = new URLSearchParams({ offset: params.get("offset") ?? "0", role: incoming ? "incoming" : "outgoing" });
  if (params.get("provider")) query.set("provider", params.get("provider")!);
  const remote = useRemote<ReturnType<ProviderService["quotes"]>>(
    "providers/quotes?" + query, 3000,
  );
  return (
    <AppShell market>
      <main className="app-page currency-page currency-requests">
        <div className="app-heading">
          <h1>Currencies</h1>
          <a className="desk-link" href="#providers/mine">Your provider IF</a>
        </div>
        <CurrencyNavigation section="requests" />
        <nav className="desk-folders" aria-label="Your requests">
          <a href="#providers/requests" aria-current={!incoming ? "page" : undefined}>
            My exchanges <span>{remote.data?.counts.outgoing ?? "—"}</span>
          </a>
          <a href="#providers/requests?role=incoming" aria-current={incoming ? "page" : undefined}>
            Incoming orders <span>{remote.data?.counts.incoming ?? "—"}</span>
          </a>
        </nav>
        <p className="desk-explain">{incoming ? "Requests made to your listing." : "Orders, quotes and price watches you created."}</p>
        {remote.error && <ErrorNotice message={remote.error} retry={remote.refresh} />}
        {!remote.data && !remote.error && <p role="status">Loading requests…</p>}
        {remote.data && <>
          {remote.data.items.length ? (
            <ul className="provider-request-list">
              {remote.data.items.map(quote => <QuoteHistoryRow key={quote.id} quote={quote} />)}
            </ul>
          ) : remote.data.offset ? <p>No requests on this page.</p> : (
            <div className="app-empty">
              <h2>{incoming ? "No incoming orders" : "No exchanges yet"}</h2>
              <p>{incoming ? "When someone requests an exchange from your listing, you can review it here." :
                "Find someone who offers the currency you want."}</p>
              <a className="ui-action ui-primary" href={incoming ? "#providers/mine" : "#providers"}>
                {incoming ? "Manage your provider IF" : "Find a provider"}
              </a>
            </div>
          )}
          {(remote.data.offset > 0 || remote.data.total > remote.data.limit) &&
            <Pagination {...remote.data} disabled={remote.loading} change={offset => updateQuery({ offset })} />}
        </>}
        <PageFooter />
      </main>
    </AppShell>
  );
}
