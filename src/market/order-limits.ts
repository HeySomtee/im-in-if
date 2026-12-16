import { FIT_FEE } from "../matching/fee.ts";
import { PRICE_ASSETS, type PriceAsset } from "./prices.ts";
import { humanUnits } from "./units.ts";

const MAX_UNITS = 1_000_000_000_000n;

/** Amount and requested payout are both net. Check the actual obligations before either wallet can fund. */
export function orderLimitIssue(order: {
  from: PriceAsset;
  to: PriceAsset;
  amount: string;
  target: string;
  available: string;
  feeBps: number;
}): string | undefined {
  const { from, to, amount, target, available, feeBps } = order;
  const fee = BigInt(FIT_FEE);
  if (from === "CKB" && BigInt(amount) + fee > MAX_UNITS)
    return "Enter up to " + humanUnits(String(MAX_UNITS - fee), PRICE_ASSETS.CKB.decimals) + " CKB before the success fee.";
  const release = BigInt(target) + (to === "CKB" ? fee : 0n);
  if (release * 10_000n / (10_000n - BigInt(feeBps)) > MAX_UNITS)
    return "Reduce the requested payout to leave room for fees.";
  if (release > BigInt(available))
    return "The provider cannot cover this payout and its fees. Request less or choose another provider.";
}
