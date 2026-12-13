import { CKB_RESOURCE, SHANNONS_PER_CKB } from "./fee.ts";
import type { FeeQuote } from "./fee.ts";
export interface Lot {
  resource: string;
  quantity: number;
}
export interface Terms {
  give: Lot[];
  need: Lot[];
  from: string | null;
  until: string | null;
}
export interface Order extends Terms {
  id: string;
  room: string;
  actor: string;
  name: string;
}
export interface Transfer {
  from: string;
  to: string;
  resource: string;
  quantity: number;
}
export interface Fit {
  checkout?: "personal-v1";
  fee?: FeeQuote;
  id: string;
  orders: string[];
  transfers: Transfer[];
  from: string | null;
  until: string | null;
}
export interface Room {
  id: string;
  name: string;
}
export function resourceKey(label: string) {
  return label.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}
export const isPaymentResource = (value: string) => /^(usdt|usdc|cwbtc)$/.test(resourceKey(value)) || resourceKey(value).startsWith("fiber:");
export class InputError extends Error {}
export function field(value: unknown, label: string, max = 64): string {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new InputError("Enter a valid " + label + ".");
  return value.trim();
}
function lots(value: unknown): Lot[] {
  if (!Array.isArray(value) || !value.length || value.length > 12)
    throw new InputError("Use 1–12 resources on each side.");
  const result = value.map((row) => {
    const label = resourceKey(field(row?.resource, "resource", 128));
    const resource = label === 'ckb' ? CKB_RESOURCE : label;
    const input: unknown = row?.quantity;
    const quantity: unknown = label === 'ckb' && typeof input === 'number' && Number.isFinite(input) && Number(input.toFixed(8)) === input
      ? Math.round(input * SHANNONS_PER_CKB) : input;
    if (label === 'ckb' && (typeof input !== 'number' || !Number.isFinite(input) || Number(input.toFixed(8)) !== input))
      throw new InputError('CKB amounts support up to eight decimal places.');
    if (
      typeof quantity !== "number" ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 1_000_000_000_000
    )
      throw new InputError(
        "Quantities must be whole base units from 1 through 1 trillion.",
      );
    return { resource, quantity };
  });
  if (new Set(result.map((l) => l.resource)).size !== result.length)
    throw new InputError("Combine repeated resources into one row.");
  return result;
}
function instant(value: unknown) {
  if (value == null || value === "") return null;
  const s = field(value, "ISO date and time", 40),
    time = Date.parse(s);
  if (!Number.isFinite(time) || !/(Z|[+-]\d\d:\d\d)$/i.test(s))
    throw new InputError("Use a date and time including a timezone.");
  return new Date(time).toISOString();
}
export function parseTerms(
  input: Partial<Record<keyof Terms, unknown>>,
): Terms {
  const give = lots(input.give),
    need = lots(input.need),
    from = instant(input.from),
    until = instant(input.until);
  if (give.some((g) => need.some((n) => n.resource === g.resource)))
    throw new InputError("Use different resources on each side of your IF.");
  if (from && until && from >= until)
    throw new InputError("Availability must end after it starts.");
  return { give, need, from, until };
}
