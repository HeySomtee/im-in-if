import type { Order } from "./model.ts";
export const CKB_RESOURCE = "ckb shannon";
export const SHANNONS_PER_CKB = 100_000_000;
export const FIT_FEE = 10 * SHANNONS_PER_CKB;
export const FEE_POLICY = "ckb10";
export interface FeeQuote {
  policy: typeof FEE_POLICY;
  resource: typeof CKB_RESOURCE;
  recipient: string;
  amount: number;
  gross: number;
  net: number;
}
/** Reserve the success fee in the primary recipient's gross payout, preserving their net minimum. */
export function feeAdjusted(group: Order[]): {
  orders: Order[];
  fee: FeeQuote | null;
} {
  const recipients = group
    .flatMap((order) => {
      const need = order.need.find((lot) => lot.resource === CKB_RESOURCE);
      return need ? [{ order, minimum: need.quantity }] : [];
    })
    .sort(
      (a, b) => b.minimum - a.minimum || a.order.id.localeCompare(b.order.id),
    );
  const primary = recipients[0];
  if (!primary) return { orders: group, fee: null };
  const fee: FeeQuote = {
    policy: FEE_POLICY,
    resource: CKB_RESOURCE,
    recipient: primary.order.id,
    amount: FIT_FEE,
    gross: primary.minimum + FIT_FEE,
    net: primary.minimum,
  };
  return {
    fee,
    orders: group.map((order) =>
      order.id === primary.order.id
        ? {
            ...order,
            need: order.need.map((lot) =>
              lot.resource === CKB_RESOURCE
                ? { ...lot, quantity: fee.gross }
                : lot,
            ),
          }
        : order,
    ),
  };
}
export function fitMembers(id: string) {
  const agreement = id.startsWith("wallet:") ? id.slice("wallet:".length) : id;
  return (agreement.startsWith(`${FEE_POLICY}:`) ? agreement.slice(FEE_POLICY.length + 1) : agreement).split("~");
}
