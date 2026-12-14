import type { Channel } from "@nervosnetwork/fiber-js";

export function isOpeningChannel(state: string): boolean {
  return state !== "ChannelReady" && state !== "Closed";
}

export function isUnsignedCkbRequest(channel: Channel | undefined): boolean {
  return !!channel &&
    !channel.funding_udt_type_script &&
    channel.state.state_name === "NegotiatingFunding" &&
    channel.state.state_flags === "OUR_INIT_SENT" &&
    channel.channel_outpoint == null &&
    channel.latest_commitment_transaction_hash == null &&
    channel.remote_balance === "0x0";
}
