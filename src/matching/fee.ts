import type { Order } from "./model.ts";
export const CKB_RESOURCE = "ckb shannon";
export const SHANNONS_PER_CKB = 100_000_000;
export const FEE_POLICY = "ckb1";
export const LEGACY_FEE_POLICY = "ckb10";
export type FeePolicy = typeof FEE_POLICY | typeof LEGACY_FEE_POLICY;
export const FIT_FEE = SHANNONS_PER_CKB;
export function feeForPolicy(policy: FeePolicy): number {
  return policy === LEGACY_FEE_POLICY ? 10 * SHANNONS_PER_CKB : FIT_FEE;
}
export interface FeeQuote {
  policy: FeePolicy;
  resource: typeof CKB_RESOURCE;
  recipient: string;
  amount: number;
  gross: number;
  net: number;
}
/** Reserve the success fee in the primary recipient's gross payout, preserving their net minimum. */
export function feeAdjusted(group: Order[], policy: FeePolicy = FEE_POLICY): {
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
  const amount = feeForPolicy(policy);
  const fee: FeeQuote = {
    policy,
    resource: CKB_RESOURCE,
    recipient: primary.order.id,
    amount,
    gross: primary.minimum + amount,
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
  return agreement.replace(/^(?:ckb10|ckb1):/, "").split("~");
}
