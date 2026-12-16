import { ccc } from "@ckb-ccc/ccc";
import type { Fiber, Script } from "@nervosnetwork/fiber-js";
import type { CapacityNeed, CapacityScope, CapacityLimit } from "../payments/capacity-plan";
import { capacityClaim } from "../payments/capacity-plan";
import type { CapacityPreview, CapacityRequest } from "../server/capacity-requests";
import type { FiberAsset } from "../payments/assets";
import type { Peer } from "./browser-fiber";
import { api } from "./navigation";
import { walletRecord, saveWalletRecord, walletKeys } from "./wallet-vault";
import { channelReserve, checkChannelFunding } from "./wallet-asset-balance";
import { agreesWithChannelPlan, channelUsesAsset } from "./wallet-capacity";
import { signNegotiatedFunding, type NegotiatedFunding } from "./capped-channel-funding";
import { coalesceWalletRequests } from "./wallet-requests";

type Inputs = {
  actor: string;
  node: string;
  fiber: Fiber;
  assets: readonly FiberAsset[];
  client: ccc.Client;
  owner: ccc.Script;
  raw: Script;
  passphrase: string;
  check: () => Promise<void>;
  connect: (peer: Peer) => Promise<void>;
  channels: () => ReturnType<Fiber["listChannels"]>;
};
export function makeBrowserCapacity(ctx: Inputs) {
  const node = ctx.node.toLowerCase().replace(/^0x/, "");
  async function secret<T>(
    part: "node" | "deposit",
    use: (signer: ccc.SignerCkbPrivateKey) => Promise<T>,
  ) {
    await ctx.check();
    const pair = await walletKeys(ctx.actor, ctx.passphrase, false, () => {
      throw Error("Unlock your existing wallet.");
    });
    try {
      const signer = new ccc.SignerCkbPrivateKey(
        ctx.client,
        part === "node" ? pair.subarray(0, 32) : pair.subarray(32),
      );
      if (part === "node" && signer.publicKey.slice(2) !== node)
        throw Error("The capacity proof belongs to another Fiber node.");
      return await use(signer);
    } finally {
      pair.fill(0);
    }
  }
  let proofPromise: Promise<string> | undefined;
  async function credentials() {
    proofPromise ??= secret("node", (s) =>
      s.signMessageRaw("I'm In If · CKB testnet capacity access\n" + ctx.actor + "\n" + node),
    ).catch((e) => {
      proofPromise = undefined;
      throw e;
    });
    return { node, proof: await proofPromise };
  }
  async function post<T>(action: string, input: Record<string, unknown>) {
    return api<T>("capacity/" + action, { ...input, ...(await credentials()) });
  }
  const running = new Map<string, Promise<void>>();
  async function preview(scope: CapacityScope, wanted?: CapacityNeed) {
    const remote = await post<CapacityPreview>("preview", { scope, wanted });
    if (!remote.lines.length)
      return { ...remote, limits: [] as CapacityLimit[], consistent: true, ready: true };
    if (remote.lines.some(l => !Array.isArray(l.payments) || typeof l.newChannel !== "string"))
      throw Error("Reload the payment wallet to get the current channel review.");
    // The pinned worker serializes commands while negotiating. Keep the peer-side status visible.
    const local = running.size ? undefined : await ctx.channels();
    const peer = remote.peer.toLowerCase().replace(/^0x/, "");
    const rows = local?.channels.filter((c) => c.pubkey.toLowerCase().replace(/^0x/, "") === peer) ?? [];
    const limits: CapacityLimit[] = [];
    const consistent = !!local && agreesWithChannelPlan(remote.lines, rows, ctx.assets, scope.kind === "wallet");
    for (const line of remote.lines) {
      const a = ctx.assets.find((a) => a.resource === line.resource);
      if (!a) throw Error("The selected channel asset is unavailable.");
      if (line.newChannel === "0") continue;
      let limit = limits.find((l) => l.resource === line.resource);
      if (!limit) {
        limit = {
          resource: a.resource,
          send: "0",
          receive: "0",
          reserve: String(channelReserve(ctx.owner, a.typeScript)),
          networkFee: remote.networkFeeCap,
        };
        limits.push(limit);
      }
      limit[line.direction] = line.newChannel;
    }
    return {
      ...remote,
      limits,
      consistent,
      ready: !remote.lines.length || (remote.ready && consistent),
    };
  }
  async function authorize(view: Awaited<ReturnType<typeof preview>>, wanted?: CapacityNeed) {
    if (!view.connected || !view.consistent)
      throw Error("Wait for both wallets to agree on current channel balances.");
    const approvalId = crypto.randomUUID();
    const signature = await secret("node", (s) =>
      s.signMessageRaw(
        capacityClaim(ctx.actor, node, view.scope, view.version, view.limits, approvalId),
      ),
    );
    return post<CapacityRequest[]>("authorize", {
      scope: view.scope,
      wanted,
      version: view.version,
      limits: view.limits,
      signature,
      approvalId,
      confirm: true,
    });
  }
  async function attach(row: CapacityRequest, asset: FiberAsset, peer: Peer, known: string[]) {
    const channels = (await ctx.channels()).channels.filter(
      (c) =>
        c.pubkey.toLowerCase().replace(/^0x/, "") === peer.pubkey.toLowerCase().replace(/^0x/, "") &&
        channelUsesAsset(c, asset) &&
        !known.includes(c.channel_id) &&
        c.state.state_name === "NegotiatingFunding" &&
        (!("is_acceptor" in c) || c.is_acceptor === false),
    );
    if (channels.length === 1) await post("attach", { id: row.id, reference: channels[0].channel_id });
  }
  async function provision(row: CapacityRequest, peer: Peer) {
    const asset = ctx.assets.find((a) => a.resource === row.resource);
    if (!asset || row.actor !== ctx.actor || row.node !== node)
      throw Error("Use the wallet that approved this channel.");
    const key = "capacity/" + ctx.actor + "/" + row.id;
    const original = await walletRecord<string[]>(key + "/before");
    if (running.has(row.id)) return;
    if (row.state === "starting" && original) await attach(row, asset, peer, original);
    const sent = await walletRecord<string>(key + "/sent");
    if (sent) {
      if (!row.finalId) await post("funded", { id: row.id, channelId: sent });
      return;
    }
    const saved = await walletRecord<NegotiatedFunding>(key + "/unsigned");
    if (!saved && row.state !== "approved") return;
    if (!saved) {
      const initial = (await ctx.channels()).channels;
      if (
        initial.some(
          (c) =>
            channelUsesAsset(c, asset) &&
            c.pubkey.toLowerCase().replace(/^0x/, "") === peer.pubkey.toLowerCase().replace(/^0x/, "") &&
            !["ChannelReady", "Closed"].includes(c.state.state_name),
        )
      )
        throw Error("A channel for this currency is already opening. Review its status first.");
      await ctx.connect(peer);
      const quantity = BigInt(row.limit.send) + (asset.typeScript ? 0n : BigInt(row.limit.reserve));
      await checkChannelFunding(
        ctx.client,
        ctx.owner,
        ctx.owner,
        asset,
        quantity,
        !!asset.typeScript && !quantity,
      );
      await saveWalletRecord(
        key + "/before",
        initial.map((c) => c.channel_id),
      );
      const start = await post<{ started: boolean }>("start", { id: row.id });
      if (!start.started) return;
    }
    const task = (async () => {
      const quantity = BigInt(row.limit.send) + (asset.typeScript ? 0n : BigInt(row.limit.reserve));
      const result =
        saved ??
        (await ctx.fiber.openChannelWithExternalFunding({
          pubkey: peer.pubkey,
          public: true,
          funding_amount: `0x${quantity.toString(16)}`,
          funding_lock_script: ctx.raw,
          shutdown_script: ctx.raw,
          funding_udt_type_script: (asset.typeScript as Script | undefined) ?? undefined,
          tlc_fee_proportional_millionths: "0x0",
        }));
      if (!saved) await saveWalletRecord(key + "/unsigned", result);
      await post("check", { id: row.id });
      const terms = await post<CapacityPreview>("preview", { scope: row.scope });
      const lines = terms.lines.filter(l => l.resource === asset.resource);
      const rows = (await ctx.channels()).channels.filter(c => c.pubkey.toLowerCase().replace(/^0x/, "") === terms.peer.toLowerCase().replace(/^0x/, ""));
      if (terms.version !== row.version || !agreesWithChannelPlan(lines, rows, [asset], row.scope.kind === "wallet") ||
        (["send", "receive"] as const).some(d => (lines.find(l => l.direction === d)?.newChannel ?? "0") !== row.limit[d]))
        throw Error("Channel balances changed. Check the original request before signing.");
      const signed = await secret("deposit", async (signer) => {
        if (!(await signer.getRecommendedAddressObj()).script.eq(ctx.owner))
          throw Error("The signing wallet changed.");
        return signNegotiatedFunding(result.unsigned_funding_tx, signer, ctx.owner, asset, row.limit);
      });
      await post("check", { id: row.id });
      const response = await ctx.fiber.submitSignedFundingTx({
        channel_id: result.channel_id,
        signed_funding_tx: signed,
      });
      await saveWalletRecord(key + "/sent", response.channel_id);
      await post("funded", { id: row.id, channelId: response.channel_id });
    })();
    running.set(row.id, task);
    try {
      await task;
    } finally {
      running.delete(row.id);
    }
  }
  async function reconcile(row: CapacityRequest, peer: Peer) {
    if (row.state !== "starting" || row.reference || running.has(row.id)) return;
    const known = await walletRecord<string[]>("capacity/" + ctx.actor + "/" + row.id + "/before");
    const asset = ctx.assets.find((a) => a.resource === row.resource);
    if (known && asset) await attach(row, asset, peer, known);
  }
  const withdraw = (id: string) => post<CapacityRequest>("withdraw", { id });
  return {
    preview,
    authorize,
    withdraw,
    provision: coalesceWalletRequests<[CapacityRequest, Peer], void>((row) => row.id, provision),
    reconcile,
  };
}
