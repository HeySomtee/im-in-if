import type { Channel } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets";

export function matchesAssetScript(script: Channel["funding_udt_type_script"] | null, type: FiberAsset["typeScript"]) {
  return type
    ? !!script &&
        script.code_hash.toLowerCase() === type.code_hash.toLowerCase() &&
        script.hash_type === type.hash_type &&
        script.args.toLowerCase() === type.args.toLowerCase()
    : !script;
}
export function channelUsesAsset(channel: Channel, asset: FiberAsset) {
  return matchesAssetScript(channel.funding_udt_type_script, asset.typeScript);
}

export function channelStage(channel: Channel) {
  const { state_name: name, state_flags: flags } = channel.state;
  switch (name) {
    case "ChannelReady": return channel.enabled ? "ready" : "disabled";
    case "Closed": return "closed";
    case "ShuttingDown": return "closing";
    case "NegotiatingFunding":
      if ((flags === "OUR_INIT_SENT" || flags === "OUR_INIT_SENT|INIT_SENT") &&
        !channel.channel_outpoint && !channel.latest_commitment_transaction_hash)
        return "awaiting-peer";
      return "opening";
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
