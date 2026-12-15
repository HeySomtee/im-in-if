import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve as filePath } from "node:path";
import { CapacityRequests, type ResolveCapacity } from "./capacity-requests.ts";
import { Conflict, type Store } from "./store.ts";
import type { FiberService } from "../payments/service.ts";
import { liveFiber, rpc, type Wallet } from "../payments/rpc.ts";
import type { Pending } from "./capacity-operator.ts";
import type { CapacityNeed, CapacityTerms } from "../payments/capacity-plan.ts";

export function makeCapacityService(
  store: Store,
  fiber: FiberService,
  peer: Wallet | undefined,
  order: (actor: string, id: string) => CapacityTerms | Promise<CapacityTerms>,
) {
  const resolve: ResolveCapacity = async (actor, scope) => {
    if (scope.kind === "order") return order(actor, scope.id);
    const view = await fiber.personal.snapshot(actor, scope.id);
    if (!view.current || view.state !== "active")
      throw new Conflict("This payment is no longer awaiting capacity.");
    const legs = view.legs.filter(
      (l) =>
        (!scope.leg || scope.leg === l.key) &&
        (l.payer || l.recipient) &&
        !["held", "paid", "proven", "cancelled"].includes(l.state),
    );
    if (!legs.length) throw new Conflict("This transfer no longer needs a channel.");
    const requirements: CapacityNeed[] = legs.map((l) => ({
      resource: l.asset.resource,
      direction: l.payer ? "send" : "receive",
      amount: String(l.amount),
    }));
    return {
      id: scope.id,
      version: createHash("sha256")
        .update(JSON.stringify([scope.id, legs.map((l) => l.key), requirements]))
        .digest("hex"),
      requirements,
    };
  };
  return new CapacityRequests(
    store,
    fiber.assets,
    peer
      ? {
          pubkey: peer.pubkey,
          async manualAcceptance(row) {
            if (!process.env.IF_DATA_DIR || !/^0x[a-f0-9]{64}$/.test(row.reference)) return null;
            const base = filePath(process.env.IF_DATA_DIR, "peer-liquidity", row.reference);
            let intent;
            try {
              intent = JSON.parse(await readFile(base + ".intent.json", "utf8"));
            } catch (error) {
              return (error as NodeJS.ErrnoException).code === "ENOENT" ? null : "unconfirmed";
            }
            try {
              const receipt = JSON.parse(await readFile(base + ".accepted.json", "utf8"));
              const plan = intent.plan;
              const asset = fiber.assets.find((a) => a.resource === row.resource);
              if (
                !asset ||
                receipt.digest !== intent.digest ||
                createHash("sha256").update(JSON.stringify(plan)).digest("hex") !== receipt.digest ||
                plan.network !== "CKB testnet" ||
                plan.treasury !== peer.pubkey.toLowerCase().replace(/^0x/, "") ||
                plan.channel !== row.reference ||
                plan.customerNode !== row.node ||
                plan.asset !== asset.symbol ||
                JSON.stringify(plan.typeScript) !== JSON.stringify(asset.typeScript)
              )
                return "unconfirmed";
              return receipt.channel;
            } catch {
              return "unconfirmed";
            }
          },
          async read(node) {
            await liveFiber.check(peer);
            const [all, pending, connected] = await Promise.all([
              rpc<{ channels: Pending[] }>(peer, "list_channels", [
                { pubkey: node, include_closed: true },
              ]),
              rpc<{ channels: Pending[] }>(peer, "list_channels", [
                { pubkey: node, only_pending: true },
              ]),
              liveFiber.isPeerConnected!(peer, node),
            ]);
            return {
              channels: [
                ...new Map(
                  [...all.channels, ...pending.channels].map((c) => [c.channel_id, c]),
                ).values(),
              ],
              connected,
            };
          },
        }
      : null,
    resolve,
    process.env.IF_CAPACITY_MAX_FUNDING_FEE ?? "100000000",
  );
}
