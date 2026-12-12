import { TestAssetNotice } from "./TestAssetNotice";
import { useEffect, useRef, useState } from "react";
import type {
  Provider,
  ProviderQuote,
  Providers as ProviderService,
} from "../market/providers";
import { PRICE_ASSETS } from "../market/prices";
import type { PriceAsset } from "../market/prices";
import { baseUnits, humanUnits, feeBasisPoints } from "../market/units";
import { Action, GlassPanel } from "../design/system";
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
import { CurrencyChoice } from "./Market";
import { CurrencyNavigation } from "./CurrencyNavigation";
import "./providers.css";
const assets = Object.keys(PRICE_ASSETS) as PriceAsset[];
const providerUrl = (id: string) => `#providers/${encodeURIComponent(id)}`;
const quoteUrl = (id: string) => `#providers/quote/${encodeURIComponent(id)}`;
const money = (value: string, asset: PriceAsset) =>
  `${humanUnits(value, PRICE_ASSETS[asset].decimals)} ${asset}`;
function useProviderAction(key: string) {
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
    if (pending) return null;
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
      setPending(false);
    }
  }
  return { pending, error, send, failedAction, clearError: () => setError("") };
}
function PlanningNote() {
  return (
    <p className="provider-boundary">
      Planning terms · capacity is declared by the provider, not verified funds.
      Settlement requires configured exact assets and available Fiber routes.
    </p>
  );
}
function Inventory({ provider }: { provider: Provider }) {
  return (
    <section className="provider-inventory" aria-label="Shared output capacity">
      <div className="assist-section-title">
        <h2>One shared pool.</h2>
        <span>Declared capacity</span>
      </div>
      <ul>
        {provider.outputs.map((output) => (
          <li key={output.asset}>
            <div>
              <strong>{output.asset}</strong>
              <span>{money(output.available, output.asset)} available</span>
            </div>
            <dl>
              <div>
                <dt>Total capacity</dt>
                <dd>{money(output.capacity, output.asset)}</dd>
              </div>
              <div>
                <dt>Reserved across all branches</dt>
                <dd>{money(output.reserved, output.asset)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <p>
        Every accepted input currency draws from these same output pools.
        Planning reservations expire with their quotes. Approved Fits keep
        capacity held until payouts are verified.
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
      <main className="app-page provider-directory">
        <div className="app-heading">
          <div>
            <h1>Find a currency provider</h1>
            <p>
              Choose someone who accepts the currency you have and offers the one you want.
            </p>
          </div>
          <a className="ui-action ui-primary" href="#providers/mine">
            Your provider IF
          </a>
        </div>
        <CurrencyNavigation section="providers" />
        <PlanningNote />
        <SearchBox
          label="Search providers"
          placeholder="Search provider names or notes…"
          value={q}
          onSearch={(q) => updateQuery({ q, offset: 0 })}
        />
        <div className="provider-filters">
          <label>
            Pay in
            <select
              value={from}
              onChange={(e) => updateQuery({ from: e.target.value, offset: 0 })}
            >
              <option value="">Any currency</option>
              {assets.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
          <label>
            Receive in
            <select
              value={to}
              onChange={(e) => updateQuery({ to: e.target.value, offset: 0 })}
            >
              <option value="">Any currency</option>
              {assets.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </label>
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
                {remote.data.items.map((provider) => (
                  <li key={provider.id}>
                    <a href={providerUrl(provider.id)}>
                      <div className="provider-result-title">
                        <h2>{provider.name}</h2>
                        <span>
                          {provider.own ? "Your IF · " : ""}
                          {provider.feeBps / 100}% provider fee
                        </span>
                      </div>
                      {provider.note && <p>{provider.note}</p>}
                      <div className="provider-branches">
                        <span>
                          Receives{" "}
                          <strong>{provider.inputs.join(" / ")}</strong>
                        </span>
                        <span aria-hidden="true">→</span>
                        <span>
                          Releases{" "}
                          <strong>
                            {provider.outputs.map((o) => o.asset).join(" / ")}
                          </strong>
                        </span>
                      </div>
                      <div className="provider-result-foot">
                        <span>
                          {
                            provider.outputs.filter(
                              (o) => BigInt(o.available) > 0n,
                            ).length
                          }{" "}
                          outputs with available capacity
                        </span>
                        <span>View branches →</span>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="app-empty">
                <h2>
                  {q || from || to
                    ? "No providers match these conditions."
                    : "Your IF could be the missing currency."}
                </h2>
                <p>
                  {q || from || to
                    ? "Try another currency or provider name."
                    : "Publish the currencies you would accept and the capacity you could release. Each quote uses the same shared pool."}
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
                <dd>{draft.fee}% at market reference rates</dd>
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
                placeholder="Name your currency desk"
              />
            </label>
            <fieldset className="provider-checks">
              <legend>I would accept</legend>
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
                    <span>{asset}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="provider-output-fields">
              <legend>I could release · shared capacity</legend>
              {draft.outputs.map((output, index) => (
                <div key={output.asset}>
                  <label>
                    <input
                      type="checkbox"
                      checked={output.enabled}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          outputs: draft.outputs.map((o, i) =>
                            i === index
                              ? { ...o, enabled: e.target.checked }
                              : o,
                          ),
                        })
                      }
                    />
                    <span>{output.asset}</span>
                  </label>
                  <label className="provider-capacity">
                    <span className="sr-only">{output.asset} capacity</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      maxLength={24}
                      disabled={!output.enabled}
                      required={output.enabled}
                      value={output.capacity}
                      placeholder="Amount available"
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          outputs: draft.outputs.map((o, i) =>
                            i === index
                              ? { ...o, capacity: e.target.value }
                              : o,
                          ),
                        })
                      }
                    />
                  </label>
                </div>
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
            <p className="provider-boundary">
              Two sources set the market rate. Your fee is capped at 5%.
              Capacity is declared, not deposited. Testnet cWBTC uses a BTC reference; the test token has no monetary value.
            </p>
            <div className="app-form-actions">
              <Action primary type="submit">
                Review provider IF
              </Action>
              <a href={provider ? providerUrl(provider.id) : "#providers"}>
                Cancel
              </a>
            </div>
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
                ? "Your provider IF."
                : "Create a provider IF."}
            </h1>
            <p>Choose which currencies you will accept and how much of each currency you can pay out.</p>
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
function ProviderRequestForm({ provider }: { provider: Provider }) {
  const viable = provider.inputs.filter((asset) =>
    provider.outputs.some((o) => o.asset !== asset),
  );
  const key = `im-in-if.provider-request.${provider.id}.${provider.version}`;
  const [draft, setDraft] = useState(() =>
    readDraft(key, () => ({
      from: viable[0],
      to: provider.outputs.find((o) => o.asset !== viable[0])!.asset,
      amount: "",
      minimum: "",
    })),
  );
  const action = useProviderAction(key + ".retry"),
    [error, setError] = useState("");
  useEffect(() => writeDraft(key, draft), [key, draft]);
  return (
    <form
      className="provider-quote-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          const quote = await action.send<ProviderQuote>("estimate", {
            id: provider.id,
            version: provider.version,
            from: draft.from,
            to: draft.to,
            amount: baseUnits(draft.amount, PRICE_ASSETS[draft.from].decimals),
            minimum: draft.minimum.trim()
              ? baseUnits(draft.minimum, PRICE_ASSETS[draft.to].decimals, true)
              : "0",
          });
          if (quote) location.hash = quoteUrl(quote.id);
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <fieldset disabled={action.pending || provider.state !== "open"}>
        <CurrencyChoice
          label="I would pay in"
          options={viable}
          value={draft.from}
          change={(from) =>
            setDraft({
              ...draft,
              from,
              minimum: draft.to === from ? "" : draft.minimum,
              to:
                draft.to === from
                  ? provider.outputs.find((o) => o.asset !== from)!.asset
                  : draft.to,
            })
          }
        />
        <label>
          Amount in {draft.from}
          <input
            type="text"
            inputMode="decimal"
            required
            maxLength={24}
            value={draft.amount}
            onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
          />
        </label>
        <CurrencyChoice
          label="I would receive"
          options={provider.outputs.map((o) => o.asset)}
          value={draft.to}
          exclude={draft.from}
          change={(to) => setDraft({ ...draft, to, minimum: "" })}
        />
        <label>
          Minimum after all fees · {draft.to}
          <input
            type="text"
            inputMode="decimal"
            maxLength={24}
            value={draft.minimum}
            onChange={(e) => setDraft({ ...draft, minimum: e.target.value })}
            placeholder="Optional · no minimum"
          />
        </label>
        <p className="provider-boundary">
          {provider.feeBps / 100}% provider fee. A CKB recipient pays the
          separate 10 CKB success fee. CKB output minimums include both fees;
          CKB input needs 10 CKB extra funding. A quote does not reserve
          capacity.
        </p>
        {(error || action.error) && (
          <ErrorNotice message={error || action.error} />
        )}
        <Action primary type="submit">
          {action.pending ? "Checking market rates…" : "Review a quote"}
        </Action>
      </fieldset>
    </form>
  );
}
export function ProviderDetail({ id }: { id: string }) {
  const remote = useRemote<Provider>(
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
            <div className="app-heading">
              <div>
                <h1>{provider.name}</h1>
                <p>
                  {provider.note ||
                    "Choose what you will pay and what you want to receive. Review the quote before reserving."}
                </p>
              </div>
              <span className="assist-label">
                {provider.state === "open"
                  ? "Open for planning"
                  : "New requests paused"}{" "}
                · revision {provider.version}
              </span>
            </div>
            <PlanningNote />
            <div className="provider-detail-layout">
              <section className="provider-detail-main">
                <div className="provider-flow">
                  <div>
                    <span>If I receive</span>
                    <strong>{provider.inputs.join(" / ")}</strong>
                  </div>
                  <span aria-hidden="true">→</span>
                  <div>
                    <span>I can release</span>
                    <strong>
                      {provider.outputs.map((o) => o.asset).join(" / ")}
                    </strong>
                  </div>
                </div>
                <Inventory provider={provider} />
                {provider.own && (
                  <div className="provider-owner-actions">
                    <a className="ui-action ui-primary" href="#providers/mine">
                      Edit your terms
                    </a>
                    <Action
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
                      Review requests
                    </a>
                    {action.error && <ErrorNotice message={action.error} />}
                    <p className="provider-boundary">
                      Pausing stops new reservations. Existing reservations keep
                      their exact terms until released or expired.
                    </p>
                  </div>
                )}
              </section>
              <GlassPanel
                label={
                  provider.own
                    ? "Provider next step"
                    : "Choose a currency branch"
                }
              >
                <div className="provider-inspector">
                  <h2>
                    {provider.own
                      ? "Your terms are ready to share."
                      : "Choose your branch."}
                  </h2>
                  {provider.own ? (
                    <>
                      <p>
                        Other participants can review a market quote and reserve
                        your declared capacity. Use a separate browser profile
                        to try the requester’s view.
                      </p>
                      <a
                        className="ui-action"
                        href={`#providers/requests?provider=${encodeURIComponent(id)}`}
                      >
                        Your requests
                      </a>
                    </>
                  ) : remote.error ? (
                    <p>
                      Refresh to verify these terms before requesting a quote.
                    </p>
                  ) : (
                    <ProviderRequestForm
                      key={provider.version}
                      provider={provider}
                    />
                  )}
                  <TestAssetNotice symbols={[...provider.inputs,...provider.outputs.map(o=>o.asset)]} />
                  <p className="provider-boundary">
                    A held quote can become a currency Fit when both exact assets and routes are configured. No money moves from this screen.
                  </p>
                </div>
              </GlassPanel>
            </div>
          </>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
export function ProviderQuoteReview({ id }: { id: string }) {
  const remote = useRemote<ProviderQuote>(
      "providers/quote?id=" + encodeURIComponent(id),
      2000,
    ),
    quote = remote.data;
  const action = useProviderAction(`im-in-if.provider-quote-action.${id}`),
    [confirm, setConfirm] = useState(false),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (
      action.error &&
      ((action.failedAction === "reserve" && quote?.state === "held") ||
        (action.failedAction === "cancel" && quote?.state === "cancelled"))
    )
      action.clearError();
  }, [quote?.state, action.error, action.failedAction]);
  const expired =
      !!quote &&
      Date.parse(quote.expiresAt) <= now &&
      (quote.state === "quoted" || quote.state === "held"),
    state = expired ? "expired" : quote?.state;
  return (
    <AppShell market>
      <main className="app-page provider-quote-page">
        <a
          className="app-back"
          href={quote ? providerUrl(quote.provider) : "#providers"}
        >
          Back to provider
        </a>
        <div className="app-heading">
          <div>
            <h1>
              {state === "held"
                ? "Capacity reserved."
                : quote?.providerOwn
                  ? "Review this request."
                  : "Review the currency terms."}
            </h1>
            <p>
              {state === "held"
                ? "This holds declared capacity until expiry. It does not lock or move funds."
                : quote?.providerOwn
                  ? "These are the requester’s proposed input, fee and output amounts."
                  : "Check the exact input, provider fee and output before reserving."}
            </p>
          </div>
          {state && (
            <span className="assist-label">
              {state === "held"
                ? "Reserved for planning"
                : state === "quoted"
                  ? "Not reserved"
                  : state === "cancelled"
                    ? "Released"
                    : state === "committed"
                      ? "Committed to a Fit"
                      : state === "fulfilled"
                        ? "Payouts verified"
                        : "Expired"}
            </span>
          )}
        </div>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {!quote && !remote.error && <p role="status">Loading your quote…</p>}
        {quote && (
          <div className="provider-quote-layout">
            <GlassPanel label="Exact reference quote">
              <section className="provider-inspector">
                <span className="assist-label">
                  {quote.providerName} · revision {quote.providerVersion}
                </span>
                <TestAssetNotice symbols={[quote.conversion.from,quote.conversion.to]} />
                <dl className="provider-quote-amounts">
                  <div>
                    <dt>
                      {quote.providerOwn
                        ? "Requester would pay"
                        : "You would pay"}
                    </dt>
                    <dd>
                      {money(
                        String(
                          BigInt(quote.conversion.input) +
                            (quote.conversion.from === "CKB"
                              ? 1000000000n
                              : 0n),
                        ),
                        quote.conversion.from,
                      )}
                    </dd>
                  </div>
                  {quote.conversion.from === "CKB" && (
                    <>
                      <div>
                        <dt>Net CKB to provider</dt>
                        <dd>{money(quote.conversion.input, "CKB")}</dd>
                      </div>
                      <div>
                        <dt>Protocol fee from provider’s gross payout</dt>
                        <dd>10 CKB</dd>
                      </div>
                    </>
                  )}
                  <div>
                    <dt>Reference output</dt>
                    <dd>
                      {money(quote.conversion.grossOutput, quote.conversion.to)}
                    </dd>
                  </div>
                  <div>
                    <dt>Provider fee · {quote.conversion.feeBps / 100}%</dt>
                    <dd>
                      −
                      {money(quote.conversion.providerFee, quote.conversion.to)}
                    </dd>
                  </div>
                  <div className="provider-net">
                    <dt>After provider fee</dt>
                    <dd>
                      {money(quote.conversion.netOutput, quote.conversion.to)}
                    </dd>
                  </div>
                  {quote.conversion.to === "CKB" && (
                    <>
                      <div>
                        <dt>Protocol fee on success</dt>
                        <dd>10 CKB</dd>
                      </div>
                      <div className="provider-net">
                        <dt>Final recipient net</dt>
                        <dd>
                          {BigInt(quote.conversion.netOutput) > 1000000000n
                            ? money(
                                quote.recipientNet ??
                                  String(
                                    BigInt(quote.conversion.netOutput) -
                                      1000000000n,
                                  ),
                                "CKB",
                              )
                            : "Below the success fee · request a new quote"}
                        </dd>
                      </div>
                    </>
                  )}
                  <div>
                    <dt>Recipient minimum</dt>
                    <dd>
                      {quote.minimum === "0"
                        ? "Not specified"
                        : money(quote.minimum, quote.conversion.to)}
                    </dd>
                  </div>
                </dl>
                <p className="provider-expiry">
                  {state === "expired" ? "Expired at" : "Expires at"}{" "}
                  <time dateTime={quote.expiresAt}>
                    {new Date(quote.expiresAt).toLocaleTimeString()}
                  </time>
                </p>
                {quote.unavailableReason && (
                  <p className="provider-boundary">{quote.unavailableReason}</p>
                )}
                {action.error && <ErrorNotice message={action.error} />}{" "}
                {quote.canReserve && !expired && !remote.error && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await action.send("reserve", { id, confirm }))
                        remote.refresh();
                    }}
                  >
                    <label className="provider-confirm">
                      <input
                        type="checkbox"
                        required
                        checked={confirm}
                        onChange={(e) => setConfirm(e.target.checked)}
                      />
                      <span>
                        I understand this reserves declared capacity only. It
                        does not reserve funds or authorize a payment.
                      </span>
                    </label>
                    <Action
                      primary
                      type="submit"
                      disabled={!confirm || action.pending}
                    >
                      {action.pending ? "Reserving…" : "Reserve this capacity"}
                    </Action>
                  </form>
                )}
                {quote.own && state === "held" && (
                  <a
                    className="ui-action ui-primary"
                    href={
                      "#currency-fits/new?quote=" + encodeURIComponent(quote.id)
                    }
                  >
                    Prepare a currency Fit
                  </a>
                )}
                {(state === "committed" || state === "fulfilled") && (
                  <a className="ui-action ui-primary" href="#currency-fits">
                    Open your currency Fits
                  </a>
                )}
                {quote.canCancel && !expired && (
                  <Action
                    disabled={action.pending || !!remote.error}
                    onClick={async () => {
                      if (await action.send("cancel", { id })) remote.refresh();
                    }}
                  >
                    {state === "held" ? "Release reservation" : "Discard quote"}
                  </Action>
                )}
                {quote.own &&
                  (expired ||
                    state === "cancelled" ||
                    (state === "quoted" && !quote.canReserve)) && (
                    <a
                      className="ui-action ui-primary"
                      href={providerUrl(quote.provider)}
                    >
                      Request a fresh quote
                    </a>
                  )}
                <a className="app-back" href="#providers/requests">
                  Your requests
                </a>
              </section>
            </GlassPanel>
            <section className="provider-quote-context">
              <h2>What this quote means.</h2>
              <p>
                Market rates came from two fresh, agreeing sources. The
                provider’s fee is capped at 5%; the net output has passed the
                recipient’s stated minimum.
              </p>
              <p>
                A reservation reduces the provider’s shared output capacity.
                Either side can release a planning hold; expiry restores it
                automatically. After everyone approves a Fit, capacity stays
                committed until verified payouts.
              </p>
              <div className="market-boundary">
                <h2>Payments remain separate.</h2>
                <p>
                  Preparing a Fit requires configured exact assets. Approval
                  checks each payment route; paying each leg still requires its
                  own authorization.
                </p>
                <p>
                  The separate 10 CKB success fee is shown above when CKB is
                  involved. It is collected only after verified payouts and
                  participant completion. No fee is taken for reserving.
                </p>
              </div>
              <details className="provider-price-evidence">
                <summary>Price evidence</summary>
                {quote.conversion.prices.map((point) => (
                  <div key={point.asset}>
                    <h3>{point.asset}</h3>
                    {point.sources.map((source) => (
                      <p key={source.provider}>
                        {source.provider} · $
                        {(Number(source.usdE12) / 1e12).toFixed(8)}
                        <br />
                        <time dateTime={source.updatedAt}>
                          {new Date(source.updatedAt).toLocaleString()}
                        </time>
                      </p>
                    ))}
                  </div>
                ))}
              </details>
            </section>
          </div>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
export function ProviderRequests({ params }: { params: URLSearchParams }) {
  const query = new URLSearchParams({ offset: params.get("offset") ?? "0" });
  if (params.get("provider")) query.set("provider", params.get("provider")!);
  const remote = useRemote<ReturnType<ProviderService["quotes"]>>(
    "providers/quotes?" + query,
    3000,
  );
  return (
    <AppShell market>
      <main className="app-page">
        <div className="app-heading">
          <div>
            <h1>Your currency requests.</h1>
            <p>
              Quotes and shared-capacity reservations, including requests made
              to your provider IF.
            </p>
          </div>
        </div>
        <CurrencyNavigation section="requests" />
        <PlanningNote />
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {!remote.data && !remote.error && (
          <p role="status">Loading requests…</p>
        )}
        {remote.data && (
          <>
            {remote.data.items.length ? (
              <ul className="provider-request-list">
                {remote.data.items.map((quote) => (
                  <li key={quote.id}>
                    <a href={quoteUrl(quote.id)}>
                      <div>
                        <span className="assist-label">
                          {quote.providerOwn
                            ? "Request to your IF"
                            : "Your request"}{" "}
                          ·{" "}
                          {quote.state === "held"
                            ? "Reserved for planning"
                            : quote.state}
                        </span>
                        <h2>{quote.providerName}</h2>
                        <p>
                          {money(quote.conversion.input, quote.conversion.from)}{" "}
                          →{" "}
                          {money(
                            quote.conversion.netOutput,
                            quote.conversion.to,
                          )}
                        </p>
                      </div>
                      <span>Review →</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="app-empty">
                <h2>No currency requests yet.</h2>
                <p>
                  Choose a provider and review its branch terms. A quote is
                  saved here before you decide whether to reserve.
                </p>
                <a className="ui-action ui-primary" href="#providers">
                  Explore provider IFs
                </a>
              </div>
            )}
            <Pagination
              {...remote.data}
              disabled={remote.loading}
              change={(offset) => updateQuery({ offset })}
            />
          </>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
