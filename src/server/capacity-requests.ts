import { createHash, randomUUID } from "node:crypto";
import { ccc } from "@ckb-ccc/ccc";
import type { FiberAsset } from "../payments/assets.ts";
import { matchesAssetScript } from "../payments/channel-state.ts";
import {
  capacityClaim,
  groupedCapacity,
  type CapacityLimit,
  type CapacityNeed,
  type CapacityScope,
  type CapacityTerms,
} from "../payments/capacity-plan.ts";
import { InputError } from "../matching/model.ts";
import { Conflict, Denied, NotFound, type Store } from "./store.ts";
import { normalizePubkey, type Channel } from "../payments/rpc.ts";

type ChannelRow = Channel & { received_tlc_balance?: string; is_acceptor?: boolean };
export interface CapacityPeer {
  pubkey: string;
  manualAcceptance?(row: CapacityRequest): Promise<string | null>;
  read(node: string): Promise<{ connected: boolean; channels: ChannelRow[] }>;
}
export type ResolveCapacity = (
  actor: string,
  scope: CapacityScope,
) => Promise<CapacityTerms> | CapacityTerms;
type State = "approved" | "starting" | "peer-review" | "accepting" | "opening" | "ready" | "cancelled";
export type CapacityRequest = {
  id: string;
  actor: string;
  node: string;
  resource: string;
  scope: CapacityScope;
  version: string;
  limit: CapacityLimit;
  state: State;
  reference: string;
  finalId: string;
  created: number;
};
type Input = Record<string, unknown>;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
function units(value: unknown, positive = false) {
  if (
    typeof value !== "string" ||
    !/^(0|[1-9][0-9]{0,15})$/.test(value) ||
    BigInt(value) > BigInt(Number.MAX_SAFE_INTEGER) ||
    (positive && value === "0")
  )
    throw new InputError("Enter a valid amount in the selected currency.");
  return value;
}
export const readClaim = (actor: string, node: string) =>
  "I'm In If · CKB testnet capacity access\n" + actor + "\n" + node;
function authenticate(node: string, signature: unknown, message: string) {
  if (
    !/^(02|03)[a-f0-9]{64}$/.test(node) ||
    typeof signature !== "string" ||
    !/^0x[a-f0-9]{130}$/i.test(signature)
  )
    throw new Denied("Unlock your own Fiber wallet before requesting channel capacity.");
  try {
    if (ccc.verifyMessageCkbSecp256k1(message, signature, "0x" + node)) return;
  } catch {
    /* invalid proof */
  }
  throw new Denied("This request belongs to a different wallet.");
}
function scopeOf(raw: unknown): CapacityScope {
  const s = raw as Partial<CapacityScope> | null;
  if (
    !s ||
    !["order", "fit", "wallet"].includes(String(s.kind)) ||
    typeof s.id !== "string" ||
    !s.id ||
    s.id.length > 2048 ||
    (s.leg !== undefined && (typeof s.leg !== "string" || s.leg.length > 200))
  )
    throw new InputError("Open the original order or select a wallet target.");
  return { kind: s.kind!, id: s.id, ...(s.leg ? { leg: s.leg } : {}) };
}
function decode(row: Record<string, unknown>): CapacityRequest {
  return {
    ...row,
    scope: JSON.parse(String(row.scope)),
    limit: JSON.parse(String(row.limits)),
  } as unknown as CapacityRequest;
}
export class CapacityRequests {
  readonly store: Store;
  readonly assets: FiberAsset[];
  readonly peer: CapacityPeer | null;
  readonly resolve: ResolveCapacity;
  readonly networkFeeCap: string;
  constructor(
    store: Store,
    assets: FiberAsset[],
    peer: CapacityPeer | null,
    resolve: ResolveCapacity,
    networkFeeCap = "100000000",
  ) {
    this.store = store;
    this.assets = assets;
    this.peer = peer;
    this.resolve = resolve;
    this.networkFeeCap = networkFeeCap;
    units(networkFeeCap, true);
    store.db.exec(`CREATE TABLE IF NOT EXISTS capacity_requests(
      id TEXT PRIMARY KEY,actor TEXT NOT NULL,node TEXT NOT NULL,resource TEXT NOT NULL,scope TEXT NOT NULL,
      version TEXT NOT NULL,limits TEXT NOT NULL,state TEXT NOT NULL,reference TEXT NOT NULL DEFAULT '',finalId TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,
      approval TEXT NOT NULL, UNIQUE(actor,approval,resource));
      CREATE UNIQUE INDEX IF NOT EXISTS capacity_open_asset ON capacity_requests(node,resource)
        WHERE state NOT IN ('ready','cancelled');
      CREATE UNIQUE INDEX IF NOT EXISTS capacity_reference ON capacity_requests(reference) WHERE reference!='';
      CREATE TABLE IF NOT EXISTS capacity_start_snapshot(request TEXT PRIMARY KEY,known TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS capacity_funding_hints(request TEXT PRIMARY KEY,channel TEXT NOT NULL);`);
  }
  get(id: string) {
    const row = this.store.db.prepare("SELECT * FROM capacity_requests WHERE id=?").get(id);
    if (!row) throw new NotFound("Channel request unavailable.");
    return decode(row);
  }
  active(node: string, resource: string) {
    const row = this.store.db
      .prepare(
        "SELECT * FROM capacity_requests WHERE node=? AND resource=? AND state NOT IN ('ready','cancelled')",
      )
      .get(node, resource);
    return row ? decode(row) : null;
  }
  async terms(actor: string, scope: CapacityScope, wanted?: unknown): Promise<CapacityTerms> {
    if (scope.kind !== "wallet") {
      const terms = await this.resolve(actor, scope);
      if (scope.kind !== "order" || !scope.leg) return terms;
      if (scope.leg !== "send" && scope.leg !== "receive") throw new InputError("Select an order payment direction.");
      return { ...terms, requirements: terms.requirements.filter(n => n.direction === scope.leg) };
    }
    const [resource, direction, quantity] = scope.id.split("/");
    const need = (wanted ?? { resource, direction, amount: quantity }) as CapacityNeed;
    if (
      !need ||
      !this.assets.some((a) => a.resource === need.resource) ||
      !["send", "receive"].includes(need.direction)
    )
      throw new InputError("Select the currency and direction.");
    const amount = units(need.amount, true);
    const id = [need.resource, need.direction, amount].join("/");
    if (scope.id !== id) throw new Conflict("The desired amount changed. Review the new amount.");
    return {
      id,
      version: digest(id),
      requirements: [{ resource: need.resource, direction: need.direction, amount }],
    };
  }
  async inspect(actor: string, input: Input) {
    const node = normalizePubkey(String(input.node));
    authenticate(node, input.proof, readClaim(actor, node));
    if (!this.peer) throw new Conflict("The pilot peer is unavailable.");
    const scope = scopeOf(input.scope);
    const terms = await this.terms(actor, scope, input.wanted);
    if (terms.walletNode && normalizePubkey(terms.walletNode) !== node)
      throw new Denied("Open the wallet that approved this order.");
    const remote = terms.requirements.length
      ? await this.peer.read(node)
      : { connected: false, channels: [] };
    for (const need of terms.requirements) units(need.amount, true);
    const lines = groupedCapacity(
      terms.requirements,
      (need) => {
        const asset = this.assets.find((a) => a.resource === need.resource);
        if (!asset) throw new Conflict("This order uses an unavailable channel currency.");
        const rows = remote.channels.filter(
          (c) =>
            normalizePubkey(c.pubkey) === node &&
            c.enabled &&
            c.state.state_name === "ChannelReady" &&
            matchesAssetScript(c.funding_udt_type_script, asset.typeScript),
        );
        return rows.map((c) => {
          const value =
            need.direction === "receive"
              ? BigInt(c.local_balance) - BigInt(c.offered_tlc_balance || "0")
              : BigInt(c.remote_balance) - BigInt(c.received_tlc_balance || "0");
          return value > 0n ? value : 0n;
        });
      },
      scope.kind === "wallet",
    );
    const requests: CapacityRequest[] = [];
    for (const resource of new Set(lines.map((l) => l.resource))) {
      const row = this.active(node, resource);
      if (!row || row.actor !== actor) continue;
      const observed = await this.reconcileEvidence(row, remote);
      if (["ready", "cancelled"].includes(observed.state)) continue;
      if (
        row.state === "approved" &&
        row.scope.kind === scope.kind &&
        row.scope.id === scope.id &&
        row.scope.leg === scope.leg &&
        (row.version !== terms.version || (remote.connected && !this.limitStillNeeded(lines, row.limit)))
      ) {
        this.store.db
          .prepare("UPDATE capacity_requests SET state='cancelled' WHERE id=? AND state='approved'")
          .run(row.id);
      } else requests.push(observed);
    }
    const inFlight = this.assets
      .filter((asset) =>
        remote.channels.some(
          (c) =>
            normalizePubkey(c.pubkey) === node &&
            matchesAssetScript(c.funding_udt_type_script, asset.typeScript) &&
            !["Closed", "ChannelReady"].includes(c.state.state_name),
        ),
      )
      .map((a) => a.resource);
    return {
      node,
      peer: this.peer.pubkey,
      scope,
      version: terms.version,
      lines,
      requests,
      inFlight,
      networkFeeCap: this.networkFeeCap,
      connected: remote.connected,
      ready: !lines.length || (remote.connected && lines.every((l) => l.newChannel === "0")),
    };
  }
  /** A completed/cancelled order can still have a real channel. Preserve it and reconcile its own evidence. */
  async reconcileEvidence(row: CapacityRequest, read?: Awaited<ReturnType<CapacityPeer["read"]>>) {
    if (!this.peer || !row.reference || ["approved", "ready", "cancelled"].includes(row.state))
      return row;
    let current = row;
    if (!row.finalId && ["peer-review", "accepting"].includes(row.state) && this.peer.manualAcceptance) {
      const final = await this.peer.manualAcceptance(row);
      if (final === "unconfirmed") {
        this.store.db
          .prepare("UPDATE capacity_requests SET state='accepting' WHERE id=? AND state='peer-review'")
          .run(row.id);
        return this.get(row.id);
      }
      if (final && /^0x[a-f0-9]{64}$/.test(final)) {
        this.store.db
          .prepare(
            "UPDATE capacity_requests SET state='opening',finalId=? WHERE id=? AND state IN ('peer-review','accepting')",
          )
          .run(final, row.id);
        current = this.get(row.id);
      }
    }
    if (!current.finalId && current.state === "accepting") return current;
    const evidence = read ?? (await this.peer.read(row.node));
    const asset = this.assets.find((a) => a.resource === current.resource);
    if (!asset) return current;
    const exact = evidence.channels.find(
      (c) =>
        c.channel_id === (current.finalId || current.reference) &&
        normalizePubkey(c.pubkey) === current.node,
    );
    if (!exact) return current;
    // FNN 0.11.0-rc1 can drop a token's script when funding aborts before an
    // outpoint exists. The authenticated operator still retains its final ID.
    const fundingAborted =
      current.state === "opening" && !!current.finalId &&
      exact.is_acceptor === true && exact.enabled === false &&
      exact.state.state_name === "Closed" && exact.state.state_flags === "FUNDING_ABORTED" &&
      exact.channel_outpoint === null && exact.funding_udt_type_script === null;
    if (!fundingAborted &&
        (!evidence.connected || !matchesAssetScript(exact.funding_udt_type_script, asset.typeScript)))
      return current;
    const terminal =
      exact.state.state_name === "Closed"
        ? "cancelled"
        : exact.enabled && exact.state.state_name === "ChannelReady"
          ? "ready"
          : null;
    if (!terminal) return current;
    this.store.db
      .prepare("UPDATE capacity_requests SET state=? WHERE id=? AND state=? AND finalId=?")
      .run(terminal, current.id, current.state, current.finalId);
    return this.get(current.id);
  }
  private limitStillNeeded(
    lines: { resource: string; direction: "send" | "receive"; newChannel: string }[],
    limit: CapacityLimit,
  ) {
    return (
      (["send", "receive"] as const).every(
        (direction) =>
          (lines.find((line) => line.resource === limit.resource && line.direction === direction)
            ?.newChannel ?? "0") === limit[direction],
      )
    );
  }
  async authorize(actor: string, input: Input) {
    const view = await this.inspect(actor, input);
    if (
      input.confirm !== true ||
      !view.connected ||
      input.version !== view.version ||
      !Array.isArray(input.limits)
    )
      throw new Conflict("Review the current channel amounts with your wallet connected.");
    const required = new Map<string, { send: bigint; receive: bigint }>();
    for (const line of view.lines) {
      if (line.newChannel === "0") continue;
      const pair = required.get(line.resource) ?? { send: 0n, receive: 0n };
      pair[line.direction] += BigInt(line.newChannel);
      required.set(line.resource, pair);
    }
    if (
      input.limits.length > this.assets.length ||
      input.limits.some((l) => !l || typeof l !== "object")
    )
      throw new InputError("Review a limit for each required currency.");
    const limits: CapacityLimit[] = input.limits.map((l) => ({
      resource: String(l.resource),
      send: units(l.send),
      receive: units(l.receive),
      reserve: units(l.reserve, true),
      networkFee: units(l.networkFee, true),
    }));
    if (typeof input.approvalId !== "string" || !/^[a-f0-9-]{36}$/.test(input.approvalId))
      throw new InputError("Approve the current capacity plan.");
    const claim = capacityClaim(actor, view.node, view.scope, view.version, limits, input.approvalId);
    authenticate(view.node, input.signature, claim);
    if (new Set(limits.map((l) => l.resource)).size !== limits.length || limits.length !== required.size)
      throw new Conflict("Channel availability changed. Review the revised amounts.");
    for (const l of limits) {
      const pair = required.get(l.resource);
      if (
        !pair ||
        pair.send !== BigInt(l.send) ||
        pair.receive !== BigInt(l.receive) ||
        BigInt(l.networkFee) > BigInt(this.networkFeeCap)
      )
        throw new Conflict("The channel shortfall or spending limit changed.");
      if (view.inFlight.includes(l.resource) && !this.active(view.node, l.resource))
        throw new Conflict(
          "An existing channel for this currency is changing. Check that request first.",
        );
    }
    return this.store.transaction(() =>
      limits.map((l) => {
        const duplicate = this.store.db
          .prepare("SELECT * FROM capacity_requests WHERE actor=? AND approval=? AND resource=?")
          .get(actor, digest(claim), l.resource);
        if (duplicate) return decode(duplicate);
        const prior = this.active(view.node, l.resource);
        if (prior) {
          if (
            prior.actor !== actor ||
            prior.version !== view.version ||
            JSON.stringify(prior.scope) !== JSON.stringify(view.scope) ||
            JSON.stringify(prior.limit) !== JSON.stringify(l)
          )
            throw new Conflict("Another request for this currency is already in progress.");
          return prior;
        }
        const id = randomUUID();
        this.store.db
          .prepare(
            "INSERT INTO capacity_requests(id,actor,node,resource,scope,version,limits,state,created,approval) VALUES(?,?,?,?,?,?,?,'approved',?,?)",
          )
          .run(
            id,
            actor,
            view.node,
            l.resource,
            JSON.stringify(view.scope),
            view.version,
            JSON.stringify(l),
            Date.now(),
            digest(claim),
          );
        return this.get(id);
      }),
    );
  }
  /** The browser SDK serializes RPCs while opening. Observe the new temporary ID on the peer. */
  async discover(row: CapacityRequest, expected?: string) {
    if (!this.peer || row.state !== "starting") return this.get(row.id);
    const baseline = this.store.db
      .prepare("SELECT known FROM capacity_start_snapshot WHERE request=?")
      .get(row.id);
    if (!baseline) return row;
    const known: string[] = JSON.parse(String(baseline.known));
    const evidence = await this.peer.read(row.node);
    if (!evidence.connected) return row;
    const asset = this.assets.find((a) => a.resource === row.resource)!;
    const send = BigInt(row.limit.send);
    const possible = evidence.channels.filter(
      (c) =>
        !known.includes(c.channel_id) &&
        normalizePubkey(c.pubkey) === row.node &&
        matchesAssetScript(c.funding_udt_type_script, asset.typeScript) &&
        c.state.state_name === "NegotiatingFunding" &&
        c.is_acceptor === true &&
        c.channel_outpoint == null &&
        !c.enabled &&
        (BigInt(c.remote_balance) === send ||
          (!asset.typeScript && BigInt(c.remote_balance) === send + BigInt(row.limit.reserve))),
    );
    if (possible.length !== 1 || (expected && possible[0].channel_id !== expected)) return row;
    this.store.db
      .prepare(
        "UPDATE capacity_requests SET reference=?,state='peer-review' WHERE id=? AND state='starting'",
      )
      .run(possible[0].channel_id, row.id);
    return this.get(row.id);
  }
  async act(actor: string, action: string, input: Input) {
    if (action === "preview") return this.inspect(actor, input);
    if (action === "authorize") return this.authorize(actor, input);
    const row = this.get(String(input.id));
    if (row.actor !== actor) throw new NotFound("Channel request unavailable.");
    authenticate(row.node, input.proof, readClaim(actor, row.node));
    if (action === "withdraw") {
      const result = this.store.db
        .prepare("UPDATE capacity_requests SET state='cancelled' WHERE id=? AND state='approved'")
        .run(row.id);
      if (!result.changes && row.state !== "cancelled")
        throw new Conflict(
          "Funding has already started. Check the existing channel before taking action.",
        );
      return this.get(row.id);
    }
    if (action === "start") {
      if (row.state !== "approved") return { started: false, request: row };
      const view = await this.inspect(actor, { ...input, node: row.node, scope: row.scope });
      if (
        !view.connected ||
        view.version !== row.version ||
        !this.limitStillNeeded(view.lines, row.limit)
      )
        throw new Conflict("Channel availability or order terms changed. Review the updated amounts.");
      const evidence = await this.peer!.read(row.node);
      const asset = this.assets.find((a) => a.resource === row.resource)!;
      const rows = evidence.channels.filter(
        (c) =>
          normalizePubkey(c.pubkey) === row.node &&
          matchesAssetScript(c.funding_udt_type_script, asset.typeScript),
      );
      if (
        !evidence.connected ||
        rows.some((c) => !["Closed", "ChannelReady"].includes(c.state.state_name))
      )
        throw new Conflict(
          "An existing channel for this currency is changing. Check that request first.",
        );
      return this.store.transaction(() => {
        const result = this.store.db
          .prepare("UPDATE capacity_requests SET state='starting' WHERE id=? AND state='approved'")
          .run(row.id);
        if (result.changes)
          this.store.db
            .prepare("INSERT INTO capacity_start_snapshot VALUES(?,?)")
            .run(row.id, JSON.stringify(rows.map((c) => c.channel_id)));
        return { started: result.changes === 1, request: this.get(row.id) };
      });
    }
    if (action === "attach") {
      if (typeof input.reference !== "string" || !/^0x[a-f0-9]{64}$/i.test(input.reference))
        throw new InputError("Invalid channel reference.");
      if (row.reference && row.reference !== input.reference)
        throw new Conflict("This request already has a different channel reference.");
      return this.discover(row, input.reference.toLowerCase());
    }
    if (action === "check") {
      const plan = await this.inspect(actor, { ...input, node: row.node, scope: row.scope });
      const current = this.get(row.id);
      if (
        plan.version !== row.version ||
        !plan.connected ||
        !this.limitStillNeeded(plan.lines, row.limit) ||
        !["peer-review", "accepting", "opening"].includes(current.state)
      )
        throw new Conflict("This channel allowance has ended.");
      return current;
    }
    if (action === "funded") {
      const id = String(input.channelId);
      if (!/^0x[a-f0-9]{64}$/.test(id) || (!!row.finalId && row.finalId !== id))
        throw new Conflict("The funded channel differs from the original request.");
      this.store.db
        .prepare("INSERT OR IGNORE INTO capacity_funding_hints(request,channel) VALUES(?,?)")
        .run(row.id, id);
      return this.get(row.id);
    }
    throw new NotFound("Unknown capacity action.");
  }
}
export type CapacityPreview = Awaited<ReturnType<CapacityRequests["inspect"]>>;
