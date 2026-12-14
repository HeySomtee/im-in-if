import type { Channel } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets";

export function channelUsesAsset(channel: Channel, asset: FiberAsset) {
  const script = channel.funding_udt_type_script;
  const type = asset.typeScript;
  return type
    ? !!script &&
        script.code_hash === type.code_hash &&
        script.hash_type === type.hash_type &&
        script.args === type.args
    : !script;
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
