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
    const resource = resourceKey(field(row?.resource, "resource"));
    const quantity: unknown = row?.quantity;
    if (
      typeof quantity !== "number" ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 1_000_000_000
    )
      throw new InputError(
        "Quantities must be whole units from 1 through 1 billion.",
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
