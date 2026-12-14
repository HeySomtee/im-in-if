import assert from "node:assert/strict";
import { test } from "node:test";
import type { Channel } from "@nervosnetwork/fiber-js";
import { nativeCkb, type FiberAsset } from "../src/payments/assets.ts";
import { walletCapacity } from "../src/app/wallet-capacity.ts";

test("single-part payment guidance excludes pending amounts, other assets and unready channels", () => {
  const channel: Channel = {
    channel_id: "0x01", is_public: true, channel_outpoint: "0x02", pubkey: "02abcd",
    created_at: "0x0", tlc_expiry_delta: "0x10", tlc_fee_proportional_millionths: "0x0",
    state: { state_name: "ChannelReady", state_flags: "" }, enabled: true,
    local_balance: "0x64", remote_balance: "0x50", offered_tlc_balance: "0x14", received_tlc_balance: "0x0a",
  };
  const token = { ...nativeCkb, resource: "test token", typeScript: { code_hash: "0x01", hash_type: "type", args: "0xff" } } as FiberAsset;
  const rows = [channel, channel, { ...channel, enabled: false },
    { ...channel, state: { state_name: "AwaitingChannelReady", state_flags: "" } },
    { ...channel, funding_udt_type_script: token.typeScript }] as Channel[];
  assert.deepEqual(walletCapacity(rows, nativeCkb), {
    outgoing: 160n, incoming: 140n, largestOutgoing: 80n, largestIncoming: 70n, ready: 2,
  });
  assert.equal(walletCapacity(rows, token).incoming, 70n);
  assert.equal(walletCapacity([{ ...channel, offered_tlc_balance: "0xff" }], nativeCkb).outgoing, 0n);
});
