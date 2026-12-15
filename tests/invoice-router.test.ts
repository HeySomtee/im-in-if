import assert from "node:assert/strict";
import { test } from "node:test";
import type { BuildRouterParams, Channel, HexString, RouterHop, SendPaymentWithRouterParams } from "@nervosnetwork/fiber-js";
import { prepareInvoiceRouter } from "../src/app/invoice-router.ts";
import { nativeCkb } from "../src/payments/assets.ts";
import { invoiceAllowsRouteHints } from "../src/payments/rpc.ts";

const point = (byte: string): HexString => `0x${byte.repeat(32)}00000000`;
const edge = { peer: "02" + "61".repeat(32), recipient: "03" + "62".repeat(32),
  channel: point("22"), finalExpiryDelta: "0x927c00" as const };
const payment = { invoice: "signed-fixture", hash: point("ef").slice(0, 66) as HexString, amount: 100000000, asset: nativeCkb };

function routeFixture() {
  const channel: Channel = {
    channel_id: "0x01", is_public: true, channel_outpoint: point("11"), pubkey: edge.peer, created_at: "0x0",
    state: { state_name: "ChannelReady", state_flags: "" }, enabled: true,
    local_balance: "0x77359400", remote_balance: "0x0", offered_tlc_balance: "0x0", received_tlc_balance: "0x0",
    tlc_expiry_delta: "0x927c00", tlc_fee_proportional_millionths: "0x0",
  };
  const hops: RouterHop[] = [
    { target: edge.peer, channel_outpoint: channel.channel_outpoint, amount_received: "0x5f5e100", incoming_tlc_expiry: "0x124f800" },
    { target: edge.recipient, channel_outpoint: edge.channel, amount_received: "0x5f5e100", incoming_tlc_expiry: edge.finalExpiryDelta },
  ];
  const calls: SendPaymentWithRouterParams[] = [];
  const node = {
    listChannels: async () => ({ channels: [channel] }),
    buildRouter: async (params: BuildRouterParams) => {
      assert.equal(params.final_tlc_expiry_delta, edge.finalExpiryDelta);
      assert.deepEqual(params.hops_info, [{pubkey:edge.peer,channel_outpoint:channel.channel_outpoint},
        {pubkey:edge.recipient,channel_outpoint:edge.channel}]);
      return { router_hops: hops };
    },
    sendPaymentWithRouter: async (params: SendPaymentWithRouterParams) => {
      calls.push(params);
      assert.equal(params.dry_run, true);
      return { payment_hash: payment.hash, status: "Created" as const, fee: "0x0" as const, created_at: "0x0" as const, last_updated_at: "0x0" as const };
    },
  };
  return { node, channel, hops, calls };
}

test("route recovery dry-runs the same signed invoice and hash with exact zero-fee transfers", async () => {
  const { node, calls } = routeFixture();
  const params = await prepareInvoiceRouter(node, payment, edge);
  assert.equal(params.invoice, payment.invoice);
  assert.equal(params.payment_hash, payment.hash);
  assert.deepEqual(calls, [{ ...params, dry_run: true }]);
  assert.ok(!("hop_hints" in params));
});

test("route recovery rejects changed recipient, fee, outpoint and insufficient single-channel balance before sending", async () => {
  for (const issue of ["recipient", "fee", "edge", "balance"]) {
    const { node, hops, channel, calls } = routeFixture();
    if (issue === "recipient") hops[1].target = edge.peer;
    if (issue === "fee") hops[0].amount_received = "0x5f5e101";
    if (issue === "edge") hops[1].channel_outpoint = point("ff");
    if (issue === "balance") channel.offered_tlc_balance = channel.local_balance;
    await assert.rejects(prepareInvoiceRouter(node, payment, edge), /wallet/);
    assert.equal(calls.length, 0);
  }
});

test("only an explicit signed native routing feature enables the hint path", () => {
  const parsed = (feature: unknown) => ({ currency: "Fibt", amount: "0x1", data: {
    timestamp: "0x0", payment_hash: payment.hash, attrs: [{ feature }] } });
  for (const value of [undefined, [], "TRAMPOLINE_ROUTING_OPTIONAL", ["BASIC_MPP_OPTIONAL"]])
    assert.equal(invoiceAllowsRouteHints(parsed(value)), false);
  for (const flag of ["TRAMPOLINE_ROUTING_OPTIONAL", "TRAMPOLINE_ROUTING_REQUIRED"])
    assert.equal(invoiceAllowsRouteHints(parsed([flag])), true);
});
