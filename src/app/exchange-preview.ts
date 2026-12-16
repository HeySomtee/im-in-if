import { FIT_FEE } from "../matching/fee.ts";
import { PRICE_ASSETS, PriceUnavailable, referenceConversion } from "../market/prices.ts";
import type { PriceAsset, PriceSnapshot } from "../market/prices.ts";
import { baseUnits, humanUnits } from "../market/units.ts";

/** The editable amount is always the amount converted. The quote API adds the fee to CKB funding. */
export function exchangeInput(amount: string, from: PriceAsset) {
  return baseUnits(amount, PRICE_ASSETS[from].decimals);
}

export function exchangeTotal(amount: string, from: PriceAsset) {
  const input = BigInt(exchangeInput(amount, from));
  return humanUnits(String(input + (from === "CKB" ? BigInt(FIT_FEE) : 0n)), PRICE_ASSETS[from].decimals);
}

export function exchangeFee(from: PriceAsset, to: PriceAsset) {
  const value = humanUnits(String(FIT_FEE), PRICE_ASSETS.CKB.decimals) + " CKB";
  return from === "CKB" ? "+ " + value : to === "CKB" ? value + " from payout" : "None";
}

/** Informational only. Submission always asks the server for a new quote. */
export function exchangePreview(
  draft: { from: PriceAsset; to: PriceAsset; amount: string; minimum: string; fixedOutput: string },
  feeBps: number, exact: boolean, snapshot?: PriceSnapshot, now = Date.now(),
) {
  const { from, to, amount, minimum, fixedOutput } = draft;
  const decimals = PRICE_ASSETS[to].decimals;
  const deduction = to === "CKB" ? BigInt(FIT_FEE) : 0n;
  try {
    if (exact) {
      if (!fixedOutput.trim()) return { note: "Enter the amount you want after fees." };
      const target = baseUnits(fixedOutput, decimals);
      return { net: humanUnits(target, decimals), required: BigInt(target) + deduction };
    }
    if (!amount.trim()) return { note: "Enter a payment to see the estimate." };
    const input = exchangeInput(amount, from);
    if (!snapshot) return { note: "Waiting for a confirmed market price." };
    const conversion = referenceConversion(snapshot, {from, to, amount: input, feeBps}, now);
    const required = BigInt(conversion.netOutput);
    const net = required - deduction;
    if (net <= 0n) return { note: "Increase the payment to cover the success fee." };
    const below = minimum.trim() && BigInt(baseUnits(minimum, decimals, true)) > net;
    return { net: humanUnits(String(net), decimals), required, below: Boolean(below) };
  } catch (error) {
    return { note: error instanceof PriceUnavailable ? "Waiting for a confirmed market price." :
      error instanceof Error ? error.message : "Check the amounts." };
  }
}
