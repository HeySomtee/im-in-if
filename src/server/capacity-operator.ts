import type { CapacityRequests, CapacityRequest } from "./capacity-requests.ts";
import type { FiberAsset } from "../payments/assets.ts";
import { matchesAssetScript } from "../payments/channel-state.ts";
import { normalizePubkey, type Channel } from "../payments/rpc.ts";
import { groupedCapacity } from "../payments/capacity-plan.ts";

/** Quantities are base units. Token budgets are keyed by exact configured resource, never a ticker. */
export type CapacityPolicy = {
  network: "CKB testnet";
  id: string;
  operatorNode: string;
  participants: "all-admitted" | { nodes: string[] };
  expiresAt: string;
  maxChannels: number;
  maxPerParticipant: number;
  maxHotWalletCkb: string;
  totalCkbExposure: string;
  totalPeerUnits: Record<string, string>;
};
export type Pending = Channel & {
  is_acceptor?: boolean;
  state: { state_name: string; state_flags?: string };
  received_tlc_balance?: string;
};
export interface OperatorPort {
  inspect(
    node: string,
    asset: FiberAsset,
  ): Promise<{
    connected: boolean;
    channels: Pending[];
    hotWalletCkb: bigint;
    hotWalletToken?: bigint;
    reserve: bigint;
  }>;
  accept(reference: string, contribution: bigint): Promise<string>;
}
export function parseCapacityPolicy(
  raw: unknown,
  assets: FiberAsset[],
  now = Date.now(),
): CapacityPolicy {
  const p = raw as CapacityPolicy;
  const amount = (n: unknown) => typeof n === "string" && /^(0|[1-9][0-9]{0,20})$/.test(n);
  if (
    !p ||
    p.network !== "CKB testnet" ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(p.id) ||
    !/^(02|03)[a-f0-9]{64}$/.test(p.operatorNode) ||
    !(
      p.participants === "all-admitted" ||
      (Array.isArray(p.participants?.nodes) &&
        p.participants.nodes.length > 0 &&
        p.participants.nodes.length <= 256 &&
        p.participants.nodes.every((n) => typeof n === "string" && /^(02|03)[a-f0-9]{64}$/.test(n)))
    ) ||
    !(Date.parse(p.expiresAt) > now) ||
    !Number.isSafeInteger(p.maxChannels) ||
    p.maxChannels < 1 ||
    !Number.isSafeInteger(p.maxPerParticipant) ||
    p.maxPerParticipant < 1 ||
    p.maxPerParticipant > p.maxChannels ||
    !amount(p.maxHotWalletCkb) ||
    !amount(p.totalCkbExposure) ||
    !p.totalPeerUnits ||
    typeof p.totalPeerUnits !== "object" ||
    !Object.keys(p.totalPeerUnits).length ||
    !Object.entries(p.totalPeerUnits).every(
      ([k, v]) => amount(v) && assets.some((a) => a.resource === k),
    )
  )
    throw Error("Invalid or expired testnet capacity budget.");
  return p;
}
/** The entire balance of the dedicated hot wallet is charged to the risk budget before each RPC.
 * Fiber's native accept RPC has no absolute network fee argument. Refuse larger shared treasuries. */
export class CapacityOperator {
  service: CapacityRequests;
  port: OperatorPort;
  constructor(service: CapacityRequests, port: OperatorPort) {
    this.service = service;
    this.port = port;
    service.store.db.exec(`CREATE TABLE IF NOT EXISTS capacity_acceptance(
      request TEXT PRIMARY KEY,policy TEXT NOT NULL,actor TEXT NOT NULL,resource TEXT NOT NULL,contribution TEXT NOT NULL,
      ckbExposure TEXT NOT NULL,created INTEGER NOT NULL);`);
  }
  pending() {
    return this.service.store.db
      .prepare("SELECT id FROM capacity_requests WHERE state='peer-review' ORDER BY created LIMIT 100")
      .all()
      .map((r) => this.service.get(String(r.id)));
  }
  async apply(row: CapacityRequest, policy: CapacityPolicy, now = Date.now()) {
    parseCapacityPolicy(policy, this.service.assets, now);
    if (row.state !== "peer-review" || !Object.hasOwn(policy.totalPeerUnits, row.resource))
      return "waiting";
    if (policy.participants !== "all-admitted" && !policy.participants.nodes.includes(row.node))
      return "operator-review";
    const terms = await this.service.terms(row.actor, row.scope);
    if (
      terms.version !== row.version ||
      (terms.walletNode && normalizePubkey(terms.walletNode) !== row.node)
    )
      return "terms-changed";
    const asset = this.service.assets.find((a) => a.resource === row.resource)!;
    const evidence = await this.port.inspect(row.node, asset);
    if (
      !evidence.connected ||
      evidence.hotWalletCkb > BigInt(policy.maxHotWalletCkb) ||
      evidence.hotWalletCkb <= 0n
    )
      return "operator-review";
    const own = evidence.channels.filter(
      (c) =>
        normalizePubkey(c.pubkey) === row.node &&
        matchesAssetScript(c.funding_udt_type_script, asset.typeScript),
    );
    const pending = own.find(
      (c) =>
        c.channel_id === row.reference &&
        c.is_acceptor === true &&
        c.state.state_name === "NegotiatingFunding" &&
        !c.enabled &&
        c.channel_outpoint == null &&
        !c.state.state_flags &&
        BigInt(c.local_balance) === 0n,
    );
    if (!pending) return "waiting";
    const send = BigInt(row.limit.send),
      remote = BigInt(pending.remote_balance),
      ownReserve = BigInt(row.limit.reserve);
    if (remote !== send && (!asset.typeScript ? remote !== send + ownReserve : true))
      return "operator-review";
    const active = own.filter((c) => c.enabled && c.state.state_name === "ChannelReady");
    const needs = groupedCapacity(
      terms.requirements.filter((r) => r.resource === row.resource),
      (r) =>
        active.map((c) =>
          r.direction === "receive"
            ? BigInt(c.local_balance) - BigInt(c.offered_tlc_balance || "0")
            : BigInt(c.remote_balance) - BigInt(c.received_tlc_balance || "0"),
        ),
      row.scope.kind === "wallet",
    );
    if (needs.some((r) => r.split)) return "operator-review";
    const needed = BigInt(needs.find((r) => r.direction === "receive")?.shortfall ?? "0");
    const allowance = BigInt(row.limit.receive);
    const outgoing = BigInt(needs.find((r) => r.direction === "send")?.shortfall ?? "0");
    if (needed !== allowance || outgoing !== send || (!needed && !outgoing)) return "terms-changed";
    const contribution = needed + (asset.typeScript ? 0n : evidence.reserve);
    if (
      asset.typeScript &&
      (evidence.hotWalletToken === undefined || evidence.hotWalletToken < contribution)
    )
      return "operator-review";
    if (evidence.hotWalletCkb < evidence.reserve + (asset.typeScript ? 0n : needed))
      return "operator-review";
    const latest = await this.service.terms(row.actor, row.scope);
    if (
      latest.version !== row.version ||
      JSON.stringify(latest.requirements.filter((r) => r.resource === row.resource)) !==
        JSON.stringify(terms.requirements.filter((r) => r.resource === row.resource)) ||
      (latest.walletNode && normalizePubkey(latest.walletNode) !== row.node)
    )
      return "terms-changed";
    const took = this.service.store.transaction(() => {
      if (this.service.get(row.id).state !== "peer-review" || Date.parse(policy.expiresAt) <= Date.now())
        return false;
      const ledger = this.service.store.db
        .prepare(
          "SELECT actor,resource,contribution,ckbExposure FROM capacity_acceptance WHERE policy=?",
        )
        .all(policy.id);
      if (
        ledger.length >= policy.maxChannels ||
        ledger.filter((r) => r.actor === row.actor).length >= policy.maxPerParticipant
      )
        return false;
      const exposure =
        ledger.reduce((sum, r) => sum + BigInt(String(r.ckbExposure)), 0n) + evidence.hotWalletCkb;
      const total =
        ledger
          .filter((r) => r.resource === row.resource)
          .reduce((sum, r) => sum + BigInt(String(r.contribution)), 0n) + contribution;
      if (
        exposure > BigInt(policy.totalCkbExposure) ||
        total > BigInt(policy.totalPeerUnits[row.resource])
      )
        return false;
      this.service.store.db
        .prepare("INSERT INTO capacity_acceptance VALUES(?,?,?,?,?,?,?)")
        .run(
          row.id,
          policy.id,
          row.actor,
          row.resource,
          String(contribution),
          String(evidence.hotWalletCkb),
          Date.now(),
        );
      this.service.store.db
        .prepare("UPDATE capacity_requests SET state='accepting' WHERE id=?")
        .run(row.id);
      return true;
    });
    if (!took) return "operator-review";
    // An ambiguous reply is a durable debit. Never resend an acceptance automatically.
    const finalId = await this.port.accept(row.reference, contribution);
    if (!/^0x[a-f0-9]{64}$/i.test(finalId)) throw Error("Check the original peer acceptance.");
    this.service.store.db
      .prepare("UPDATE capacity_requests SET state='opening',finalId=? WHERE id=? AND state='accepting'")
      .run(finalId, row.id);
    return "opening";
  }
}
