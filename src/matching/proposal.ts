import type { Order, Lot } from "./model.ts";
import { feeAdjusted } from "./fee.ts";
import { verifyFit } from "./search.ts";

/** Aggregate availability is useful guidance; only verifyFit certifies a Fit. */
export function inspectProposal(
  orders: Order[],
  now = new Date().toISOString(),
) {
  const balance = new Map<string, number>();
  for (const order of feeAdjusted(orders).orders) {
    for (const lot of order.give)
      balance.set(
        lot.resource,
        (balance.get(lot.resource) ?? 0) + lot.quantity,
      );
    for (const lot of order.need)
      balance.set(
        lot.resource,
        (balance.get(lot.resource) ?? 0) - lot.quantity,
      );
  }
  const gaps: Lot[] = [],
    available: Lot[] = [];
  for (const [resource, quantity] of balance) {
    if (quantity < 0) gaps.push({ resource, quantity: -quantity });
    if (quantity > 0) available.push({ resource, quantity });
  }
  const fit = verifyFit(orders, now);
  return { gaps, available, fit };
}
