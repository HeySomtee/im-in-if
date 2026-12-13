import { CKB_RESOURCE } from "./fee.ts";
import type { Fit, Transfer } from "./model.ts";

export const PERSONAL_CHECKOUT = "personal-v1";
export const PERSONAL_PREFIX = "wallet:";
export const TREASURY = "protocol-treasury";

export interface CheckoutTransfer extends Transfer {
  key: string;
  kind: "payout" | "protocol-fee";
}

/** All approved inputs are conserved. Prefer one fee hold when one contribution covers it. */
export function checkoutTransfers(fit: Fit): CheckoutTransfer[] {
  const payouts = fit.transfers.map((transfer, index): CheckoutTransfer => ({
    ...transfer,
    key: "payout-" + index,
    kind: "payout",
  }));
  const fee = fit.fee;
  if (!fee || fit.checkout !== PERSONAL_CHECKOUT) return payouts;
  const incoming = payouts
    .filter((t) => t.resource === CKB_RESOURCE && t.to === fee.recipient)
    .sort(
      (a, b) =>
        b.quantity - a.quantity ||
        a.from.localeCompare(b.from) ||
        a.key.localeCompare(b.key),
    );
  if (
    incoming.reduce((sum, t) => sum + t.quantity, 0) !== fee.gross ||
    fee.gross - fee.amount !== fee.net
  )
    throw Error("The approved CKB gross and net do not balance.");
  let remaining = fee.amount;
  const holds: CheckoutTransfer[] = [];
  for (const payment of incoming) {
    if (!remaining) break;
    const share = Math.min(payment.quantity, remaining);
    payment.quantity -= share;
    remaining -= share;
    holds.push({
      from: payment.from,
      to: TREASURY,
      resource: CKB_RESOURCE,
      quantity: share,
      kind: "protocol-fee",
      key: "fee-" + payment.from,
    });
  }
  if (remaining)
    throw Error("The approved CKB funding does not cover the success fee.");
  return [...payouts.filter((p) => p.quantity > 0), ...holds];
}
