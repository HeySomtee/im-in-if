import { PERSONAL_PREFIX } from "../matching/checkout";
import { PersonalCheckout } from "./PersonalCheckout";
import { onLive } from "./live";
import { AssetIdentity } from "./AssetIdentity";
import { api } from "./navigation";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { FormEvent } from "react";
import type { FiberSnapshot } from "../payments/service";
import { assetAmount } from "./asset-display";
import { Action } from "../design/system";
import "./fiber-payments.css";
function fiberApi<T>(path = "", data?: unknown): Promise<T> {
  return api<T>("fiber" + path, data);
}
import { useWalletConnection, restoreWalletConnection, disconnectWallet } from "./wallet-connection";
import { CopyWalletAddress, shortWalletAddress } from "./WalletAddress";
const CkbWallet = lazy(() => import("./CkbWallet"));
export function FiberWallet() {
  const wallet = useWalletConnection();
  useEffect(restoreWalletConnection, []);
  const [showWallets, setShowWallets] = useState(false);
  const [state, setState] = useState<FiberSnapshot | null>(null),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const refresh = () =>
    fiberApi<FiberSnapshot>()
      .then(setState)
      .catch(() => setError("Wallet status unavailable."));
  useEffect(() => {
    void refresh();
  }, []);
  async function pair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget,
      data = new FormData(form);
    setPending(true);
    setError("");
    try {
      await fiberApi("/pair", {
        wallet: data.get("wallet"),
        code: data.get("code"),
      });
      form.reset();
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="wallet-toolbar">
    {wallet.active && <span className="wallet-header-balance" title="On-chain CKB testnet balance">{wallet.balance || "Loading balance…"}</span>}
    <details
      className="fiber-wallet"
      onToggle={event => { if(event.currentTarget.open) setShowWallets(true); }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary>
        <i className={"wallet-status-dot" + (wallet.active ? " fiber-connected" : "")} aria-hidden="true" />
        <span className="wallet-desktop-label">{wallet.active ? shortWalletAddress(wallet.address) : "Connect wallet"}</span>
        <span className="wallet-mobile-label">Wallets</span>
      </summary>
      <div className="fiber-wallet-popover ps-specular">

        {wallet.active && <div className="wallet-mobile-details">
          <strong>{wallet.balance || "Loading balance…"}</strong>
          <div><span>{shortWalletAddress(wallet.address)}</span><CopyWalletAddress address={wallet.address}/></div>
        </div>}
        {wallet.active ? <Action onClick={() => void disconnectWallet().then(() => api("wallet/disconnect", {})).catch(() => {})}>Disconnect wallet</Action> : showWallets && <Suspense fallback={<p role="status">Finding wallets…</p>}><CkbWallet /></Suspense>}
        <div className="wallet-menu-links">
          <a className="ui-action" href="/wallet">In-app wallet</a>
          <a className="ui-action" href="/fund-wallet">Add funds</a>
        </div>
        <a href="#account" onClick={e => e.currentTarget.closest("details")?.removeAttribute("open")}>Account & recovery</a>
        <a
          className="ui-action"
          href="#network"
          onClick={(e) =>
            e.currentTarget.closest("details")?.removeAttribute("open")
          }
        >
          Network readiness
        </a>
        <details className="fiber-archive"><summary>Archived demo wallets</summary>
        {error && (
          <p role="alert" className="live-error">
            {error}
          </p>
        )}
        {!state ? (
          <p>Checking wallet…</p>
        ) : !state.configured ? (
          <p>
            Local nodes are not configured yet. Posting and matching remain
            available.
          </p>
        ) : state.wallet ? (
          <>
            <p>{state.wallet.label}</p>
            <p className="live-note">
              This operator-funded wallet belongs to the original testnet rehearsal. New Fits use personal payment wallets.
            </p>
          </>
        ) : (
          <form onSubmit={pair}>
            <label>
              Test wallet
              <select name="wallet" required>
                {state.wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Pairing code
              <input
                type="password"
                name="code"
                required
                autoComplete="off"
                maxLength={128}
              />
            </label>
            <p className="live-note">
              Use the local setup’s pairing code. Each wallet belongs to one
              browser identity.
            </p>
            <Action primary type="submit" disabled={pending}>
              {pending ? "Pairing…" : "Pair testnet wallet"}
            </Action>
          </form>
        )}
        </details>
      </div>
    </details>
    {wallet.active && <span className="wallet-desktop-copy"><CopyWalletAddress address={wallet.address}/></span>}
    </div>
  );
}
type Leg = NonNullable<FiberSnapshot["agreement"]>["legs"][number];
const legAmount = (leg: Leg) => assetAmount(leg.amount, leg.asset);
const statusLabel: Record<string, string> = {
  expired: "Unsent invoice expired",
  not_started: "Awaiting invoice",
  preparing: "Preparing invoice",
  invoice_ready: "Ready to authorize",
  sending: "Sending",
  pending: "Confirming on Fiber",
  unknown: "Outcome uncertain",
  failed: "Payment failed",
  paid: "Verified on testnet",
};
export function FiberPayments(props: { agreementId: string; onStatus?: (value: string) => void }) {
  return props.agreementId.startsWith(PERSONAL_PREFIX) ? <PersonalCheckout key={props.agreementId} {...props} /> : <PairedPayments {...props} />;
}
function PairedPayments({
  agreementId,
  onStatus,
}: {
  agreementId: string;
  onStatus?: (value: string) => void;
}) {
  const titleId = useId();
  const [state, setState] = useState<FiberSnapshot | null>(null),
    [error, setError] = useState(""),
    [actionError, setActionError] = useState(""),
    [failedAction, setFailedAction] = useState<{
      path: string;
      leg?: unknown;
      hash?: unknown;
    } | null>(null),
    [pending, setPending] = useState(""),
    [confirm, setConfirm] = useState<Leg | null>(null),
    [reviewClock, setReviewClock] = useState(Date.now()),
    [routeNote, setRouteNote] = useState<Record<string, string>>({});
  const dialog = useRef<HTMLDialogElement>(null),
    sequence = useRef(0);
  const refresh = useCallback(async () => {
    const ticket = ++sequence.current;
    try {
      const next = await fiberApi<FiberSnapshot>(
        "?agreement=" + encodeURIComponent(agreementId),
      );
      if (ticket === sequence.current) {
        setState(next);
        setError("");
      }
    } catch (err) {
      if (ticket === sequence.current) setError((err as Error).message);
    }
  }, [agreementId]);
  useEffect(() => {
    setState(null);
    void refresh();
    const unsubscribe = onLive(topic => { if ((topic === "personal" || topic === "ready") && !document.hidden) void refresh(); });
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 4000);
    return () => {
      sequence.current++; unsubscribe();
      clearInterval(timer);
    };
  }, [refresh]);
  useEffect(() => {
    if (confirm) dialog.current?.showModal();
    else dialog.current?.close();
  }, [confirm]);
  useEffect(() => {
    if (!confirm) return;
    setReviewClock(Date.now());
    const timer = setInterval(() => setReviewClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [confirm]);
  const latestConfirm = state?.agreement?.legs.find(
    (leg) => leg.id === confirm?.id,
  );
  const confirmCurrent =
    !!confirm &&
    !!latestConfirm &&
    state?.configured &&
    latestConfirm.canPay &&
    latestConfirm.walletsReady &&
    !error &&
    latestConfirm.hash === confirm.hash &&
    latestConfirm.amount === confirm.amount &&
    latestConfirm.asset.resource === confirm.asset.resource &&
    latestConfirm.invoice === confirm.invoice &&
    ["invoice_ready", "failed"].includes(latestConfirm.state) &&
    !!latestConfirm.expiresAt &&
    Date.parse(latestConfirm.expiresAt) > reviewClock;
  useEffect(() => {
    if (!confirm || !latestConfirm) return;
    if (
      latestConfirm.hash === confirm.hash &&
      ["paid", "pending", "sending"].includes(latestConfirm.state)
    ) {
      setConfirm(null);
      return;
    }
    if (
      latestConfirm.hash !== confirm.hash ||
      latestConfirm.amount !== confirm.amount ||
      latestConfirm.asset.resource !== confirm.asset.resource
    ) {
      setConfirm(null);
      setActionError(
        "The invoice changed. Review the current payment reference before authorizing.",
      );
    }
  }, [confirm, latestConfirm]);
  async function act(path: string, values: Record<string, unknown> = {}) {
    if (pending) return;
    setPending(path);
    setActionError("");
    setFailedAction(null);
    try {
      const result = await fiberApi<{ checkedAt?: string }>(path, {
        agreement: agreementId,
        ...values,
      });
      if (path === "/readiness" && result.checkedAt)
        setRouteNote((notes) => ({
          ...notes,
          [String(values.leg)]:
            "Route available at " +
            new Date(result.checkedAt!).toLocaleTimeString() +
            ". No funds reserved.",
        }));
      await refresh();
      setConfirm(null);
    } catch (err) {
      setActionError((err as Error).message);
      setFailedAction({ path, ...values });
    } finally {
      setPending("");
    }
  }
  const agreement = state?.agreement;
  useEffect(() => {
    if (!actionError || !failedAction || !agreement) return;
    const leg = agreement.legs.find((l) => l.id === failedAction.leg);
    const succeeded =
      failedAction.path === "/handover"
        ? agreement.handoverConfirmed
        : failedAction.path === "/pay"
          ? !!leg &&
            leg.hash === failedAction.hash &&
            ["paid", "pending"].includes(leg.state)
          : failedAction.path === "/invoice"
            ? !!leg?.invoice && leg.state === "invoice_ready"
            : failedAction.path === "/renew"
              ? !!leg?.invoice &&
                leg.hash !== failedAction.hash &&
                leg.state === "invoice_ready"
              : false;
    if (succeeded) {
      setActionError("");
      setFailedAction(null);
    }
  }, [agreement, actionError, failedAction]);
  const paid =
      agreement?.legs.filter((l) => l.kind === "payout" && l.state === "paid")
        .length ?? 0,
    payouts = agreement?.legs.filter((l) => l.kind === "payout").length ?? 0;
  const fee = agreement?.legs.find((l) => l.kind === "protocol-fee");
  useEffect(() => {
    if (agreement)
      onStatus?.(
        agreement.completed
          ? "Exchange complete"
          : payouts ? `${paid}/${payouts} payouts verified` : "Awaiting handover",
      );
  }, [agreement, fee, paid, payouts, onStatus]);
  return (
    <section className="fiber-payments" aria-label="Fiber settlement">
      <div className="fiber-heading">
        <div>
          <h2 tabIndex={-1}>{agreement && !agreement.legs.length ? "Item handover" : "Complete the exchange"}</h2>
          {!!agreement?.legs.length && <p className="live-note">Archived checkout · operator-funded testnet wallets</p>}
        </div>
        <span className="fiber-progress">
          {agreement?.completed
            ? "Exchange complete"
            : payouts
              ? `${paid}/${payouts} payouts verified`
              : agreement ? `${agreement.handovers} of ${agreement.parties} confirmed` : "Checking…"}
        </span>
      </div>
      {(error || actionError) && (
        <div className="live-error" role="alert">
          <span>{error || actionError}</span>
          <Action onClick={() => void refresh()}>Check status</Action>
        </div>
      )}
      {!state ? (
        <p className="live-note">Loading the payment plan…</p>
      ) : !agreement ? (
        <p className="live-note">This agreement is unavailable.</p>
      ) : (
        <>
          {agreement.unsupportedAssets.length > 0 && (
            <p className="fiber-callout">
              This agreement includes an unconfigured monetary asset. Completion
              is blocked until its exact asset and receipts can be verified.{" "}
              <a href="#network">Check network readiness</a>.
            </p>
          )}
          {!!agreement.legs.length && !state.configured && (
            <p className="fiber-callout">
              Fiber configuration is unavailable. Saved receipts remain visible;
              new payments are disabled.
            </p>
          )}
          {!!agreement.legs.length && state.configured && !state.wallet && (
            <p className="fiber-callout">
              Pair your wallet from <strong>Wallets</strong> in the header to
              authorize your payments.
            </p>
          )}
          {!!agreement.legs.length && <div className="fiber-leg-list">
            {agreement.legs.map((leg) => (
              <article
                className={`fiber-leg${leg.state === "paid" ? " is-paid" : ""}`}
                key={leg.id}
              >
                <div className="fiber-leg-title">
                  <span className="fiber-leg-kind">
                    {leg.kind === "protocol-fee" ? "Success fee" : "Payout"}
                  </span>
                  <h3>
                    {leg.fromName} <span aria-label="to">→</span> {leg.toName}
                  </h3>
                  <strong>{legAmount(leg)}</strong>
                </div>
                <div className="fiber-leg-state">
                  <span role="status">
                    {leg.state === "paid"
                      ? statusLabel.paid
                      : !leg.ready
                        ? "No fee until the exchange completes"
                        : !leg.walletsReady
                          ? "Waiting for both wallets to pair"
                          : statusLabel[leg.state]}
                  </span>
                  <div>
                    {leg.ready && leg.walletsReady && leg.state !== "paid" && (
                      <Action
                        disabled={!!pending}
                        onClick={() => void act("/readiness", { leg: leg.id })}
                      >
                        {pending === "/readiness" ? "Checking…" : "Check route"}
                      </Action>
                    )}
                    {leg.canRenew && (
                      <Action
                        disabled={!!pending}
                        onClick={() =>
                          void act("/renew", { leg: leg.id, hash: leg.hash })
                        }
                      >
                        {pending === "/renew"
                          ? "Verifying unsent invoice…"
                          : "Renew unsent invoice"}
                      </Action>
                    )}
                    {leg.canInvoice && !leg.invoice && (
                      <Action
                        disabled={!!pending || !leg.walletsReady}
                        onClick={() => void act("/invoice", { leg: leg.id })}
                      >
                        {pending === "/invoice"
                          ? "Preparing…"
                          : leg.kind === "protocol-fee"
                            ? "Prepare fee invoice"
                            : "Create payout invoice"}
                      </Action>
                    )}
                    {leg.canPay && leg.invoice && leg.state !== "paid" && (
                      <Action
                        primary
                        disabled={
                          !state.configured ||
                          !leg.walletsReady ||
                          !!pending ||
                          !!error ||
                          !["invoice_ready", "failed"].includes(leg.state)
                        }
                        onClick={() => setConfirm(leg)}
                      >
                        Authorize {legAmount(leg)}
                      </Action>
                    )}
                    {leg.invoice && leg.state !== "paid" && (
                      <Action
                        disabled={!!pending}
                        onClick={() => void refresh()}
                      >
                        Check status
                      </Action>
                    )}
                  </div>
                </div>
                {leg.error && <p className="live-note">{leg.error}</p>}
                {routeNote[leg.id] && (
                  <p className="live-note" role="status">
                    {routeNote[leg.id]}
                  </p>
                )}
                {leg.previousInvoices.length > 0 && (
                  <details className="fiber-receipt">
                    <summary>Previous unsent invoices</summary>
                    <ul>
                      {leg.previousInvoices.map((i) => (
                        <li key={i.hash}>
                          <code>{i.hash}</code>
                          <p>
                            Expired without a send ·{" "}
                            {new Date(i.expiredAt).toLocaleString()}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {leg.asset.typeScript && <AssetIdentity asset={leg.asset} />}
                {leg.hash && (
                  <details className="fiber-receipt">
                    <summary>
                      {leg.state === "paid"
                        ? "Verified receipt"
                        : "Payment reference"}
                    </summary>
                    <dl>
                      <div>
                        <dt>Payment hash</dt>
                        <dd>{leg.hash}</dd>
                      </div>
                      <div>
                        <dt>Asset / network</dt>
                        <dd>
                          {leg.asset.label} / {leg.asset.network}
                        </dd>
                      </div>
                      <div>
                        <dt>Amount</dt>
                        <dd>{legAmount(leg)}</dd>
                      </div>
                      {leg.confirmedAt && (
                        <>
                          <div>
                            <dt>Sender / recipient</dt>
                            <dd>
                              {leg.senderStatus} / {leg.recipientStatus}
                            </dd>
                          </div>
                          <div>
                            <dt>Verified</dt>
                            <dd>
                              {new Date(leg.confirmedAt).toLocaleString()}
                            </dd>
                          </div>
                        </>
                      )}
                    </dl>
                  </details>
                )}
              </article>
            ))}
          </div>}
          <div className="fiber-completion">
            <div>
              <h3>
                {agreement.completed
                  ? "Exchange complete."
                  : agreement.handoverConfirmed
                    ? "Your handover is confirmed."
                  : agreement.paymentsComplete
                    ? payouts ? "Payouts verified. Confirm completion." : "Have you exchanged the items?"
                    : "Payments come before completion."}
              </h3>
              <p className="live-note">
                {agreement.completed
                  ? "Everyone confirmed the exchange."
                  : agreement.handoverConfirmed
                    ? "Waiting for the remaining participants to confirm."
                    : payouts
                      ? "Confirm after the agreed payments and handovers are complete."
                      : "Confirm after you’ve given and received the agreed items. This barter is free."}
              </p>
            </div>
            <Action
              primary
              disabled={
                !!pending ||
                !agreement.paymentsComplete ||
                agreement.handoverConfirmed
              }
              onClick={() => void act("/handover", { confirm: true })}
            >
              {agreement.handoverConfirmed
                ? "Your completion is recorded"
                : "Confirm my exchange is complete"}
            </Action>
          </div>
          {payouts > 0 && <p className="live-note">
            {fee
              ? "The " + legAmount(fee) + " success fee is paid by the primary recipient from the gross payout, after every payout and completion confirmation. "
              : ""}
            Each payment is independent. No atomic swap or physical-delivery
            guarantee is implied.
          </p>}
        </>
      )}
      <dialog
        ref={dialog}
        className="fiber-confirm"
        onCancel={() => setConfirm(null)}
        onClose={() => setConfirm(null)}
        aria-labelledby={titleId}
      >
        {confirm && (
          <>
            <h2 id={titleId}>Pay {legAmount(confirm)}?</h2>
            <dl className="live-terms">
              <div>
                <dt>To</dt>
                <dd>
                  {confirm.toName}
                  <small>IF {confirm.toIf}</small>
                </dd>
              </div>
              <div>
                <dt>Recipient node</dt>
                <dd>
                  {confirm.recipientWallet}
                  <small>{confirm.recipientPubkey}</small>
                </dd>
              </div>
              <div>
                <dt>Payment hash</dt>
                <dd>{confirm.hash}</dd>
              </div>
              <div>
                <dt>Purpose</dt>
                <dd>
                  {confirm.kind === "protocol-fee"
                    ? "Protocol success fee"
                    : "Approved gross payout"}
                </dd>
              </div>
              <div>
                <dt>Routing fee allowance</dt>
                <dd>0 base units · checked route</dd>
              </div>
            </dl>
            {confirm.asset.typeScript && (
              <AssetIdentity asset={confirm.asset} />
            )}
            <p className="live-note">
              This sends {confirm.asset.label} on CKB testnet from your paired
              node. Review the recipient and amount before authorizing.
            </p>
            {(error || actionError) && (
              <p role="alert" className="live-error">
                {error || actionError}
              </p>
            )}
            {!confirmCurrent && (
              <p className="live-error" role="status">
                This payment is no longer ready for this authorization. Close
                the review and check its current status.
              </p>
            )}
            <div className="fiber-confirm-actions">
              <Action disabled={!!pending} onClick={() => setConfirm(null)}>
                Cancel
              </Action>
              <Action
                primary
                disabled={!!pending || !confirmCurrent}
                onClick={() =>
                  confirmCurrent &&
                  void act("/pay", {
                    leg: confirm.id,
                    amount: confirm.amount,
                    hash: confirm.hash,
                    confirm: true,
                  })
                }
              >
                {pending === "/pay"
                  ? "Checking payment…"
                  : `Pay ${legAmount(confirm)} on testnet`}
              </Action>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
