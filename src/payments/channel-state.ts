import type { Channel } from "@nervosnetwork/fiber-js";
import type { TypeScript } from "./assets.ts";

export type PeerRequestStatus = "offline" | "present" | "missing";

export function matchesAssetScript(actual: TypeScript | null | undefined, expected: TypeScript | null) {
  if (!actual || !expected) return !actual && !expected;
  return actual.code_hash.toLowerCase() === expected.code_hash.toLowerCase() &&
    actual.hash_type === expected.hash_type && actual.args.toLowerCase() === expected.args.toLowerCase();
}

export function isOpeningChannel(state: string): boolean {
  return state !== "ChannelReady" && state !== "Closed";
}

export function isUnsignedChannelRequest(channel: Channel | undefined, script: TypeScript | null): boolean {
  // The pinned node reports is_acceptor on the wire; its browser declarations omit it.
  if (!channel || !("is_acceptor" in channel) || channel.is_acceptor !== false ||
      channel.state.state_name !== "NegotiatingFunding") return false;
  const flags = channel.state.state_flags;
  // Fiber v0.11.0-rc1 also emits INIT_SENT when its composite mask overlaps
  // OUR_INIT_SENT. A remote init still adds its own THEIR_INIT_SENT flag.
  const locallyInitiated = flags === "OUR_INIT_SENT" || flags === "OUR_INIT_SENT|INIT_SENT";
  return locallyInitiated &&
    matchesAssetScript(channel.funding_udt_type_script, script) &&
    channel.channel_outpoint == null &&
    channel.latest_commitment_transaction_hash == null &&
    channel.remote_balance === "0x0";
}
