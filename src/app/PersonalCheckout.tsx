import { useEffect, useId, useRef, useState } from "react";
import type { PersonalCheckoutView } from "../payments/personal";
import { Action } from "../design/system";
import { shortAssetAmount as assetAmount } from "./asset-display";
import { PaymentPanel } from "./PaymentPanel";
import { TestAssetNotice } from "./TestAssetNotice";
import { api, ErrorNotice, useRemote } from "./navigation";
import type { Channel } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets";
import { WalletDialog } from "./WalletDialog";
import { walletCapacity } from "./wallet-capacity";
import { PayoutRouteDetails } from "./PayoutRouteDetails";
import "./personal-checkout.css";

export type PersonalLeg = PersonalCheckoutView["legs"][number];
export interface CheckoutWallet {
  nodeId: string;
  invoice(leg: PersonalLeg): Promise<string>;
  pay(leg: PersonalLeg): Promise<{ proof?: string; message: string }>;
  receipt(leg: PersonalLeg): Promise<string>;
  received(leg: PersonalLeg): Promise<boolean>;
}
function isLocalInvoice(leg: PersonalLeg, wallet: CheckoutWallet) {
  return !!leg.receivingNode && leg.receivingNode === wallet.nodeId.toLowerCase().replace(/^0x/, "");
}

function checkoutError(error: unknown) {
  const detail = error instanceof Error ? error.message : String(error);
  if (/max outbound liquidity|insufficient balance.*route/i.test(detail))
    return "This wallet has too little available to send on one channel. Check Can send for this currency.";
  if (/invoice does not support hop hints/i.test(detail))
    return "Fiber rejected the routing request for this invoice. Keep the original payment record and check its receipt.";
  if (/payment failed/i.test(detail) && /no path found|failed to build route/i.test(detail))
    return "The original payment failed. Fiber found no zero-fee route to the receiving wallet.";
  if (/no path found|could not (?:build|route)|failed to build route/i.test(detail))
    return "Fiber couldn’t find a zero-fee route to this invoice. Check the original payment receipt before retrying.";
  if (/ErrorObject|ServerError\(-?\d+\)|\[object Object\]/.test(detail))
    return "Fiber couldn’t complete the wallet request. Check the original payment record before trying again.";
  return detail || "Unable to complete this wallet action.";
}
const statuses: Record<string, string> = {
  waiting: "Awaiting invoice",
  preparing: "Preparing reservation",
  open: "Invoice ready",
  held: "Reserved on Fiber",
  paid: "Collected by treasury",
  proven: "Payment proof verified",
  cancelled: "Released",
  expired: "Expired",
};
export function walletLink(id: string) {
  const url = new URL("/wallet", location.origin);
  url.searchParams.set("fit", id);
  url.searchParams.set("back", location.hash || "#mine");
  return url.pathname + url.search;
}
type Props = {
  agreementId: string;
  onStatus?: (s: string) => void;
  wallet?: CheckoutWallet;
  inWallet?: boolean;
  channels?: readonly Channel[];
  onSetupChannel?: (asset: FiberAsset, direction: "send" | "receive", leg: string, amount: string) => void;
};
export function PersonalCheckout({
  agreementId,
  onStatus,
  wallet,
  inWallet, channels, onSetupChannel,
}: Props) {
  const remote = useRemote<PersonalCheckoutView>(
    "checkout?agreement=" + encodeURIComponent(agreementId),
    5000,
  );
  const view = remote.data;
  const [pending, setPending] = useState(""),
    [error, setError] = useState<{ key: string; message: string } | null>(null),
    [notice, setNotice] = useState("");
  const [release, setRelease] = useState(false);
  const [handover, setHandover] = useState(false);
  const actionLock = useRef(false);
  const work = useRef(new Set<string>()),
    attempted = useRef(new Set<string>());
  useEffect(() => {
    if (
      !wallet ||
      !view?.current ||
      !view.configured ||
      view.state !== "active" ||
      document.hidden
    )
      return;
    for (const leg of view.legs) {
      const prepare =
        leg.state === "waiting" &&
        leg.payer && leg.kind === "protocol-fee";
      const check =
        leg.payer &&
        leg.kind === "payout" &&
        leg.disclosed &&
        leg.state === "open";
      const key =
        agreementId + "/" + leg.key + "/" + (check ? leg.hash : "prepare");
      if (leg.state === "open")
        attempted.current.delete(agreementId + "/" + leg.key + "/prepare");
      if (
        (!prepare && !check) ||
        work.current.has(key) ||
        (prepare && attempted.current.has(key))
      )
        continue;
      work.current.add(key);
      if (prepare) attempted.current.add(key);
      void (async () => {
        const base = { agreement: agreementId, leg: leg.key };
        if (check) {
          const proof = await wallet.receipt(leg).catch(() => null);
          if (!proof) return;
          await api("checkout/proof", { ...base, hash: leg.hash, proof });
        } else await api("checkout/hold", base);
        remote.refresh();
      })()
        .catch(() => {
          if (prepare)
            setNotice(
              "Wallet setup needs another attempt. Use the action beside the payment.",
            );
        })
        .finally(() => work.current.delete(key));
    }
  }, [view, wallet, agreementId, remote.refresh]);
  const status = view?.completed
    ? "Exchange complete"
    : view?.state === "cancelled"
      ? "Checkout cancelled"
      : view?.state === "cancelling"
        ? "Releasing reservations"
        : view?.state === "collecting"
          ? "Collecting the success fee"
          : "Awaiting settlement";
  useEffect(() => {
    if (view) onStatus?.(status);
  }, [!!view, status, onStatus]);
  const busy =
    !!pending || !!remote.error || !view?.current || !view.configured;
  async function run(key: string, work: () => Promise<string>) {
    if (actionLock.current) return;
    actionLock.current = true;
    setPending(key);
    setError(null);
    setNotice("");
    try {
      const message = await work();
      setNotice(message);
    } catch (e) {
      setError({ key, message: checkoutError(e) });
    } finally {
      actionLock.current = false;
      setPending("");
      remote.refresh();
    }
  }
  function post(path: string, fields: object = {}) {
    return api("checkout/" + path, { agreement: agreementId, ...fields });
  }
  const active = view?.state === "active";
  const outgoing = new Map<
    string,
    { amount: number; asset: PersonalLeg["asset"] }
  >();
  for (const leg of view?.legs ?? [])
    if (leg.payer) {
      const previous = outgoing.get(leg.asset.resource);
      outgoing.set(leg.asset.resource, {
        amount: (previous?.amount ?? 0) + leg.amount,
        asset: leg.asset,
      });
    }
  const feeShare = view?.legs.find((l) => l.kind === "protocol-fee" && l.payer);
  const needsReservation = feeShare && !["held", "paid"].includes(feeShare.state) && !view?.holdsReady;
  const waitingToReceive = view?.legs.some(l => l.kind === "payout" && l.recipient && l.state === "open") &&
    !view.legs.some(l => l.kind === "payout" && l.payer && l.state !== "proven");
  const receiveChoice = view?.legs.some(l => l.kind === "payout" && l.recipient && !l.disclosed &&
    (l.state === "waiting" || l.state === "expired" || (l.state === "open" && !!l.expiresAt && Date.parse(l.expiresAt) <= Date.now())));
  const awaiting = view?.legs.find(
    (l) => l.kind === "payout" && l.state === "waiting",
  );
  function nextStep() {
    if (remote.error || !view) return ["Payment status unavailable", "Check the original payment before continuing."];
    if (view.completed) return [status, "Each payment below has its own record."];
    if (view.state === "cancelled") return [status, "To trade again, start a new exchange with fresh offers."];
    if (view.state === "cancelling") return [status, "Your cancellation is saved. Fiber will release each fee reservation automatically."];
    if (!view.configured || !view.current) return ["Payment status unavailable", "Wait for a connection before continuing."];
    if (!active) return [status, "Check the status of the original payment below."];
    if (pending) return ["Checking payment", "Checking with your wallet and Fiber…"];
    if (error) return ["Payment needs attention", "Check the original payment before trying again."];
    if (view.confirmed) return ["Waiting for confirmation", "You confirmed. Waiting for the other participants."];
    if (view.payoutsComplete && view.holdsReady) return ["Confirm your exchange", "Check that you received everything you agreed to, then confirm completion."];
    if (needsReservation && feeShare) return ["Reserve the success fee", "Reserve " + assetAmount(feeShare.amount, feeShare.asset) + " from your Fiber wallet before sending the payout."];
    if (receiveChoice || awaiting?.recipient) return ["Choose where to receive", "Choose where to receive your payout."];
    if (!view.holdsReady) return ["Waiting for other reservations", "Waiting for the other fee reservations."];
    if (waitingToReceive) return ["Waiting for payment", "Waiting for your payment to arrive."];
    if (awaiting) return ["Waiting for an invoice", "Waiting for " + awaiting.to + " to supply a receiving invoice."];
    return ["Review payment", "Review the payment status and your next step."];
  }
  const [activityStatus, instruction] = nextStep();
  return (
    <PaymentPanel title={view?.completed ? "Exchange receipt" : "Settle from your wallet"}
      instruction={remote.error || (!view ? "Checking the agreement…" : instruction)}
      complete={!!view?.completed} inWallet={inWallet}
      activity={{
        loading: !view && !remote.error,
        cancelled: view?.state === "cancelled",
        attention: !!remote.error || (!!error && !!active),
        status: activityStatus,
      }}
      amounts={outgoing.size ? "Your total · " + Array.from(outgoing.values()).map(v => assetAmount(v.amount, v.asset)).join(" + ") :
        (view?.legs ?? []).filter(l => l.recipient && l.kind === "payout").map(l => "You receive " + assetAmount(l.amount, l.asset)).join(" · ")}>
      {remote.error && (
        <ErrorNotice message={remote.error} retry={remote.refresh} />
      )}
      {error && !view?.legs.some(leg => leg.key === error.key) && (
        <p role="alert" className="personal-error">
          {error.message}
        </p>
      )}
      {pending && <p className="personal-inflight" role="status">Checking with your wallet and Fiber…</p>}
      {notice && (
        <p role="status" className="personal-notice">
          {notice}
        </p>
      )}
      {!view && !remote.error && <p role="status">Loading payment details…</p>}
      {view && (
        <>
          {outgoing.size > 0 && (
            <div className="personal-total">
              <span>
                {view.completed ? "Your payments" : "Your approved total"}
              </span>
              <strong>
                {Array.from(outgoing.values())
                  .map((v) => assetAmount(v.amount, v.asset))
                  .join(" + ")}
              </strong>
              {feeShare && (
                <small>
                  Includes {assetAmount(feeShare.amount, feeShare.asset)} for
                  the success fee.
                </small>
              )}
            </div>
          )}
          {!view.configured && (
            <p role="status">
              Testnet settlement is offline. Your wallet keeps its funds.
            </p>
          )}
          {view.state === "cancelled" ? (
            <p role="status">
              This checkout was cancelled. The treasury released any unused
              reservation.
            </p>
          ) : !view.current && view.state !== "cancelling" ? (
            <p role="status">
              The treasury is reconnecting. Check the original payment before
              trying again.
            </p>
          ) : null}
          {!inWallet && !receiveChoice && outgoing.size > 0 && (active || view.state === "collecting") && (
            <a className="ui-action ui-primary" href={walletLink(agreementId)}>
              Open my payment wallet
            </a>
          )}
          <ol className="personal-legs">
            {[...view.legs]
              .sort(
                (a, b) =>
                  Number(b.kind === "protocol-fee") -
                  Number(a.kind === "protocol-fee"),
              )
              .map((leg) => (
                <li key={leg.key}>
                  <CheckoutLeg
                    error={error?.key === leg.key ? error.message : ""}
                    {...{
                      leg,
                      wallet, channels, onSetupChannel,
                      busy,
                      active: !!active,
                      view,
                      post,
                      run,
                    }}
                  />
                </li>
              ))}
          </ol>
          <TestAssetNotice symbols={view.legs.map(leg => leg.asset.symbol)} marketReference={false} />
          {active && (
            <footer>
              {(view.confirmed || view.payoutsComplete) && (
                <p>
                  {view.confirmed ? "You confirmed completion. " : ""}
                  {view.confirmations} of {view.participants} confirmed.
                </p>
              )}
              {!view.confirmed && view.payoutsComplete && <>
                <Action primary disabled={busy || !view.holdsReady} onClick={() => setHandover(true)}>Review completion</Action>
                {handover && <WalletDialog title="Confirm your exchange" onClose={() => setHandover(false)}>
                <p>Check the receipt in the wallet that received each payout and any physical items you agreed to exchange. {view.fee ? "Once everyone confirms, the treasury collects the reserved success fee." : "Once everyone confirms, the exchange is complete."}</p>
                <Action
                  primary
                  disabled={busy || !view.holdsReady || !view.payoutsComplete}
                  onClick={() =>
                    void run("confirm", async () => {
                      setHandover(false);
                      if (wallet)
                        for (const leg of view.legs.filter(
                          (l) => l.recipient && l.kind === "payout" && (!l.receivingNode || isLocalInvoice(l, wallet)),
                        )) {
                          if (!(await wallet.received(leg)))
                            throw Error(
                              "This wallet has not recorded that payout as paid. Check your receiving wallet before confirming.",
                            );
                        }
                      await post("confirm", { confirm: true });
                      return "Your completion is recorded.";
                    })
                  }
                >
                  Confirm my exchange is complete
                </Action></WalletDialog>}
              </>}
              {view.canCancel && (
                <><Action danger disabled={!!pending} onClick={() => setRelease(true)}>Cancel checkout</Action>
                {release && <WalletDialog title="Cancel checkout?" onClose={() => setRelease(false)}>
                  <p>
                    Release unused reservations and close this checkout for
                    everyone.
                  </p>
                  <Action
                    danger
                    disabled={!!pending}
                    onClick={() =>
                      void run("cancel", async () => {
                        setRelease(false);
                        try {
                          await post("cancel", { confirm: true });
                        } catch (error) {
                          const current = await api<PersonalCheckoutView>(
                            "checkout?agreement=" + encodeURIComponent(agreementId),
                          ).catch(() => null);
                          if (current?.state === "cancelling") return "Cancellation saved. Fiber is releasing the reservation.";
                          if (current?.state !== "cancelled") throw error;
                        }
                        return "Checkout cancelled.";
                      })
                    }
                  >
                    Release reservation and cancel
                  </Action></WalletDialog>}</>
              )}
            </footer>
          )}
          {view.state === "collecting" && (
            <p role="status">
              Everyone confirmed. The treasury is checking its original fee
              receipts.
            </p>
          )}
        </>
      )}
    </PaymentPanel>
  );
}
type LegProps = {
  leg: PersonalLeg;
  error: string;
  wallet?: CheckoutWallet;
  channels?: readonly Channel[];
  onSetupChannel?: Props["onSetupChannel"];
  busy: boolean;
  active: boolean;
  view: PersonalCheckoutView;
  post: (path: string, fields?: object) => Promise<unknown>;
  run: (key: string, work: () => Promise<string>) => Promise<void>;
};
function CheckoutLeg({ leg, error, wallet, channels, onSetupChannel, busy, active, view, post, run }: LegProps) {
  const fee = leg.kind === "protocol-fee",
    title = fee
      ? "Success fee"
      : leg.recipient
        ? "You receive"
        : leg.payer
          ? "You pay"
          : "Payout";
  const [invoice, setInvoice] = useState(""),
    [proof, setProof] = useState(""),
    [reviewedHash, setReviewedHash] = useState<string | null>(null);
  const [externalEntry, setExternalEntry] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState(false);
  const receiveForm = useId();
  const formatted = assetAmount(leg.amount, leg.asset);
  const capacity = channels ? walletCapacity(channels, leg.asset) : null;
  const direction = leg.payer ? "send" : "receive";
  const available = capacity && (leg.payer ? capacity.largestOutgoing : capacity.largestIncoming);
  const short = available !== null && available < BigInt(leg.amount);
  const relevant = (leg.payer || leg.recipient) && !["held", "paid", "proven"].includes(leg.state);
  const needsCapacity = active && !!wallet && short && relevant &&
    (leg.payer || (!externalEntry && (!leg.hash || isLocalInvoice(leg, wallet))));
  const setup = () => { setReviewedHash(null); onSetupChannel?.(leg.asset, direction, leg.key, String(leg.amount)); };
  const crossCurrency = !fee && view.legs.some(
    (other) => other.kind === "payout" && other.asset.resource !== leg.asset.resource,
  );
  const allowed = active || (fee && view.state === "collecting");
  const expired = !!leg.expiresAt && Date.parse(leg.expiresAt) <= Date.now();
  const canReceive =
    leg.recipient &&
    !fee &&
    active &&
    !leg.disclosed &&
    (leg.state === "waiting" || leg.state === "open" || leg.state === "expired");
  const showChoice = canReceive && (!leg.hash || expired || editingInvoice);
  const canReserve =
    allowed &&
    fee &&
    leg.payer &&
    ["waiting", "preparing", "expired", "cancelled"].includes(leg.state);
  const canProve =
    active &&
    !fee &&
    leg.payer &&
    leg.disclosed &&
    leg.state !== "proven" &&
    !!leg.hash;
  const execute = (work: () => Promise<string>) => void run(leg.key, work);
  async function register(value: string) {
    await post("invoice", { leg: leg.key, invoice: value.trim() });
    setInvoice("");
    setExternalEntry(false);
    setEditingInvoice(false);
    return "Receiving invoice saved.";
  }
  async function submitProof(value: string) {
    await post("proof", { leg: leg.key, hash: leg.hash, proof: value.trim() });
    setProof("");
    return "Payment proof verified.";
  }
  return (
    <div className="personal-leg">
      <div className="personal-leg-heading">
        <div>
          <h3>{title}</h3>
          <p>
            {leg.payer ? "You" : leg.from} → {leg.recipient ? "You" : leg.to}
          </p>
        </div>
        <strong>{formatted}</strong>
      </div>
      <span className="personal-state" data-state={leg.state}>
        {expired && leg.state === "open"
          ? "Invoice expired"
          : statuses[leg.state] || leg.state}
      </span>
      {error && <p role="alert" className="personal-error">{error}</p>}
      {needsCapacity && onSetupChannel && <div className="checkout-capacity-note">
        <span>{capacity?.ready ? "Available to " + direction + " on one channel" : "Ready channel capacity"} · {assetAmount(available!.toString(), leg.asset)}. This transfer needs {formatted}.</span>
        <Action onClick={setup}>{direction === "send" ? "Set up outgoing capacity" : "Arrange incoming capacity"}</Action>
      </div>}
      {canReserve && (
        <Action
          disabled={busy}
          onClick={() =>
            execute(async () => {
              await post("hold", { leg: leg.key });
              return "Fee invoice ready. Approve the reservation in your wallet.";
            })
          }
        >
          Prepare fee reservation
        </Action>
      )}
      {active && leg.recipient && !fee && leg.state === "open" && !expired && !showChoice && (
        <div className="receiving-instructions">
          <p>{wallet && isLocalInvoice(leg, wallet)
            ? "On a phone, keep this wallet tab in front until the payment arrives. Switching apps can pause it."
            : "Your invoice is saved. You can leave this trade while the wallet that issued the invoice stays online."}</p>
          {!wallet && <a href={walletLink(view.id)}>Reopen wallet if receiving in this browser</a>}
          {canReceive && <Action disabled={busy} onClick={() => setEditingInvoice(true)}>Change receiving wallet</Action>}
        </div>
      )}
      {showChoice && <div className="receiving-options">
        {editingInvoice && <p>The current invoice stays in use until you save its replacement.</p>}
        <div className="receiving-actions">
          {wallet ? (
            <Action primary disabled={busy} onClick={() => execute(async () => register(await wallet.invoice(leg)))}>
              Receive in this browser
            </Action>
          ) : <a className="ui-action ui-primary" href={walletLink(view.id)}>Use my in-app wallet</a>}
          <Action aria-expanded={externalEntry} aria-controls={receiveForm} disabled={busy}
            onClick={() => setExternalEntry(!externalEntry)}>Use an always-on Fiber wallet</Action>
          {editingInvoice && <Action disabled={busy} onClick={() => { setEditingInvoice(false); setExternalEntry(false); }}>Keep current invoice</Action>}
        </div>
        {externalEntry ? <form id={receiveForm} onSubmit={event => {
          event.preventDefault();
          execute(() => register(invoice));
        }}>
          <p>Your Fiber node must keep running when you close this app. Create a signed testnet invoice for {formatted} using SHA-256 and this exact description.</p>
          <code>{leg.reference}</code>
          <Action disabled={busy} onClick={() => execute(async () => {
            await navigator.clipboard.writeText(leg.reference);
            return "Invoice description copied.";
          })}>Copy description</Action>
          <label>Receiving invoice
            <textarea required autoComplete="off" spellCheck={false} maxLength={8192}
              value={invoice} onChange={e => setInvoice(e.target.value)} />
          </label>
          <Action primary type="submit" disabled={busy || !invoice.trim()}>Attach receiving invoice</Action>
        </form> : <p>The in-app wallet runs in this browser. An always-on Fiber wallet can receive after you close the app.</p>}
      </div>}
      {leg.payable && leg.payer && wallet && (
        <div>
          {!reviewedHash || reviewedHash !== leg.hash ? (
            <Action primary disabled={busy} onClick={() => setReviewedHash(leg.hash)}>
              {fee ? "Review reservation" : "Review payment"}
            </Action>
          ) : (
            <WalletDialog title={fee ? "Review fee reservation" : "Review payment"} onClose={() => setReviewedHash(null)}>
              <div className="payment-review-value"><strong>{formatted}</strong><span>{leg.from} → {leg.to}</span></div>
              <p>
                {fee ? "This amount stays reserved until everyone confirms completion." : "Your wallet sends this amount directly to the receiving invoice."} The routing fee limit is zero.
              </p>
              {crossCurrency && (
                <p>Each currency travels separately. Once this payment settles, it stays with the recipient even if the other payment fails.</p>
              )}
              {channels === undefined && <p role="status">Checking your available channel balance…</p>}
              {needsCapacity && <p role="status">Your available outgoing capacity is {assetAmount(available!.toString(), leg.asset)}. Fund a matching channel before sending.</p>}
              {needsCapacity && onSetupChannel && <Action primary onClick={setup}>Set up outgoing capacity</Action>}
              <Action
                primary
                disabled={busy || needsCapacity || channels === undefined}
                onClick={() =>
                  execute(async () => {
                    setReviewedHash(null);
                    const original = fee
                      ? leg
                      : ((await post("pay-invoice", {
                          leg: leg.key,
                          hash: reviewedHash,
                        })) as PersonalLeg);
                    const result = await wallet.pay(original);
                    return result.proof && !fee
                      ? submitProof(result.proof)
                      : result.message;
                  })
                }
              >
                {fee ? "Reserve " : "Pay "}
                {formatted}
              </Action>
            </WalletDialog>
          )}
        </div>
      )}
      {canProve && wallet && (
        <Action
          disabled={busy}
          onClick={() =>
            execute(async () => submitProof(await wallet.receipt(leg)))
          }
        >
          Check my payment receipt
        </Action>
      )}
      {allowed && (leg.payable || canProve) && (
        <details>
          <summary>Use another Fiber wallet</summary>
          {leg.payable && !leg.invoice && (
            <Action
              disabled={busy}
              onClick={() =>
                execute(async () => {
                  await post("pay-invoice", { leg: leg.key, hash: leg.hash });
                  return "The original invoice is ready to copy.";
                })
              }
            >
              Show payment invoice
            </Action>
          )}
          {leg.invoice && (
            <div className="personal-fields">
              <label>
                Pay this invoice from your Fiber testnet wallet
                <textarea
                  readOnly
                  value={leg.invoice}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </label>
              <Action
                onClick={() =>
                  execute(async () => {
                    await navigator.clipboard.writeText(leg.invoice!);
                    return "Invoice copied.";
                  })
                }
              >
                Copy invoice
              </Action>
            </div>
          )}
          {canProve && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                execute(() => submitProof(proof));
              }}
            >
              <label>
                Payment preimage from your successful receipt
                <input
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={proof}
                  required
                  onChange={(e) => setProof(e.target.value)}
                />
              </label>
              <Action type="submit" disabled={busy || !proof.trim()}>
                Verify payment proof
              </Action>
            </form>
          )}
        </details>
      )}
      {active && !fee && leg.state === "open" && leg.hash && (leg.payer || leg.recipient) &&
        <PayoutRouteDetails key={leg.hash} agreement={view.id} leg={leg.key} hash={leg.hash} amount={formatted} disclosed={leg.disclosed} />}
      {active &&
        expired &&
        leg.disclosed &&
        leg.state === "open" &&
        !fee &&
        (leg.payer || leg.recipient) && (
          <details>
            <summary>Recover an expired payment</summary>
            <p>
              Check this hash in your original wallet. Continue only when it
              shows a final unpaid outcome. Both people must agree before a
              fresh invoice can be issued.
            </p>
            <Action
              disabled={busy || leg.replacementApproved}
              onClick={() =>
                execute(async () => {
                  await post("replace-expired", {
                    leg: leg.key,
                    hash: leg.hash,
                    confirm: true,
                  });
                  return "Your replacement approval was saved.";
                })
              }
            >
              {leg.replacementApproved
                ? "Waiting for the other participant"
                : "I checked that this invoice was unpaid"}
            </Action>
          </details>
        )}
      {leg.hash && (
        <details>
          <summary>Payment record</summary>
          <code>{leg.hash}</code>
          {leg.verifiedAt && (
            <p>
              Verified{" "}
              <time dateTime={leg.verifiedAt}>
                {new Date(leg.verifiedAt).toLocaleString()}
              </time>
            </p>
          )}
        </details>
      )}
    </div>
  );
}
