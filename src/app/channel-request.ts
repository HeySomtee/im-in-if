import type { Channel } from "@nervosnetwork/fiber-js";

export function isOpeningChannel(state: string): boolean {
  return state !== "ChannelReady" && state !== "Closed";
}

export function isUnsignedCkbRequest(channel: Channel | undefined): boolean {
  if (!channel || channel.state.state_name !== "NegotiatingFunding") return false;
  const flags = channel.state.state_flags;
  // Fiber v0.11.0-rc1 also emits INIT_SENT when its composite mask overlaps
  // OUR_INIT_SENT. A remote init still adds its own THEIR_INIT_SENT flag.
  const locallyInitiated = flags === "OUR_INIT_SENT" || flags === "OUR_INIT_SENT|INIT_SENT";
  return locallyInitiated &&
    !channel.funding_udt_type_script &&
    channel.channel_outpoint == null &&
    channel.latest_commitment_transaction_hash == null &&
    channel.remote_balance === "0x0";
}
