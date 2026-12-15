import { useEffect, useRef, useState } from "react";
import { Action } from "../design/system";
import type { HeldOrderView } from "../market/held-order-types";
import type { FiberAsset } from "../payments/assets";
import type { BrowserWallet, Peer } from "./browser-fiber";
import { CapacitySetup, type CapacityApproval } from "./CapacitySetup";
import { api, useRemote } from "./navigation";
import { displayOrder, formatOrderAmount, receiptTitle, resumeKey } from "./held-order-display";
import "./held-currency-order.css";

const norm = (s: string) => s.toLowerCase().replace(/^0x/, "");
type Props = { id: string; wallet: BrowserWallet; assets: FiberAsset[]; peer: Peer | null };
const capacityWaiting = (msg: string) =>
  msg.startsWith("Channel setup approved.") || msg.startsWith("Channel setup is pending.");
export default function HeldCurrencyOrderWallet({ id, wallet, assets, peer }: Props) {
  const remote = useRemote<HeldOrderView>("currency-orders/order?id=" + encodeURIComponent(id), 5_000);
  const order = remote.data;
  const [capacity, setCapacity] = useState<CapacityApproval | null>(null);
  const [busy, setBusy] = useState<"approve" | "resume" | "check" | "cancel" | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [cancel, setCancel] = useState(false),
    [expanded, setExpanded] = useState(false);
  const alive = useRef(false),
    running = useRef(false),
    pausedOnError = useRef(false),
    autoSeen = useRef(new Set<string>());
  const model = order && displayOrder(order);
  const matching = !!order && (!order.walletNode || norm(order.walletNode) === norm(wallet.nodeId));
  const showCapacity =
    !!model &&
    matching &&
    !!order?.configured &&
    !model.finished &&
    (order.canApprove || (model.needsWallet && order.requirements.length > 0));
  const currentCapacity = !!model && capacity?.version === model.expectedCapacityVersion;
  const covered = !showCapacity || (currentCapacity && !!capacity?.ready);
  const canReview = covered || (currentCapacity && !!capacity?.canOpen);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  async function act(action: "approve" | "resume" | "check" | "cancel", explicit = true) {
    if (!order || !model || running.current) return;
    if (explicit && (action === "approve" || action === "resume")) pausedOnError.current = false;
    running.current = true;
    setBusy(action);
    setFeedback(null);
    try {
      if (action === "cancel") {
        await api("currency-orders/cancel", { id, version: order.version });
        setCancel(false);
      } else if (action === "check") {
        await api("currency-orders/sync", { id });
      } else {
        if (!matching) throw Error("Open the wallet that approved this order.");
        const prepare = showCapacity
          ? async () => {
              if (!currentCapacity || !capacity) throw Error("Wait for the current channel check.");
              if (capacity.ready) return;
              if (!explicit || !capacity.canOpen)
                throw Error("Channel setup is pending. Return here when the channel is ready.");
              await capacity.confirm();
            }
          : undefined;
        const latest =
          action === "approve" || explicit
            ? await wallet.currencyOrder(order, prepare)
            : await wallet.resumeCurrencyOrder(order, prepare);
        if (latest.id !== id) throw Error("Reopen the original order to check its status.");
      }
    } catch (err) {
      const text = (err as Error).message || "Could not check this order. Try again.";
      if ((action === "approve" || action === "resume") && !capacityWaiting(text))
        pausedOnError.current = true;
      if (alive.current) setFeedback({ text, error: !capacityWaiting(text) });
    } finally {
      running.current = false;
      if (alive.current) {
        setBusy(null);
        remote.refresh();
      }
    }
  }
  // Polling may resume a previously authorized hold. It has no authority to open a new channel.
  useEffect(() => {
    if (
      !order ||
      !model?.needsWallet ||
      !matching ||
      !covered ||
      busy ||
      remote.error ||
      !order.configured ||
      document.hidden ||
      pausedOnError.current
    )
      return;
    const key = resumeKey(order, wallet.nodeId);
    if (autoSeen.current.has(key)) return;
    autoSeen.current.add(key);
    void act("resume", false);
  }, [order, matching, covered, busy, remote.error, wallet]);
  if (!order || !model)
    return (
      <section className="held-order">
        <h2>Your exchange order</h2>
        <p role="status">{remote.error || "Opening this exchange…"}</p>
        {remote.error && <Action onClick={remote.refresh}>Try again</Action>}
      </section>
    );
  const expired = Date.parse(order.expiresAt) <= Date.now();
  const awaitingDeadline = ["draft", "awaiting-provider", "funding"].includes(order.status);
  const blocked = !!busy || !!remote.error || !order.configured || !matching;
  const initial = order.canApprove && !expired;
  const retry = model.needsWallet && (!expired || !awaitingDeadline);
  const localTime = new Date(order.expiresAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
  const fee = formatOrderAmount(order.terms.fee);
  return (
    <section className="held-order" aria-label="Currency exchange checkout">
      <header>
        <p>
          {model.customer ? "Customer" : "Provider"} ·{" "}
          {order.pricing === "market" ? "Market price" : "Fixed amounts"}
        </p>
        <h2>{model.heading}</h2>
      </header>
      <dl className="held-order-amounts">
        <div>
          <dt>{model.giveLabel}</dt>
          <dd>{model.give ?? "Waiting for price"}</dd>
        </div>
        <div>
          <dt>{model.receiveLabel}</dt>
          <dd>{model.receive}</dd>
        </div>
      </dl>
      {model.estimate && (
        <p>
          Current net estimate <strong>{model.estimate}</strong>
        </p>
      )}
      {model.floating && model.stale && model.customer && (
        <p role="status">Live price unavailable. The minimum stays in effect.</p>
      )}
      {model.floating && !model.customer && (
        <p>
          Customer minimum <strong>{model.floor}</strong>
        </p>
      )}
      <p role="status">{model.next}</p>
      {!order.configured && !model.finished && (
        <p role="alert">The testnet escrow is unavailable. You can check the status again later.</p>
      )}
      {!matching && !model.finished && (
        <p role="status">Open the original browser wallet that approved this order to continue.</p>
      )}
      {remote.error && <p role="alert">Latest status unavailable. Check again before continuing.</p>}
      <div className="held-order-terms">
        <span>
          Success fee <strong>{fee}</strong>
        </span>
        {!model.finished && awaitingDeadline && (
          <span>
            {expired ? "Window ended" : "Funding ends"}{" "}
            <strong>
              <time dateTime={order.expiresAt}>{localTime}</time>
            </strong>
          </span>
        )}
      </div>
      {initial && (
        <p className="held-order-disclosure">
          The 30-minute funding window starts when the order opens. Escrow earns the fee after both
          payouts succeed.
        </p>
      )}
      {showCapacity && (
        <div className="held-order-capacity">
          {currentCapacity && capacity?.ready && (
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
              Channels ready <span>{expanded ? "Hide balances" : "View balances"}</span>
            </button>
          )}
          <div hidden={currentCapacity && !!capacity?.ready && !expanded}>
            <CapacitySetup
              scope={{ kind: "order", id }}
              wallet={wallet}
              peer={peer}
              assets={assets}
              onApproval={setCapacity}
            />
          </div>
        </div>
      )}
      {feedback && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
      <div className="held-order-actions">
        {initial ? (
          <Action primary disabled={blocked || !canReview} onClick={() => void act("approve")}>
            {busy === "approve" ? "Approving…" : model.approve}
          </Action>
        ) : retry && matching ? (
          <Action primary disabled={blocked || !canReview} onClick={() => void act("resume")}>
            {busy === "resume"
              ? "Checking wallet…"
              : canReview && !covered
                ? "Approve channel setup and continue"
                : order.refundNeeded
                  ? "Receive my refund"
                  : order.payoutNeeded
                    ? "Receive my payout"
                    : "Continue approved order"}
          </Action>
        ) : null}
        {!model.finished && (
          <Action disabled={!!busy} onClick={() => void act("check")}>
            {busy === "check" ? "Checking…" : "Check exchange status"}
          </Action>
        )}
      </div>
      <details className="held-order-record">
        <summary>Order details and receipts</summary>
        <dl>
          <div>
            <dt>Order reference</dt>
            <dd>
              <code>{id}</code>
            </dd>
          </div>
          <div>
            <dt>Provider fee cap</dt>
            <dd>{order.providerFeeCapBps / 100}%</dd>
          </div>
          <div>
            <dt>Funding deadline</dt>
            <dd>
              <time dateTime={order.expiresAt}>{new Date(order.expiresAt).toLocaleString()}</time>
            </dd>
          </div>
          {order.feeCredit && (
            <div>
              <dt>Earned escrow fee</dt>
              <dd>
                {formatOrderAmount(order.terms.fee, order.feeCredit.amount)} · Accounting credit
                <br />
                <code>{order.feeCredit.reference}</code>
              </dd>
            </div>
          )}
        </dl>
        {order.receipts.length ? (
          <ul>
            {order.receipts.map((r) => (
              <li key={r.hash}>
                <strong>
                  {receiptTitle(r, order.role)} · {formatOrderAmount(r)}
                </strong>
                <span>
                  {r.status === "ready"
                    ? "Invoice ready"
                    : r.status === "paid"
                      ? "Paid"
                      : r.status === "held"
                        ? "Reserved on Fiber"
                        : r.status}
                </span>
                <code>{r.hash}</code>
              </li>
            ))}
          </ul>
        ) : (
          <p>Receipts appear here when Fiber issues an invoice.</p>
        )}
      </details>
      {order.canCancel && (
        <div className="held-order-cancel">
          {cancel ? (
            <>
              <p>Cancel this order and release its outstanding holds?</p>
              <div className="held-order-actions">
                <Action disabled={!!busy} onClick={() => void act("cancel")}>
                  Confirm cancellation
                </Action>
                <Action disabled={!!busy} onClick={() => setCancel(false)}>
                  Keep order
                </Action>
              </div>
            </>
          ) : (
            <button type="button" disabled={!!busy} onClick={() => setCancel(true)}>
              Cancel order
            </button>
          )}
        </div>
      )}
    </section>
  );
}
