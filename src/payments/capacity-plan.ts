/** Exact units, one resource per Fiber channel. A pending channel contributes zero usable balance. */
export type CapacityNeed = { resource: string; direction: "send" | "receive"; amount: string };
export type CapacityTerms = {
  id: string;
  version: string;
  walletNode?: string | null;
  requirements: CapacityNeed[];
};
export type CapacityLine = CapacityNeed & {
  available: string;
  largest: string;
  shortfall: string;
  newChannel: string;
  payments: string[];
  split: boolean;
};
export type CapacityLimit = {
  resource: string;
  send: string;
  receive: string;
  reserve: string;
  networkFee: string;
};
export type CapacityScope = { kind: "order" | "fit" | "wallet"; id: string; leg?: string };
const ascending = (a: bigint, b: bigint) => a < b ? -1 : a > b ? 1 : 0;
/** Assign complete payments to existing channels. The new channel covers every unassigned payment. */
function uncoveredAmount(payments: bigint[], balances: bigint[], lowerBound: bigint) {
  function greedy(legs: bigint[]) {
    const free = [...balances];
    let uncovered = 0n;
    for (const leg of legs) {
      let best = -1;
      for (let i = 0; i < free.length; i++)
        if (free[i] >= leg && (best < 0 || free[i] < free[best])) best = i;
      if (best < 0) uncovered += leg;
      else free[best] -= leg;
    }
    return uncovered;
  }
  let best = greedy(payments);
  if (best === lowerBound || payments.length < 2) return best;
  const smallestFirst = greedy([...payments].reverse());
  if (smallestFirst < best) best = smallestFirst;
  if (best === lowerBound || payments.length > 64 || balances.length > 64) return best;

  // Improve the feasible plan when greedy placement fragments a channel. Keep work bounded for large Fits.
  const seen = new Set<string>();
  let remaining = 4096;
  function search(i: number, free: bigint[], uncovered: bigint) {
    if (best === lowerBound || uncovered >= best || remaining-- <= 0) return;
    if (i === payments.length) { best = uncovered; return; }
    const key = [i, uncovered, ...free].join("/");
    if (seen.has(key)) return;
    seen.add(key);
    const leg = payments[i];
    for (let j = 0; j < free.length && remaining > 0; j++) {
      if (free[j] < leg || (j > 0 && free[j] === free[j - 1])) continue;
      const next = [...free];
      next[j] -= leg;
      search(i + 1, next.sort(ascending), uncovered);
      if (best === lowerBound) return;
    }
    search(i + 1, free, uncovered + leg);
  }
  search(0, [...balances].sort(ascending), 0n);
  return best;
}
/** Group obligations payable at the same time. Each signed payment needs one usable route. */
export function groupedCapacity(
  requirements: CapacityNeed[],
  balances: (n: CapacityNeed) => bigint[],
  aggregateTarget = false,
) {
  const groups = new Map<string, CapacityNeed[]>();
  for (const need of requirements) {
    const key = need.resource + "/" + need.direction;
    const group = groups.get(key) ?? [];
    group.push(need);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => {
    const amounts = group.map((n) => BigInt(n.amount)).sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
    const wanted = amounts.reduce((a, b) => a + b, 0n);
    const routes = balances(group[0]).filter((n) => n > 0n);
    const total = routes.reduce((a, b) => a + b, 0n);
    const largest = routes.reduce((a, b) => (a > b ? a : b), 0n);
    const shortfall = wanted > total ? wanted - total : 0n;
    const newChannel = aggregateTarget ? shortfall : uncoveredAmount(amounts, routes, shortfall);
    return { ...group[0], amount: String(wanted), payments: amounts.map(String),
      available: String(total), largest: String(largest), shortfall: String(shortfall),
      newChannel: String(newChannel), split: newChannel > shortfall } satisfies CapacityLine;
  });
}
export function capacityClaim(
  actor: string,
  node: string,
  scope: CapacityScope,
  version: string,
  limits: CapacityLimit[],
  approvalId: string,
) {
  return JSON.stringify([
    "I'm In If · CKB testnet channel capacity v1",
    actor,
    node,
    scope.kind,
    scope.id,
    scope.leg ?? "",
    version,
    approvalId,
    limits.map((l) => [l.resource, l.send, l.receive, l.reserve, l.networkFee]),
  ]);
}
