import type { FiberAsset } from "../payments/assets.ts";

export type OrderRole = "customer" | "provider";
export type OrderStatus =
  | "draft"
  | "funding"
  | "awaiting-provider"
  | "settling"
  | "releasing"
  | "refunding"
  | "complete"
  | "cancelled"
  | "expired"
  | "attention";
export type Quantity = { asset: FiberAsset; amount: string };
export type OrderTerms = {
  customerSends: Quantity;
  providerSends: Quantity;
  customerReceives: Quantity;
  providerReceives: Quantity;
  fee: Quantity;
  feePolicy: string;
};
export type OrderReceipt = Quantity & {
  kind: "deposit" | "payout" | "fee" | "refund";
  role: OrderRole;
  hash: string;
  status: "ready" | "pending" | "held" | "confirming" | "paid" | "cancelled" | "expired" | "failed";
  verifiedAt?: string;
};
export type CapacityRequirement = { resource: string; direction: "send" | "receive"; amount: string };
export type HeldOrderView = {
  id: string;
  version: string;
  role: OrderRole;
  status: OrderStatus;
  expiresAt: string;
  approved: boolean;
  canApprove: boolean;
  canCancel: boolean;
  configured: boolean;
  pricing: "market" | "fixed";
  minimumReceived: string;
  providerFeeCapBps: number;
  rateStatus: "ready" | "below-minimum" | "unavailable";
  rateVersion: string | null;
  acceptedVersion: string | null;
  acceptedAt: string | null;
  payoutNeeded: boolean;
  refundNeeded: boolean;
  walletNode: string | null;
  feeCredit: { amount: string; reference: string; earnedAt: string } | null;
  terms: OrderTerms;
  requirements: CapacityRequirement[];
  receipts: OrderReceipt[];
};
export const orderInvoiceReference = (
  id: string,
  version: string,
  role: OrderRole,
  kind: "deposit" | "refund" | "payout",
) => `Im In If order ${id} ${version.slice(0, 16)} ${role} ${kind}`;
export function roleAmounts(terms: OrderTerms, role: OrderRole) {
  return role === "customer"
    ? { send: terms.customerSends, receive: terms.customerReceives }
    : { send: terms.providerSends, receive: terms.providerReceives };
}
