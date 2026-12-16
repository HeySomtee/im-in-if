import assert from "node:assert/strict";
import { test } from "node:test";
import type { Channel } from "@nervosnetwork/fiber-js";
import { nativeCkb, type FiberAsset } from "../src/payments/assets.ts";
import { agreesWithChannelPlan, assetChannels, channelStage, walletCapacity } from "../src/app/wallet-capacity.ts";
import { groupedCapacity } from "../src/payments/capacity-plan.ts";
import { matchesAssetScript } from "../src/payments/channel-state.ts";

test("the signer detects different allocations even when both sides report identical totals and largest channels", () => {
  const amounts = [6n, 5n, 1n];
  const terms = ["6","5"].map(amount => ({ amount, direction:"receive" as const, resource:nativeCkb.resource }));
  const lines = groupedCapacity(terms, () => amounts);
  const local = (values: bigint[]) => values.map((v,i) => ({
    channel_id: `0x${i}`, pubkey: "peer", is_public: true, channel_outpoint: "0x02", created_at: "0x0",
    tlc_expiry_delta: "0x10", tlc_fee_proportional_millionths: "0x0", enabled:true,
    state:{state_name:"ChannelReady", state_flags:""}, local_balance:"0x0", remote_balance:`0x${v.toString(16)}`,
    offered_tlc_balance:"0x0", received_tlc_balance:"0x0",
  } satisfies Channel));
  assert.equal(agreesWithChannelPlan(lines,local([1n,6n,5n]),[nativeCkb],false),true);
  assert.equal(agreesWithChannelPlan(lines,local([6n,3n,3n]),[nativeCkb],false),false);
});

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

test("selected asset owns its pending requests, ready capacity and closed history", () => {
  const script = { code_hash: "0xabc", hash_type: "type", args: "0xbed" } as const;
  const token = { ...nativeCkb, typeScript: script } as FiberAsset;
  const base: Channel = {
    channel_id: "0x01", is_public: true, pubkey: "02abcd", enabled: true, created_at: "0x0",
    channel_outpoint: "0x02", tlc_expiry_delta: "0x10", tlc_fee_proportional_millionths: "0x0",
    local_balance: "0x08", remote_balance: "0x07", offered_tlc_balance: "0x0", received_tlc_balance: "0x0",
    state: { state_name: "ChannelReady", state_flags: "" },
  };
  const opening = { ...base, channel_id: "0x03", state: { state_name: "AwaitingChannelReady", state_flags: "" } };
  const unsigned = { ...opening, channel_id: "0x04", channel_outpoint: undefined, is_acceptor:false, remote_balance:"0x0",
    state: { state_name: "NegotiatingFunding", state_flags: "OUR_INIT_SENT|INIT_SENT" } } as unknown as Channel;
  const tokenRequest = { ...unsigned, channel_id: "0x05", funding_udt_type_script: script } as Channel;
  const other = { ...tokenRequest, channel_id: "0x06", funding_udt_type_script: { ...script, args: "0xbee" } } as Channel;
  const closed = { ...tokenRequest, channel_id: "0x07", state: { state_name: "Closed", state_flags: "" } } as Channel;
  const rows = [base, opening, unsigned, tokenRequest, other, closed] as Channel[];
  assert.deepEqual(assetChannels(rows, nativeCkb).openings.map(c => c.channel_id), ["0x03", "0x04"]);
  assert.equal(assetChannels(rows, nativeCkb).capacity.incoming, 7n);
  assert.deepEqual(assetChannels(rows, token).rows.map(c => c.channel_id), ["0x05", "0x07"]);
  assert.equal(assetChannels(rows, token).capacity.ready, 0);
  assert.equal(channelStage(unsigned), "awaiting-peer");
  assert.equal(channelStage(tokenRequest), "awaiting-peer");
  const beforeInit = { ...tokenRequest, state: {state_name: "NegotiatingFunding", state_flags: ""} };
  assert.equal(channelStage(beforeInit), "awaiting-peer");
  assert.equal(channelStage({...beforeInit, channel_outpoint:"0x01"}), "opening");
  assert.equal(channelStage({...beforeInit, remote_balance:"0x1"}), "opening");
  assert.equal(channelStage(opening as Channel), "opening");
  assert.equal(channelStage({ ...unsigned, state: { ...unsigned.state, state_flags: "THEIR_INIT_SENT" } }), "opening");
  assert.equal(channelStage({ ...base, state: { state_name: "ShuttingDown", state_flags: "" } }), "closing");
  assert.equal(channelStage({ ...base, state: { state_name: "Unexpected", state_flags: "" } }), "unknown");
  assert.equal(matchesAssetScript({ ...script, args: "0xBED" }, script), true);
  assert.equal(matchesAssetScript({ ...script, hash_type: "data" }, script), false);
  assert.equal(matchesAssetScript(undefined, script), false);
});
