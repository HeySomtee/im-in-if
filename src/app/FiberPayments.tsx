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
import { CKB_RESOURCE } from "../matching/fee";
import { Action, amount } from "../design/system";
import "./fiber-payments.css";
async function fiberApi<T>(path = "", data?: unknown): Promise<T> {
  const response = await fetch(
    "/api/fiber" + path,
    data === undefined
      ? undefined
      : {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  const value = await response.json();
  if (!response.ok) throw Error(value.error ?? "Fiber is unavailable.");
  return value;
}
const CkbWallet = lazy(() => import("./CkbWallet"));
export function FiberWallet() {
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
    <details
      className="fiber-wallet"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary>
        <span className={state?.wallet ? "fiber-connected" : ""} />
        Wallets
      </summary>
      <div className="fiber-wallet-popover ps-specular">
        <h2>Your wallets</h2>
        {showWallets ? (
          <Suspense fallback={<p>Loading CKB wallets...</p>}>
            <CkbWallet />
          </Suspense>
        ) : (
          <Action onClick={() => setShowWallets(true)}>
            Connect CKB wallet
          </Action>
        )}
        <h3 className="fiber-node-heading">Local Fiber node</h3>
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
              Paired to this browser. Keys stay on the local node. Payments
              require your authorization.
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
      </div>
    </details>
  );
}
type Leg = NonNullable<FiberSnapshot["agreement"]>["legs"][number];
const ckb = (quantity: number) => amount({ resource: CKB_RESOURCE, quantity });
const statusLabel: Record<string, string> = {
  not_started: "Awaiting invoice",
  preparing: "Preparing invoice",
  invoice_ready: "Ready to authorize",
  sending: "Sending",
  pending: "Confirming on Fiber",
  unknown: "Outcome uncertain",
  failed: "Payment failed",
  paid: "Verified on testnet",
};
export function FiberPayments({
  agreementId,
  onStatus,
}: {
  agreementId: string;
  onStatus?: (value: string) => void;
}) {
  const titleId = useId();
  const [state, setState] = useState<FiberSnapshot | null>(null),
    [error, setError] = useState(""),
    [pending, setPending] = useState(""),
    [confirm, setConfirm] = useState<Leg | null>(null);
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
    const timer = setInterval(() => void refresh(), 4000);
    return () => {
      sequence.current++;
      clearInterval(timer);
    };
  }, [refresh]);
  useEffect(() => {
    if (confirm) dialog.current?.showModal();
    else dialog.current?.close();
  }, [confirm]);
  async function act(path: string, values: Record<string, unknown> = {}) {
    if (pending) return;
    setPending(path);
    setError("");
    try {
      await fiberApi(path, { agreement: agreementId, ...values });
      await refresh();
      setConfirm(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending("");
    }
  }
  const agreement = state?.agreement;
  const paid =
      agreement?.legs.filter((l) => l.kind === "payout" && l.state === "paid")
        .length ?? 0,
    payouts = agreement?.legs.filter((l) => l.kind === "payout").length ?? 0;
  const fee = agreement?.legs.find((l) => l.kind === "protocol-fee");
  useEffect(() => {
    if (agreement)
      onStatus?.(
        fee?.state === "paid"
          ? "Payouts + fee verified"
          : `${paid}/${payouts} payouts verified`,
      );
  }, [agreement, fee, paid, payouts, onStatus]);
  return (
    <section className="fiber-payments" aria-label="Fiber settlement">
      <div className="fiber-heading">
        <div>
          <h2 tabIndex={-1}>Complete the exchange.</h2>
          <p className="live-note">CKB testnet / direct Fiber payments</p>
        </div>
        <span className="fiber-progress">
          {paid}/{payouts} payouts verified
        </span>
      </div>
      {error && (
        <div className="live-error" role="alert">
          <span>{error}</span>
          <Action onClick={() => void refresh()}>Check status</Action>
        </div>
      )}
      {!state ? (
        <p className="live-note">Loading the payment plan…</p>
      ) : !agreement || !agreement.legs.length ? (
        <p className="live-note">
          This agreement has no native CKB payout. No protocol fee applies.
          Other assets and physical handover are not settled by this testnet
          flow.
        </p>
      ) : (
        <>
          {!state.configured && (
            <p className="fiber-callout">
              Fiber configuration is unavailable. Saved receipts remain visible;
              new payments are disabled.
            </p>
          )}
          {state.configured && !state.wallet && (
            <p className="fiber-callout">
              Pair your wallet from <strong>Wallets</strong> in the header to
              authorize your payments.
            </p>
          )}
          <div className="fiber-leg-list">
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
                  <strong>{ckb(leg.amount)}</strong>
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
                        Authorize {ckb(leg.amount)}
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
                        <dd>CKB / testnet</dd>
                      </div>
                      <div>
                        <dt>Amount</dt>
                        <dd>{ckb(leg.amount)}</dd>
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
          </div>
          <div className="fiber-completion">
            <div>
              <h3>
                {fee?.state === "paid"
                  ? "Exchange complete. Fee verified."
                  : agreement.cashPaid
                    ? "Payouts verified. Confirm completion."
                    : "Payments come before completion."}
              </h3>
              <p className="live-note">
                {agreement.handovers}/{agreement.parties} participants confirmed
                their exchange is complete. Confirm only after the agreed
                handovers and any other obligations are complete.
              </p>
            </div>
            <Action
              disabled={
                !!pending || !agreement.cashPaid || agreement.handoverConfirmed
              }
              onClick={() => void act("/handover", { confirm: true })}
            >
              {agreement.handoverConfirmed
                ? "Your completion is recorded"
                : "Confirm my exchange is complete"}
            </Action>
          </div>
          <p className="live-note">
            {fee
              ? "The 10 CKB success fee is paid by the primary recipient from the gross payout, after every payout and completion confirmation. "
              : ""}
            Each payment is independent. No atomic swap or physical-delivery
            guarantee is implied.
          </p>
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
            <h2 id={titleId}>Pay {ckb(confirm.amount)}?</h2>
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
                <dd>0 CKB · direct channel</dd>
              </div>
            </dl>
            <p className="live-note">
              This sends testnet CKB from your paired node. Review the recipient
              and amount before authorizing.
            </p>
            {error && (
              <p role="alert" className="live-error">
                {error}
              </p>
            )}
            <div className="fiber-confirm-actions">
              <Action disabled={!!pending} onClick={() => setConfirm(null)}>
                Cancel
              </Action>
              <Action
                primary
                disabled={!!pending}
                onClick={() =>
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
                  : `Pay ${ckb(confirm.amount)} on testnet`}
              </Action>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
