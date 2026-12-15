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
export function capacityLine(need: CapacityNeed, total: bigint, largest: bigint): CapacityLine {
  const wanted = BigInt(need.amount);
  return {
    ...need,
    available: String(total),
    largest: String(largest),
    shortfall: String(wanted > total ? wanted - total : 0n),
    split: total > 0n && largest < wanted && total >= wanted,
  };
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
    const line = capacityLine({ ...group[0], amount: String(wanted) }, total, largest);
    if (aggregateTarget) return { ...line, split: false };
    // Opening only the missing capacity must also produce a route for every individual payment.
    if (total < wanted) routes.push(wanted - total);
    // Assign each leg to the smallest sufficient channel. Never count the same capacity twice.
    line.split = amounts.some((amount) => {
      let index = -1;
      for (let i = 0; i < routes.length; i++)
        if (routes[i] >= amount && (index < 0 || routes[i] < routes[index])) index = i;
      if (index < 0) return true;
      routes[index] -= amount;
      return false;
    });
    return line;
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
