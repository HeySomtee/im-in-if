import { useEffect, useRef, useState } from "react";
import { Action } from "../design/system";
import type { HeldOrderView } from "../market/held-order-types";
import type { FiberAsset } from "../payments/assets";
import type { BrowserWallet, Peer } from "./browser-fiber";
import type { Channel } from "@nervosnetwork/fiber-js";
import { CapacitySetup } from "./CapacitySetup";
import { api, useRemote } from "./navigation";
import {
  displayOrder,
  formatOrderAmount,
  orderChannels,
  receiptTitle,
  resumeKey,
} from "./held-order-display";
import { PaymentActivity } from "./PaymentActivity";
import "./held-currency-order.css";

const norm = (s: string) => s.toLowerCase().replace(/^0x/, "");
type Props = {
  id: string;
  wallet: BrowserWallet;
  assets: FiberAsset[];
  peer: Peer | null;
  channels?: Channel[];
};
export default function HeldCurrencyOrderWallet({ id, wallet, assets, peer, channels }: Props) {
  const remote = useRemote<HeldOrderView>("currency-orders/order?id=" + encodeURIComponent(id), 5_000);
  const order = remote.data;
  const [failedRoute, setFailedRoute] = useState(false);
  const [busy, setBusy] = useState<"approve" | "resume" | "check" | "cancel" | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [cancel, setCancel] = useState(false);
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
  const local = order && channels && orderChannels(order, channels);
  const delivering = order?.status === "settling" || order?.status === "refunding";
  const needsIncoming = delivering && local?.some((r) => r.direction === "receive" && !r.covered);
  const setupLeg = failedRoute && !delivering ? "send" : needsIncoming ? "receive" : undefined;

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
        const latest =
          action === "approve" || explicit
            ? await wallet.currencyOrder(order)
            : await wallet.resumeCurrencyOrder(order);
        if (latest.id !== id) throw Error("Reopen the original order to check its status.");
        if (alive.current) setFailedRoute(false);
      }
    } catch (err) {
      const message = (err as Error).message;
      const text =
        message === "Server error. Please retry." || !message
          ? "The latest receipt is unavailable. Check this order again later. Do not send another payment."
          : message;
      if (action === "approve" || action === "resume") {
        pausedOnError.current = true;
        if (alive.current) setFailedRoute((err as Error).name === "OrderDepositRouteUnavailable");
      }
      if (alive.current) setFeedback({ text, error: true });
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
  }, [order, matching, busy, remote.error, wallet]);
  if (!order || !model)
    return (
      <p role="status" className="order-loading">
        {remote.error || "Checking exchange status…"}
        {remote.error && <Action onClick={remote.refresh}>Try again</Action>}
      </p>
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
  const fee = model.returning ? "None charged" : formatOrderAmount(order.terms.fee);
  return (
    <PaymentActivity
      title={model.heading}
      finished={model.finished}
      success={order.status === "complete"}
      attention={!!remote.error || (!model.finished && !!feedback?.error) || order.status === "attention"}
      status={
        remote.error
          ? "Exchange status unavailable"
          : feedback?.error && !model.finished
            ? "Exchange needs attention"
            : model.heading
      }
      detail={
        model.finished
          ? model.returning
            ? "View order details"
            : "View receipt · Received " + model.receive
          : (model.customer ? "My exchange" : "Incoming order") + (model.give ? " · " + model.give : "")
      }
    >
      <div className="held-order" role="region" aria-label="Currency exchange checkout">
        <p className="order-context">
          {model.customer ? "My exchange" : "Incoming order"} ·{" "}
          {order.pricing === "market" ? "Market price" : "Fixed amounts"}
        </p>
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
        {!matching && !model.finished && (!model.returning || model.needsWallet) && (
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
            Your wallet tries the signed invoice on existing channels. Opening a new channel needs separate
            approval. Both holds are due within 30 minutes. Escrow earns the fee after both payouts.
          </p>
        )}
        {feedback && !model.finished && <p role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
        <div className="held-order-actions">
          {initial ? (
            <Action primary disabled={blocked} onClick={() => void act("approve")}>
              {busy === "approve" ? "Approving…" : model.approve}
            </Action>
          ) : retry && matching ? (
            <Action primary disabled={blocked} onClick={() => void act("resume")}>
              {busy === "resume"
                ? "Checking wallet…"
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
        {showCapacity && (
          <div className="held-order-capacity">
            {local && local.length > 0 && (
              <details>
                <summary>Existing channel balances</summary>
                {local.map((line) => (
                  <p key={line.direction + line.asset.resource}>
                    To {line.direction} {formatOrderAmount(line)} ·{" "}
                    {formatOrderAmount(line, line.available)} usable on your largest matching channel.
                  </p>
                ))}
                <p>Fiber checks the route for the exact invoice. A receipt confirms the transfer.</p>
              </details>
            )}
            <CapacitySetup
              scope={{ kind: "order", id, leg: setupLeg }}
              wallet={wallet}
              peer={peer}
              assets={assets}
              monitorOnly={!setupLeg}
            />
          </div>
        )}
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
                          : r.status === "confirming"
                            ? "Awaiting final confirmation"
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
                  <Action danger disabled={!!busy} onClick={() => void act("cancel")}>
                    Confirm cancellation
                  </Action>
                  <Action disabled={!!busy} onClick={() => setCancel(false)}>
                    Keep order
                  </Action>
                </div>
              </>
            ) : (
              <Action danger disabled={!!busy} onClick={() => setCancel(true)}>
                Cancel order
              </Action>
            )}
          </div>
        )}
      </div>
    </PaymentActivity>
  );
}
