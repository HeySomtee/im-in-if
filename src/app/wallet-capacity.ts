import type { Channel } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets";
import { isUnsignedChannelRequest, matchesAssetScript } from "../payments/channel-state.ts";
import { groupedCapacity, type CapacityLine } from "../payments/capacity-plan.ts";

export function channelUsesAsset(channel: Channel, asset: FiberAsset) {
  return matchesAssetScript(channel.funding_udt_type_script, asset.typeScript);
}

/** Independently reproduce the peer's indivisible-payment plan using our side of each direct channel. */
export function agreesWithChannelPlan(lines: CapacityLine[], channels: readonly Channel[], assets: readonly FiberAsset[], aggregate: boolean) {
  return lines.every(line => {
    const asset = assets.find(a => a.resource === line.resource);
    if (!asset || !line.payments?.length) return false;
    const legs = line.payments.map(amount => ({ resource: line.resource, direction: line.direction, amount }));
    const balances = channels.map(c => {
      const capacity = walletCapacity([c], asset);
      return line.direction === "send" ? capacity.largestOutgoing : capacity.largestIncoming;
    });
    const [own] = groupedCapacity(legs, () => balances, aggregate);
    return own.amount === line.amount && own.available === line.available &&
      own.largest === line.largest && own.newChannel === line.newChannel;
  });
}

export function channelStage(channel: Channel) {
  const name = channel.state.state_name;
  switch (name) {
    case "ChannelReady": return channel.enabled ? "ready" : "disabled";
    case "Closed": return "closed";
    case "ShuttingDown": return "closing";
    case "NegotiatingFunding":
      return isUnsignedChannelRequest(channel, channel.funding_udt_type_script ?? null) ? "awaiting-peer" : "opening";
    case "CollaboratingFundingTx":
    case "SigningCommitment":
    case "AwaitingTxSignatures":
    case "AwaitingChannelReady":
      return "opening";
    default: return "unknown";
  }
}

export function assetChannels(channels: readonly Channel[], asset: FiberAsset) {
  const rows = channels.filter((channel) => channelUsesAsset(channel, asset));
  const openings = rows.filter((channel) => {
    const stage = channelStage(channel);
    return stage === "awaiting-peer" || stage === "opening";
  });
  return {
    rows, openings,
    unresolved: rows.some((channel) => ["unknown", "closing"].includes(channelStage(channel))),
    capacity: walletCapacity(rows, asset),
  };
}

export function walletCapacity(
  channels: readonly Channel[],
  asset: FiberAsset,
) {
  const matching = channels.filter((c) => channelUsesAsset(c, asset));
  const ready = matching.filter(
    (c) => c.state.state_name === "ChannelReady" && c.enabled,
  );
  let outgoing = 0n,
    incoming = 0n,
    largestOutgoing = 0n,
    largestIncoming = 0n;
  for (const channel of ready) {
    const free = (balance: string, pending: string) => {
      const value = BigInt(balance) - BigInt(pending ?? "0x0");
      return value > 0n ? value : 0n;
    };
    const send = free(channel.local_balance, channel.offered_tlc_balance);
    const receive = free(channel.remote_balance, channel.received_tlc_balance);
    outgoing += send;
    incoming += receive;
    if (send > largestOutgoing) largestOutgoing = send;
    if (receive > largestIncoming) largestIncoming = receive;
  }
  return {
    outgoing,
    incoming,
    largestOutgoing,
    largestIncoming,
    ready: ready.length,
  };
}
