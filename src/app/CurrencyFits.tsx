import { checkoutTransfers, TREASURY } from "../matching/checkout";
import { TestAssetNotice } from "./TestAssetNotice";
import { humanUnits } from "../market/units";
import { SHANNONS_PER_CKB } from "../matching/fee";
import { PRICE_ASSETS } from "../market/prices";
import { AssetIdentity } from "./AssetIdentity";
import type { Lot } from "../matching/model";
import { useEffect, useState, useRef } from "react";
import type { CurrencyFit, ProviderSettlements } from "../market/settlement";
import type { ProviderQuote } from "../market/providers";
import type { Negotiation } from "../server/negotiation";
import type { FiberService } from "../payments/service";
import type { FiberAsset } from "../payments/assets";
import { Action, GlassPanel, amount } from "../design/system";
import {
  AppShell,
  ErrorNotice,
  PageFooter,
  Pagination,
  SearchBox,
  api,
  fitUrl,
  updateQuery,
  useRemote,
} from "./navigation";
import { CurrencyNavigation } from "./CurrencyNavigation";
import { FiberPayments } from "./FiberPayments";
import { assetAmount } from "./asset-display";
import "./currency-fits.css";
function planAmount(lot: Lot, assets: FiberAsset[]) {
  const asset = assets.find((a) => a.resource === lot.resource);
  return asset ? assetAmount(lot.quantity, asset) : amount(lot);
}
function PlanLots({ items, assets }: { items: Lot[]; assets: FiberAsset[] }) {
  return (
    <span className="ui-lots">
      {items.map((lot) => (
        <span key={lot.resource}>{planAmount(lot, assets)}</span>
      ))}
    </span>
  );
}
export const currencyFitUrl = (id: string) =>
  "#currency-fits/" + encodeURIComponent(id);
export function PrepareCurrencyFit({
  quote,
  params,
}: {
  quote: string;
  params: URLSearchParams;
}) {
  const remote = useRemote<ProviderQuote>(
      "providers/quote?id=" + encodeURIComponent(quote),
      2000,
    ),
    cap = useRemote<ReturnType<FiberService["capabilities"]>>("fiber/assets");
  const q = params.get("q") ?? "",
    offset = params.get("offset") ?? "0",
    openings = useRemote<ReturnType<Negotiation["list"]>>(
      "openings?" + new URLSearchParams({ mine: "1", q, offset }),
    );
  const [selected, setSelected] = useState<{
      id: string;
      title: string;
    } | null>(null),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const missing =
    remote.data && cap.data
      ? [remote.data.conversion.from, remote.data.conversion.to].filter(
          (s) => !cap.data!.assets.some((a) => a.symbol === s),
        )
      : [];
  async function prepare() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const p = await api<CurrencyFit>("currency-fits/create", {
        quote,
        opening: selected?.id ?? null,
      });
      location.hash = currencyFitUrl(p.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <AppShell market>
      <main className="app-page currency-prepare">
        <a
          className="app-back"
          href={"#providers/quote/" + encodeURIComponent(quote)}
        >
          Back to quote
        </a>
        <div className="app-heading">
          <div>
            <h1>How will you use this currency exchange?</h1>
            <p>
              Trade directly with the provider, or add their offer to a shared trade that needs this currency.
            </p>
          </div>
        </div>
        {[remote.error, cap.error].filter(Boolean).map((message, i) => (
          <ErrorNotice
            key={i}
            message={message}
            retry={() => {
              remote.refresh();
              cap.refresh();
            }}
          />
        ))}
        {error && <ErrorNotice message={error} />}
        {(!remote.data || !cap.data) && !remote.error && !cap.error && (
          <p role="status">Checking quote and assets…</p>
        )}
        {remote.data && cap.data && (
          <>
            <section
              className="currency-quote-summary"
              aria-label="Chosen quote"
            >
              <h2>{remote.data.providerName}</h2>
              <dl>
                <div>
                  <dt>Total you pay</dt>
                  <dd>
                    {humanUnits(
                      String(
                        BigInt(remote.data.conversion.input) +
                          (remote.data.conversion.from === "CKB"
                            ? BigInt(remote.data.feeAmount)
                            : 0n),
                      ),
                      PRICE_ASSETS[remote.data.conversion.from].decimals,
                    )}{" "}
                    {remote.data.conversion.from}
                  </dd>
                </div>
                <div>
                  <dt>You receive after fees</dt>
                  <dd>
                    {remote.data.conversion.to === "CKB" &&
                    BigInt(remote.data.conversion.netOutput) <= BigInt(remote.data.feeAmount)
                      ? "Below the success fee"
                      : humanUnits(
                          remote.data.recipientNet ??
                            String(
                              BigInt(remote.data.conversion.netOutput) -
                                (remote.data.conversion.to === "CKB"
                                  ? BigInt(remote.data.feeAmount)
                                  : 0n),
                            ),
                          PRICE_ASSETS[remote.data.conversion.to].decimals,
                        ) +
                        " " +
                        remote.data.conversion.to}
                  </dd>
                </div>
                <div>
                  <dt>Provider fee</dt>
                  <dd>
                    {remote.data.conversion.feeBps / 100}% · reflected above
                  </dd>
                </div>
              </dl>
              <p className="live-note">
                {[
                  remote.data.conversion.from,
                  remote.data.conversion.to,
                ].includes("CKB")
                  ? `Includes the ${remote.data.feeAmount / SHANNONS_PER_CKB} CKB success fee from the primary recipient’s gross payout.`
                  : "No CKB payout in this branch; no protocol fee."}{" "}
                An Opening’s full transfers are checked in the next review.
              </p>
            </section>
            <TestAssetNotice symbols={[remote.data.conversion.from,remote.data.conversion.to]} marketReference={remote.data.pricing !== "fixed"} />
            {missing.length > 0 && (
              <div className="currency-notice">
                <h2>{missing.join(" / ")} is not ready for payment.</h2>
                <p>
                  This local setup has no configured exact testnet asset for
                  that currency. Your quote stays available.{" "}
                  <a href="#network">View network readiness</a>.
                </p>
              </div>
            )}
            <label className="currency-option">
              <input
                type="radio"
                name="destination"
                checked={selected === null}
                onChange={() => setSelected(null)}
              />
              <span>
                <strong>Direct currency exchange</strong>
                <small>You and the provider review both payment legs.</small>
              </span>
            </label>
            <section className="currency-opening-picker">
              <h2>Or choose one of your Openings.</h2>
              <SearchBox
                value={q}
                label="Search your Openings"
                placeholder="Search shared conditions…"
                onSearch={(q) => updateQuery({ q, offset: 0 })}
              />
              {openings.error && (
                <ErrorNotice
                  message={openings.error}
                  retry={openings.refresh}
                />
              )}
              <ul>
                {openings.data?.items.map((o) => (
                  <li key={o.id}>
                    <label className="currency-option">
                      <input
                        type="radio"
                        name="destination"
                        checked={selected?.id === o.id}
                        disabled={o.stale}
                        onChange={() =>
                          setSelected({ id: o.id, title: o.title })
                        }
                      />
                      <span>
                        <strong>{o.title}</strong>
                        <small>
                          {o.members.length} participants ·{" "}
                          {o.stale
                            ? "Conditions changed"
                            : o.fit
                              ? "Already fits"
                              : "Needs a connection"}
                        </small>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              {openings.data?.items.length === 0 && (
                <p className="live-note">
                  No shared Openings match. You can still exchange directly.
                </p>
              )}
              {openings.data && (
                <Pagination
                  {...openings.data}
                  change={(offset) => updateQuery({ offset })}
                  disabled={openings.loading}
                />
              )}
            </section>
            <div className="currency-next">
              <p>
                <strong>
                  Destination: {selected?.title ?? "Direct currency exchange"}
                </strong>
              </p>
              {selected && (
                <Action onClick={() => setSelected(null)}>
                  Use direct exchange instead
                </Action>
              )}
              <p>
                Preparing a Fit checks the conditions. Everyone reviews and
                approves separately; no payment is sent.
              </p>
              <Action
                primary
                disabled={
                  pending ||
                  missing.length > 0 ||
                  !!remote.error ||
                  !!cap.error ||
                  remote.data.state !== "held"
                }
                onClick={() => void prepare()}
              >
                {pending ? "Checking conditions…" : "Prepare exact Fit"}
              </Action>
              {remote.data.state !== "held" && (
                <p role="status">
                  This quote is not reserved. Return to the quote for its
                  current status.
                </p>
              )}
            </div>
          </>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
export function CurrencyFits({ params }: { params: URLSearchParams }) {
  const remote = useRemote<ReturnType<ProviderSettlements["list"]>>(
    "currency-fits?offset=" + (params.get("offset") ?? "0"),
    4000,
  );
  return (
    <AppShell market>
      <main className="app-page">
        <div className="app-heading">
          <div>
            <h1>Your currency trades</h1>
            <p>
              Choose a trade to review its amounts, approve your part or see a payment receipt.
            </p>
          </div>
          <a className="ui-action" href="#network">
            Network readiness
          </a>
        </div>
        <CurrencyNavigation section="fits" />
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {!remote.data && !remote.error && (
          <p role="status">Loading your Fits…</p>
        )}
        {remote.data && (
          <>
            {remote.data.items.length ? (
              <ul className="provider-request-list">
                {remote.data.items.map((p) => (
                  <li key={p.id}>
                    <a href={currencyFitUrl(p.id)}>
                      <div>
                        <span>
                          {p.quoteTerms.state === "cancelled" || p.quoteTerms.state === "expired"
                            ? "No exchange made"
                            : p.state === "committed"
                            ? p.quoteTerms.state === "fulfilled"
                              ? "Payouts verified"
                              : "Ready for payment"
                            : p.reason
                              ? "Needs a fresh proposal"
                              : `${p.voters.length}/${p.members.length} approvals`}
                        </span>
                        <h2>{p.quoteTerms.providerName}</h2>
                        <p>
                          {p.quoteTerms.conversion.from} to{" "}
                          {p.quoteTerms.conversion.to} · {p.members.length}{" "}
                          participants
                        </p>
                      </div>
                      <span>Review →</span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="app-empty">
                <h2>A provider can complete the connection.</h2>
                <p>
                  Reserve a provider quote, then prepare it as an exact Fit.
                </p>
                <a className="ui-action ui-primary" href="#providers">
                  Find a provider
                </a>
              </div>
            )}
            <Pagination
              {...remote.data}
              change={(offset) => updateQuery({ offset })}
              disabled={remote.loading}
            />
          </>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
export function CurrencyFitReview({ id }: { id: string }) {
  const remote = useRemote<CurrencyFit>(
      "currency-fit?id=" + encodeURIComponent(id),
      3000,
    ),
    p = remote.data;
  const decisionHeading = useRef<HTMLHeadingElement>(null),
    paymentRegion = useRef<HTMLDivElement>(null);
  const [paymentStatus, setPaymentStatus] = useState("");
  function jump() {
    const target =
      p?.state === "committed"
        ? paymentRegion.current
        : decisionHeading.current;
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
  }
  const [pending, setPending] = useState(""),
    [error, setError] = useState(""),
    [confirmed, setConfirmed] = useState(false),
    [failedAction, setFailedAction] = useState(""),
    [notice, setNotice] = useState(""),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (
      p &&
      error &&
      ((failedAction === "approve" && p.voters.includes(p.actor)) ||
        (failedAction === "cancel" && p.quoteTerms.state === "cancelled") ||
        (failedAction === "reconcile" && p.quoteTerms.state === "fulfilled"))
    ) {
      setError("");
      setNotice(
        "Your previous action is recorded. The current state is shown below.",
      );
    }
  }, [p, error, failedAction]);
  async function act(action: string) {
    if (pending || !p) return;
    setPending(action);
    setError("");
    setFailedAction("");
    setNotice("");
    try {
      const result = await api<
        Awaited<ReturnType<ProviderSettlements["readiness"]>>
      >("currency-fits/" + action, {
        id,
        digest: p.digest,
        confirm: confirmed,
      });
      setNotice(
        action === "readiness"
          ? result.personal ? "The testnet assets are configured. Each payer checks the route in their wallet before authorizing payment." : `${result.checked.length} payment routes checked. No funds reserved. Checked at ${new Date(result.checkedAt).toLocaleTimeString()}.`
          : action === "approve"
            ? "Your exact approval is recorded."
            : action === "reconcile"
              ? "Inventory checked against verified payout receipts."
              : "Reservation released.",
      );
      remote.refresh();
    } catch (e) {
      setFailedAction(action);
      setError((e as Error).message);
    } finally {
      setPending("");
    }
  }
  const expired = !!p && p.state === "review" && Date.parse(p.expiresAt) <= now;
  const closed = expired || p?.quoteTerms.state === "cancelled" || p?.quoteTerms.state === "expired";
  const canViewQuote = !!p && (p.requester === p.actor || p.providerActor === p.actor);
  return (
    <AppShell market>
      <main className="app-page currency-fit-page">
        <a className="app-back" href="#currency-fits">
          Your currency Fits
        </a>
        <div className="app-heading">
          <div>
            <h1>
              {closed ? "No exchange made" : paymentStatus === "Exchange complete"
                ? "Your exchange is complete."
                : p?.state === "committed"
                  ? "The terms are agreed."
                  : "Review every side of the Fit."}
            </h1>
            <p>
              {closed ? (p?.quoteTerms.state === "cancelled" ? "The reservation was released." : "The reservation expired.") :
                paymentStatus === "Exchange complete"
                ? "All payouts, completion confirmations and any success fee are recorded."
                : p?.state === "committed"
                  ? "Each participant authorizes their own payment below."
                  : "Approving commits your IF. It does not authorize a payment."}
            </p>
          </div>
          <div className="currency-heading-actions">
            {p && !closed && (
              <Action primary onClick={jump}>
                {paymentStatus === "Exchange complete"
                  ? "View receipts"
                  : p.state === "committed"
                    ? "Go to payments"
                    : "Review my decision"}
              </Action>
            )}
            {p && closed && canViewQuote &&
              <a className="ui-action ui-primary" href={"#providers/quote/" + encodeURIComponent(p.quote)}>Review closed quote</a>}
            <a className="ui-action" href="#network">
              Network readiness
            </a>
            {paymentStatus && <span role="status">{paymentStatus}</span>}
          </div>
        </div>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {!p && !remote.error && <p role="status">Loading exact terms…</p>}
        {p && (
          <>
            <div className="currency-fit-layout">
              <section className="currency-transfers">
                <h2>Who gives what.</h2>
                <ol>
                  {checkoutTransfers(p.fit).map((t, i) => (
                    <li key={i}>
                      <span>
                        {p.members.find((m) => m.id === t.from)?.name}{" "}
                        <span aria-label="to">→</span>{" "}
                        {t.to === TREASURY ? "Treasury fee reservation" : p.members.find((m) => m.id === t.to)?.name}
                      </span>
                      <strong>{planAmount(t, p.assets)}</strong>
                    </li>
                  ))}
                </ol>
                <h2>Each participant’s conditions.</h2>
                <ul className="currency-members">
                  {p.members.map((m) => (
                    <li key={m.id}>
                      <div>
                        <strong>
                          {m.name}
                          {m.actor === p.actor ? " · You" : ""}
                        </strong>
                        <span>
                          {p.voters.includes(m.actor)
                            ? "Approved"
                            : "Awaiting approval"}
                        </span>
                      </div>
                      <dl>
                        <div>
                          <dt>Gives up to</dt>
                          <dd>
                            <PlanLots items={m.give} assets={p.assets} />
                          </dd>
                        </div>
                        <div>
                          <dt>Needs at least</dt>
                          <dd>
                            <PlanLots items={m.need} assets={p.assets} />
                          </dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
                <TestAssetNotice symbols={p.assets.map(a=>a.symbol)}
                  marketReference={p.quoteTerms.pricing !== "fixed"} />
                <details className="currency-asset-set">
                  <summary>Exact asset identities</summary>
                  {p.assets.map((a) => (
                    <AssetIdentity key={a.resource} asset={a} />
                  ))}
                </details>
              </section>
              <GlassPanel label="Fit decision">
                <section className="currency-decision">
                  <h2 ref={decisionHeading} tabIndex={-1}>
                    {p.voters.length}/{p.members.length} approvals
                  </h2>
                  {p.fit.fee && (
                    <dl className="provider-quote-amounts">
                      <div>
                        <dt>Primary CKB recipient</dt>
                        <dd>
                          {
                            p.members.find((m) => m.id === p.fit.fee!.recipient)
                              ?.name
                          }
                        </dd>
                      </div>
                      <div>
                        <dt>Gross payout</dt>
                        <dd>
                          {amount({
                            resource: p.fit.fee.resource,
                            quantity: p.fit.fee.gross,
                          })}
                        </dd>
                      </div>
                      <div>
                        <dt>Protocol success fee</dt>
                        <dd>{amount({ resource: p.fit.fee.resource, quantity: p.fit.fee.amount })}</dd>
                      </div>
                      <div className="provider-net">
                        <dt>Final recipient net</dt>
                        <dd>
                          {amount({
                            resource: p.fit.fee.resource,
                            quantity: p.fit.fee.net,
                          })}
                        </dd>
                      </div>
                    </dl>
                  )}
                  <p>
                    The provider fee of {p.quoteTerms.conversion.feeBps / 100}% is included in these amounts.
                  </p>
                  <p className="currency-risk">
                    Payments are separate. If one party pays and another does
                    not, Fiber does not reverse the completed leg. Proceed with
                    counterparties you trust.
                  </p>
                  {p.state === "review" && (
                    <p>
                      Approval window:{" "}
                      <time dateTime={p.expiresAt}>
                        {new Date(p.expiresAt).toLocaleTimeString()}
                      </time>
                    </p>
                  )}
                  {(p.reason || expired) && (
                    <p role="status" className="currency-notice">
                      {p.reason ||
                        "This quote expired. Request a fresh quote before approving."}
                    </p>
                  )}
                  {error && <ErrorNotice message={error} />}{" "}
                  {notice && <p role="status">{notice}</p>}
                  {p.state === "review" && !p.reason && !expired && (
                    <>
                      <Action
                        disabled={!!pending || !!remote.error}
                        onClick={() => void act("readiness")}
                      >
                        {pending === "readiness"
                          ? "Checking…"
                          : p.fit.checkout ? "Check supported assets" : "Check all payment routes"}
                      </Action>
                      {p.canApprove && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void act("approve");
                          }}
                        >
                          <label className="provider-confirm">
                            <input
                              type="checkbox"
                              required
                              checked={confirmed}
                              onChange={(e) => setConfirmed(e.target.checked)}
                            />
                            <span>
                              I approve these exact terms and understand that
                              payments are separate. {p.fit.checkout && p.fit.fee && "I approve the displayed net payout and the fee collected after completion."}
                            </span>
                          </label>
                          <Action
                            primary
                            type="submit"
                            disabled={!confirmed || !!pending || !!remote.error}
                          >
                            {pending === "approve"
                              ? "Checking and recording…"
                              : "Approve my exact terms"}
                          </Action>
                        </form>
                      )}
                    </>
                  )}
                  {p.canCancel && (
                    <Action
                      disabled={!!pending || !!remote.error}
                      onClick={() => void act("cancel")}
                    >
                      Release this reservation
                    </Action>
                  )}
                  {p.state === "committed" && (
                    <>
                      <a className="ui-action" href={fitUrl(p.room, p.fit.id)}>
                        View full agreement
                      </a>
                      {!p.fit.checkout && p.quoteTerms.state === "committed" && (
                        <Action
                          disabled={!!pending || !!remote.error}
                          onClick={() => void act("reconcile")}
                        >
                          {pending === "reconcile"
                            ? "Checking receipts…"
                            : "Update inventory from receipts"}
                        </Action>
                      )}
                      {p.fit.checkout && p.quoteTerms.state === "cancelled" && <p role="status">The reservation was released back to the provider.</p>}
                      {p.quoteTerms.state === "fulfilled" && (
                        <p role="status">
                          Verified payouts are reflected in provider inventory.
                        </p>
                      )}
                    </>
                  )}
                  <Action
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(location.href)
                        .then(() =>
                          setNotice(
                            "Fit link copied. Only participants can open it.",
                          ),
                        )
                        .catch(() =>
                          setError(
                            "Copy the page address to share this Fit with participants.",
                          ),
                        )
                    }
                  >
                    Copy participant link
                  </Action>
                </section>
              </GlassPanel>
            </div>
            {p.state === "committed" && (
              <div ref={paymentRegion} tabIndex={-1} aria-label="Payment steps">
                <FiberPayments
                  agreementId={p.fit.id}
                  onStatus={setPaymentStatus}
                />
              </div>
            )}
          </>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
export function NetworkReadiness() {
  const cap =
      useRemote<ReturnType<FiberService["capabilities"]>>("fiber/assets"),
    channels =
      useRemote<Awaited<ReturnType<FiberService["liquidity"]>>>(
        "fiber/liquidity",
      );
  return (
    <AppShell market>
      <main className="app-page network-page">
        <div className="app-heading">
          <div>
            <h1>Can I send or receive a Fiber payment?</h1>
            <p>Check which assets your paired testnet node can send or receive through its channels.</p>
          </div>
          <Action
            onClick={() => {
              cap.refresh();
              channels.refresh();
            }}
          >
            Refresh readiness
          </Action>
        </div>
        <a className="app-back" href="#currency-fits">
          Your currency Fits
        </a>
        {cap.error && <ErrorNotice message={cap.error} retry={cap.refresh} />}{" "}
        {channels.error && (
          <ErrorNotice message={channels.error} retry={channels.refresh} />
        )}{" "}
        {cap.data && (
          <div className="network-layout">
            <section>
              <h2>Configured assets.</h2>
              <p className="live-note">
                {cap.data.configured
                  ? "Server-operated nodes · CKB testnet"
                  : "Local Fiber nodes are not configured. Posting IFs remains available."}
              </p>
              {cap.data.assets.map((a) => (
                <AssetIdentity key={a.resource} asset={a} />
              ))}
              {cap.data.missing.length > 0 && (
                <p className="currency-notice">
                  {cap.data.missing.join(" / ")} price references are available;
                  payment assets are not configured.
                </p>
              )}
            </section>
            <section>
              <h2>Your channels.</h2>
              {channels.loading && !channels.data && (
                <p role="status">Reading node state…</p>
              )}
              {channels.data && !channels.data.paired && (
                <p>
                  Pair a local Fiber node from <strong>Wallets</strong> in the
                  header to inspect its channels.
                </p>
              )}
              {channels.data?.paired && !channels.data.channels.length && (
                <p>No channels were reported by your paired node.</p>
              )}
              <ul className="network-channels">
                {channels.data?.channels.map((c) => (
                  <li key={c.id}>
                    <div>
                      <strong>{c.asset?.label ?? "Unconfigured token"}</strong>
                      <span>
                        {c.state} · {c.enabled ? "Enabled" : "Disabled"}
                      </span>
                    </div>
                    <dl>
                      <div>
                        <dt>Local balance</dt>
                        <dd>
                          {c.asset
                            ? assetAmount(BigInt(c.local).toString(), c.asset)
                            : BigInt(c.local).toString() + " base units"}
                        </dd>
                      </div>
                      <div>
                        <dt>Remote balance</dt>
                        <dd>
                          {c.asset
                            ? assetAmount(BigInt(c.remote).toString(), c.asset)
                            : BigInt(c.remote).toString() + " base units"}
                        </dd>
                      </div>
                    </dl>
                    <details>
                      <summary>Channel reference</summary>
                      <code>{c.id}</code>
                    </details>
                  </li>
                ))}
              </ul>
              {channels.data?.paired && (
                <p className="live-note">
                  Read at{" "}
                  {new Date(channels.data.checkedAt).toLocaleTimeString()}. A
                  channel balance is not a payment guarantee; each leg runs a
                  fresh route check.
                </p>
              )}
            </section>
          </div>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
