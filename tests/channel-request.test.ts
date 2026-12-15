import assert from "node:assert/strict";
import { test } from "node:test";
import type { Channel } from "@nervosnetwork/fiber-js";
import { isOpeningChannel, isUnsignedChannelRequest } from "../src/payments/channel-state.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";

test("wallet recovery requires an outbound CKB request before funding negotiation advances", () => {
  const isUnsignedCkbRequest = (channel: Channel | undefined) => isUnsignedChannelRequest(channel, null);
  // The pinned Fiber RPC can report a proposed local balance before a transaction exists.
  const request = {
    is_acceptor: false,
    state: { state_name: "NegotiatingFunding", state_flags: "OUR_INIT_SENT|INIT_SENT" },
    channel_outpoint: null,
    latest_commitment_transaction_hash: null,
    remote_balance: "0x0",
    local_balance: "0x9502f9000",
  } as unknown as Channel;
  assert.equal(isUnsignedCkbRequest(request), true);
  assert.equal(isUnsignedCkbRequest(undefined), false);
  assert.equal(isUnsignedCkbRequest({
    ...request, state: { ...request.state, state_flags: "OUR_INIT_SENT" },
  }), true);
  for (const state_name of ["Closed", "ChannelReady", "AwaitingChannelReady", "SigningCommitment", "AwaitingTxSignatures"])
    assert.equal(isUnsignedCkbRequest({ ...request, state: { ...request.state, state_name } }), false);
  for (const state_flags of [
    "INIT_SENT",
    "THEIR_INIT_SENT|INIT_SENT",
    "OUR_INIT_SENT|THEIR_INIT_SENT|INIT_SENT",
    "OUR_INIT_SENT|INIT_SENT|AWAITING_EXTERNAL_FUNDING",
    "AWAITING_EXTERNAL_FUNDING",
    "",
  ])
    assert.equal(isUnsignedCkbRequest({ ...request, state: { ...request.state, state_flags } }), false);
  assert.equal(isUnsignedCkbRequest({ ...request, remote_balance: "0x1" }), false);
  assert.equal(isUnsignedCkbRequest({ ...request, channel_outpoint: "0x01" }), false);
  assert.equal(isUnsignedCkbRequest({ ...request, latest_commitment_transaction_hash: "0x01" }), false);
  assert.equal(isUnsignedCkbRequest({
    ...request,
    funding_udt_type_script: { code_hash: "0x01", hash_type: "type", args: "0x01" },
  }), false);
});

test("recovery checks the exact token, the initiator and unsigned funding evidence", () => {
  const request = {
    is_acceptor: false, state: { state_name: "NegotiatingFunding", state_flags: "OUR_INIT_SENT" },
    funding_udt_type_script: cwbtcTypeScript, channel_outpoint: null, latest_commitment_transaction_hash: null,
    local_balance: "0x0", remote_balance: "0x0",
  };
  const eligible = (row: Partial<typeof request> = {}) =>
    isUnsignedChannelRequest({ ...request, ...row } as unknown as Channel, cwbtcTypeScript);
  assert.equal(eligible(), true);
  assert.equal(eligible({ local_balance: "0x5f5e100" }), true);
  assert.equal(eligible({ is_acceptor: true }), false);
  assert.equal(eligible({ is_acceptor: undefined }), false);
  assert.equal(eligible({ remote_balance: "0x1" }), false);
  assert.equal(isUnsignedChannelRequest(request as unknown as Channel, { ...cwbtcTypeScript, args: "0x12" }), false);
  assert.equal(isUnsignedChannelRequest(request as unknown as Channel, null), false);
});

test("an existing channel waiting for confirmation still blocks duplicate requests", () => {
  assert.equal(isOpeningChannel("AwaitingChannelReady"), true);
  assert.equal(isOpeningChannel("NegotiatingFunding"), true);
  assert.equal(isOpeningChannel("ChannelReady"), false);
  assert.equal(isOpeningChannel("Closed"), false);
});

test("a browser interrupted before the first flag can recover only its unsigned public outbound request", () => {
  const row = {
    is_public: true, is_acceptor: false, funding_udt_type_script: cwbtcTypeScript,
    state: {state_name: "NegotiatingFunding", state_flags: ""},
    channel_outpoint: null, latest_commitment_transaction_hash: null, remote_balance: "0x0",
  };
  const eligible = (overrides: Record<string, unknown> = {}) =>
    isUnsignedChannelRequest({...row, ...overrides} as unknown as Channel, cwbtcTypeScript);
  assert.equal(eligible(), true);
  for (const protectedRow of [
    {is_public: false}, {is_acceptor: true}, {is_acceptor: undefined},
    {state: {state_name: "NegotiatingFunding"}}, {remote_balance: "0x1"},
    {channel_outpoint: "0x01"}, {latest_commitment_transaction_hash: "0x01"},
    {state: {state_name: "AwaitingTxSignatures", state_flags: ""}}, {funding_udt_type_script: null},
  ]) assert.equal(eligible(protectedRow), false);
});
