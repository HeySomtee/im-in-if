import {
  roleAmounts,
  type HeldOrderView,
  type OrderReceipt,
  type Quantity,
} from "../market/held-order-types.ts";
import { humanUnits } from "../market/units.ts";
import type { Channel } from "@nervosnetwork/fiber-js";
import { walletCapacity } from "./wallet-capacity.ts";

/** Local first/last-hop capacity can belong to any peer. Only the signed-invoice dry run checks the full route. */
export function orderChannels(order: HeldOrderView, channels: readonly Channel[]) {
  const {send, receive} = roleAmounts(order.terms, order.role);
  return order.requirements.map(need => {
    const asset = need.resource === send.asset.resource ? send.asset : receive.asset;
    if (asset.resource !== need.resource) throw Error("Unrecognized order currency.");
    const balances = walletCapacity(channels, asset);
    const available = need.direction === "send" ? balances.largestOutgoing : balances.largestIncoming;
    return { ...need, asset, available: String(available), covered: available >= BigInt(need.amount) };
  });
}

export function formatOrderAmount(q: Quantity, value = q.amount) {
  return (
    humanUnits(value, q.asset.decimals) + " " + (q.asset.symbol === "CWBTC" ? "cWBTC" : q.asset.symbol)
  );
}
export function displayOrder(v: HeldOrderView) {
  const { send, receive } = roleAmounts(v.terms, v.role);
  const customer = v.role === "customer";
  const floating = v.pricing === "market" && !v.acceptedAt;
  const stale = floating && v.rateStatus === "unavailable";
  const floor = formatOrderAmount(v.terms.customerReceives, v.minimumReceived);
  const finished = ["complete", "cancelled", "expired"].includes(v.status);
  const outgoing = v.receipts.find((r) => r.role === v.role && r.kind === "deposit");
  const outgoingPending = !!outgoing && ["ready", "pending"].includes(outgoing.status);
  const deliveryPending = ["settling", "refunding"].includes(v.status) && v.requirements.length > 0;
  const needsWallet =
    v.approved &&
    (v.payoutNeeded || v.refundNeeded || deliveryPending || (v.status === "funding" && outgoingPending));
  const amount = formatOrderAmount(send);
  let heading: string, next: string;
  switch (v.status) {
    case "draft":
      heading = customer ? "Review your order" : "Waiting for the customer";
      next = customer
        ? "Approving lets the testnet escrow hold your payment while the provider reviews the exchange."
        : "The customer must approve and fund their hold first.";
      break;
    case "funding":
      heading = v.approved ? "Funding the exchange" : "Waiting for the other wallet";
      next =
        outgoing?.status === "held"
          ? "Fiber has confirmed your hold. The other participant can continue separately."
          : "Your wallet can send only the approved amounts to this order’s escrow.";
      break;
    case "awaiting-provider":
      heading = customer ? "Waiting for the provider" : "Review the customer’s order";
      next =
        v.rateStatus === "below-minimum"
          ? "The live price is below the customer’s minimum. The order waits for an eligible rate."
          : stale
            ? "The price feed is unavailable. The order stays open until its deadline."
            : customer
              ? "Your funds are held. The provider can accept this order from their own wallet."
              : "Accepting fixes these amounts and authorizes the hold from your wallet.";
      break;
    case "settling":
      heading = "Delivering the payouts";
      next = v.payoutNeeded
        ? "Your wallet needs to issue a receiving invoice for the final amount."
        : "Each wallet can receive at a different time. Keep this wallet online while it receives.";
      break;
    case "releasing":
      heading = "Releasing the holds";
      next = "Fiber is checking each original hold. You can return here to see the result.";
      break;
    case "refunding":
      heading = "Returning collected funds";
      next = v.refundNeeded
        ? "This wallet needs to issue a return invoice for its full collected amount."
        : "Escrow is returning each collected deposit in its original currency. Keep the receiving wallet online.";
      break;
    case "complete":
      heading = "Exchange complete";
      next = "Fiber receipts confirm both payouts.";
      break;
    case "expired":
    case "cancelled":
      heading = v.status === "expired" ? "Order expired" : "Order cancelled";
      next = v.receipts.some((r) => r.kind === "refund" && r.status === "paid")
        ? "Any collected funds were returned. See the return receipts below."
        : "No exchange was made. Any outstanding holds have been released.";
      break;
    case "attention":
      heading = "Order needs review";
      next = "Check the original receipts and share this order reference with the pilot operator.";
      break;
  }
  return {
    customer,
    floating,
    stale,
    floor,
    finished,
    needsWallet,
    heading,
    next,
    outgoing,
    giveLabel: finished ? (v.status === "complete" ? "You paid" : "Proposed payment") : "You pay",
    give: stale && !customer ? null : amount,
    receiveLabel: finished
      ? v.status === "complete"
        ? "You received"
        : "Proposed receipt"
      : floating && customer
        ? "Minimum you receive"
        : "You receive",
    receive: floating && customer ? floor : formatOrderAmount(receive),
    estimate: floating && customer && !stale ? formatOrderAmount(receive) : null,
    approve: (customer ? "Approve and hold " : "Accept and hold ") + amount,
    expectedCapacityVersion: customer
      ? v.version
      : (v.acceptedVersion ?? v.rateVersion ?? (v.pricing === "fixed" ? v.version : null)),
  };
}
export function receiptTitle(receipt: OrderReceipt, own: HeldOrderView["role"]) {
  const who = receipt.role === own ? "Your" : receipt.role === "customer" ? "Customer" : "Provider";
  const kind =
    receipt.kind === "deposit" ? "deposit" : receipt.kind === "refund" ? "return" : receipt.kind;
  return who + " " + kind;
}
export function resumeKey(view: HeldOrderView, node: string) {
  return JSON.stringify([
    view.id,
    view.role,
    view.version,
    view.acceptedVersion,
    view.status,
    node,
    view.payoutNeeded,
    view.refundNeeded,
    view.receipts.map((r) => [r.kind, r.role, r.hash, r.status]),
  ]);
}
