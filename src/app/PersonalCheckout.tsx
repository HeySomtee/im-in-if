import { useEffect, useId, useRef, useState } from "react";
import type { PersonalCheckoutView } from "../payments/personal";
import { Action } from "../design/system";
import { assetAmount } from "./asset-display";
import { api, ErrorNotice, useRemote } from "./navigation";
import type { Channel } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets";
import { WalletDialog } from "./WalletDialog";
import { walletCapacity } from "./wallet-capacity";
import { notify } from "./Feedback";
import "./personal-checkout.css";

export type PersonalLeg = PersonalCheckoutView["legs"][number];
export interface CheckoutWallet {
  invoice(leg: PersonalLeg): Promise<string>;
  pay(leg: PersonalLeg): Promise<{ proof?: string; message: string }>;
  receipt(leg: PersonalLeg): Promise<string>;
  received(leg: PersonalLeg): Promise<boolean>;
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
  onSetupChannel?: (asset: FiberAsset, direction: "send" | "receive") => void;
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
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [release, setRelease] = useState(false);
  const [failedLeg, setFailedLeg] = useState("");
  const [handover, setHandover] = useState(false);
  const actionLock = useRef(false);
  const heading = useId();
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
        ((leg.recipient && leg.kind === "payout") ||
          (leg.payer && leg.kind === "protocol-fee"));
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
        } else if (leg.kind === "protocol-fee")
          await api("checkout/hold", base);
        else
          await api("checkout/invoice", {
            ...base,
            invoice: await wallet.invoice(leg),
          });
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
    setFailedLeg("");
    setError("");
    setNotice("");
    try {
      const message = await work();
      setNotice(message);
      notify(message, "success");
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      const message = /no path found/i.test(detail)
        ? "Fiber could not find a route to the recipient. Check the sending and receiving channels, then review the same payment again."
        : /max outbound liquidity|insufficient balance.*route/i.test(detail)
          ? "Your ready channel has too little outgoing capacity for this payment."
          : detail || "Unable to complete this wallet action.";
      setError(message);
      setFailedLeg(key);
      notify(message, "error");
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
  const routeIssue = /route|channel|capacity|liquidity/i.test(error) && view?.legs.find(leg => leg.key === failedLeg && leg.payer);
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
  const awaiting = view?.legs.find(
    (l) => l.kind === "payout" && l.state === "waiting",
  );
  const instruction = view?.completed
    ? "Each payment below has its own record."
    : view?.state === "cancelled"
      ? "To trade again, start a new exchange with fresh offers."
      : view?.state === "cancelling"
        ? "Your cancellation is saved. Fiber will release each fee reservation automatically."
        : view?.payoutsComplete && view.holdsReady
          ? "Check that you received everything you agreed to, then confirm completion."
          : feeShare && !view?.holdsReady
            ? "Reserve " +
              assetAmount(feeShare.amount, feeShare.asset) +
              " from your Fiber wallet before sending the payout."
            : awaiting?.recipient
              ? "Open your payment wallet so the payer can send what you’re owed."
              : awaiting
                ? "Waiting for " + awaiting.to + " to supply a receiving invoice."
                : "Check your transfer below. Each payment uses the payer’s own testnet funds.";
  return (
    <section
      className={"fiber-payments personal-checkout " + (inWallet ? "wallet-checkout" : "embedded-checkout")}
      aria-labelledby={heading}
    >
      <header>
        <h2 id={heading} tabIndex={-1}>
          {view?.completed ? "Exchange receipt" : "Settle from your wallet"}
        </h2>
        <p>{instruction}</p>
      </header>
      {remote.error && (
        <ErrorNotice message={remote.error} retry={remote.refresh} />
      )}
      {error && (
        <p role="alert" className="personal-error">
          {error}
        </p>
      )}
      {routeIssue && onSetupChannel && <div className="checkout-capacity-note">
        <p>Check your outgoing {routeIssue.asset.label} capacity. If it covers the payment, ask the recipient to check their incoming capacity and keep their wallet online.</p>
        <Action onClick={() => onSetupChannel(routeIssue.asset, "send")}>Check outgoing channel</Action>
      </div>}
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
          {!inWallet && (active || view.state === "collecting") && (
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
                <p>Check the payments and any physical items you agreed to exchange. {view.fee ? "Once everyone confirms, the treasury collects the reserved success fee." : "Once everyone confirms, the exchange is complete."}</p>
                <Action
                  primary
                  disabled={busy || !view.holdsReady || !view.payoutsComplete}
                  onClick={() =>
                    void run("confirm", async () => {
                      setHandover(false);
                      if (wallet)
                        for (const leg of view.legs.filter(
                          (l) => l.recipient && l.kind === "payout",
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
                <><Action className="checkout-cancel" disabled={!!pending} onClick={() => setRelease(true)}>Cancel checkout</Action>
                {release && <WalletDialog title="Cancel checkout?" onClose={() => setRelease(false)}>
                  <p>
                    Release unused reservations and close this checkout for
                    everyone.
                  </p>
                  <Action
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
    </section>
  );
}
type LegProps = {
  leg: PersonalLeg;
  wallet?: CheckoutWallet;
  channels?: readonly Channel[];
  onSetupChannel?: Props["onSetupChannel"];
  busy: boolean;
  active: boolean;
  view: PersonalCheckoutView;
  post: (path: string, fields?: object) => Promise<unknown>;
  run: (key: string, work: () => Promise<string>) => Promise<void>;
};
function CheckoutLeg({ leg, wallet, channels, onSetupChannel, busy, active, view, post, run }: LegProps) {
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
  const formatted = assetAmount(leg.amount, leg.asset);
  const capacity = channels ? walletCapacity(channels, leg.asset) : null;
  const direction = leg.payer ? "send" : "receive";
  const available = capacity && (leg.payer ? capacity.largestOutgoing : capacity.largestIncoming);
  const short = available !== null && available < BigInt(leg.amount);
  const relevant = (leg.payer || leg.recipient) && !["held", "paid", "proven"].includes(leg.state);
  const needsCapacity = active && !!wallet && short && relevant;
  const setup = () => { setReviewedHash(null); onSetupChannel?.(leg.asset, direction); };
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
    (leg.state === "waiting" || expired);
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
    return "Receiving invoice attached.";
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
      {canReceive && wallet && (
        <Action
          disabled={busy}
          onClick={() =>
            execute(async () => register(await wallet.invoice(leg)))
          }
        >
          Create my receiving invoice
        </Action>
      )}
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
      {allowed && (canReceive || leg.payable || canProve) && (
        <details>
          <summary>Use another Fiber wallet</summary>
          {canReceive && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                execute(() => register(invoice));
              }}
            >
              <p>
                Create a signed Fiber testnet invoice for {formatted} with
                SHA-256 and this exact description.
              </p>
              <code>{leg.reference}</code>
              <label>
                Receiving invoice
                <textarea
                  required
                  autoComplete="off"
                  spellCheck={false}
                  value={invoice}
                  onChange={(e) => setInvoice(e.target.value)}
                />
              </label>
              <Action type="submit" disabled={busy || !invoice.trim()}>
                Attach receiving invoice
              </Action>
            </form>
          )}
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
