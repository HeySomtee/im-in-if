import { FIT_FEE } from "./fee.ts";
import { InputError } from "./model.ts";

// The matcher and saved terms always use the gross limit. Convert only at entry.
export const MAX_CKB_GIVE_AMOUNT = 1_000_000_000_000 - FIT_FEE;

export function ckbGiveLimit(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > MAX_CKB_GIVE_AMOUNT)
    throw new InputError("Reduce the CKB amount to leave room for the success fee.");
  return amount + FIT_FEE;
}

/** An existing small cap can help fund a shared Fit. Never increase it on reopen. */
export function ckbEntryFromLimit(limit: number) {
  return limit > FIT_FEE
    ? { amount: limit - FIT_FEE, totalOnly: false }
    : { amount: limit, totalOnly: true };
}
