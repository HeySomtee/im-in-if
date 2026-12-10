import { InputError } from "../matching/model.ts";
export function baseUnits(
  value: string,
  decimals: number,
  allowZero = false,
): string {
  const text = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(text))
    throw new InputError(
      "Enter a positive amount using digits and a decimal point.",
    );
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > decimals || whole.length > 13)
    throw new InputError(
      `Use no more than ${decimals} decimal places and a supported amount.`,
    );
  const result =
    BigInt(whole) * 10n ** BigInt(decimals) +
    BigInt(fraction.padEnd(decimals, "0"));
  if (result < (allowZero ? 0n : 1n) || result > 1_000_000_000_000n)
    throw new InputError(
      "The amount is outside the supported base-unit limit.",
    );
  return String(result);
}
export function humanUnits(value: string, decimals: number): string {
  const digits = BigInt(value)
    .toString()
    .padStart(decimals + 1, "0");
  if (!decimals) return digits;
  const fraction = digits.slice(-decimals).replace(/0+$/, "");
  return digits.slice(0, -decimals) + (fraction ? "." + fraction : "");
}
export function feeBasisPoints(value: string): number {
  if (!/^(?:[0-4](?:\.\d{1,2})?|5(?:\.0{1,2})?)$/.test(value.trim()))
    throw new InputError(
      "Use a provider fee from 0% to 5%, with at most two decimal places.",
    );
  const [whole, fraction = ""] = value.trim().split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
