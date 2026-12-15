import { PERSONAL_CHECKOUT, PERSONAL_PREFIX } from "./checkout.ts";
import { isPaymentResource } from "./model.ts";
import { feeAdjusted, FEE_POLICY, type FeePolicy } from "./fee.ts";
import type { Fit, Order, Transfer } from "./model.ts";

function windowFor(group: Order[]) {
  const starts = group.flatMap((o) => (o.from ? [o.from] : [])).sort();
  const ends = group.flatMap((o) => (o.until ? [o.until] : [])).sort();
  return { from: starts.at(-1) ?? null, until: ends[0] ?? null };
}
function deficit(group: Order[], policy: FeePolicy = FEE_POLICY) {
  const balance = new Map<string, number>();
  for (const o of feeAdjusted(group, policy).orders) {
    for (const lot of o.give)
      balance.set(
        lot.resource,
        (balance.get(lot.resource) ?? 0) + lot.quantity,
      );
    for (const lot of o.need)
      balance.set(
        lot.resource,
        (balance.get(lot.resource) ?? 0) - lot.quantity,
      );
  }
  return [...balance].find(([, amount]) => amount < 0)?.[0];
}
// Every lot is an integer number of the named unit. Give is a cap, need is a minimum.
function allocate(group: Order[]): Transfer[] {
  const supply = group.flatMap((o) =>
    o.give.map((g) => ({ ...g, owner: o.id })),
  );
  const transfers: Transfer[] = [];
  for (const o of group)
    for (const want of o.need) {
      let remaining = want.quantity;
      for (const lot of supply) {
        if (lot.resource !== want.resource || !lot.quantity) continue;
        const quantity = Math.min(remaining, lot.quantity);
        transfers.push({
          from: lot.owner,
          to: o.id,
          resource: lot.resource,
          quantity,
        });
        lot.quantity -= quantity;
        remaining -= quantity;
        if (!remaining) break;
      }
    }
  return transfers;
}
export function verifyFit(
  orders: Order[],
  now = new Date().toISOString(),
  personalPayments = true,
  policy: FeePolicy = FEE_POLICY,
): Fit | null {
  const group = [...orders].sort((a, b) => a.id.localeCompare(b.id));
  const { from, until } = windowFor(group);
  if (
    group.length < 2 ||
    group.length > 24 ||
    new Set(group.map((o) => o.actor)).size !== group.length ||
    (until && (until <= now || (from && from >= until))) ||
    deficit(group, policy)
  )
    return null;
  const { orders: adjusted, fee } = feeAdjusted(group, policy);
  const transfers = allocate(adjusted);
  if (group.some((o) => !transfers.some((t) => t.from === o.id))) return null;
  // All parties must take part in one connected exchange.
  const connected = new Set([group[0].id]);
  for (let n = 0; n < group.length; n++)
    for (const leg of transfers) {
      if (connected.has(leg.from) || connected.has(leg.to)) {
        connected.add(leg.from);
        connected.add(leg.to);
      }
    }
  if (connected.size !== group.length) return null;
  const ids = group.map((o) => o.id);
  const personal = personalPayments && (fee !== null || transfers.some(t => isPaymentResource(t.resource)));
  const id = (personal ? PERSONAL_PREFIX : "") + (fee ? `${fee.policy}:` : "") + ids.join("~");
  return { id, orders: ids, transfers, from, until, ...(fee ? { fee } : {}), ...(personal ? {checkout: PERSONAL_CHECKOUT} : {}) };
}
export function findFits(
  orders: Order[],
  options: { room?: string; anchor?: string; budget?: number; now?: string; personalPayments?: boolean } = {},
) {
  const now = options.now ?? new Date().toISOString(),
    budget = options.budget ?? 12000;
  const active = orders
    .filter((o) => !o.until || o.until > now)
    .sort((a, b) => a.id.localeCompare(b.id));
  const providers = new Map<string, Order[]>();
  for (const o of active)
    for (const { resource } of o.give) {
      const pool = providers.get(resource) ?? [];
      pool.push(o);
      providers.set(resource, pool);
    }
  const seen = new Set<string>(),
    fits: Fit[] = [];
  let budgetReached = false,
    partyLimitReached = false;
  function visit(group: Order[]) {
    const key = group
      .map((o) => o.id)
      .sort()
      .join("~");
    if (seen.has(key)) return;
    if (seen.size >= budget) {
      budgetReached = true;
      return;
    }
    seen.add(key);
    const needed = deficit(group);
    if (!needed) {
      const fit = verifyFit(group, now, options.personalPayments);
      if (fit) fits.push(fit);
      return;
    }
    if (group.length >= 24) {
      partyLimitReached = true;
      return;
    }
    const actors = new Set(group.map((o) => o.actor));
    for (const next of providers.get(needed) ?? []) {
      if (budgetReached) return;
      if (actors.has(next.actor)) continue;
      const expanded = [...group, next],
        w = windowFor(expanded);
      if (!w.from || !w.until || w.from < w.until) visit(expanded);
    }
  }
  for (const o of active)
    if (!budgetReached && (!options.anchor || o.id === options.anchor) && (!options.room || o.room === options.room))
      visit([o]);
  fits.sort(
    (a, b) => a.orders.length - b.orders.length || a.id.localeCompare(b.id),
  );
  return { fits, truncated: budgetReached || partyLimitReached };
}
