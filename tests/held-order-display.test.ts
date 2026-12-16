import assert from "node:assert/strict";
import { test } from "node:test";
import { displayOrder, orderChannels, receiptTitle, resumeKey } from "../src/app/held-order-display.ts";
import type { Channel } from "@nervosnetwork/fiber-js";
import type { HeldOrderView } from "../src/market/held-order-types.ts";
import { nativeCkb, tokenAsset } from "../src/payments/assets.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";
const token = tokenAsset({
  symbol: "CWBTC",
  label: "test cWBTC",
  network: "CKB testnet",
  decimals: 8,
  typeScript: cwbtcTypeScript,
  source: "https://www.fiber.world/",
});
function view(): HeldOrderView {
  return {
    id: "order",
    version: "customer-revision",
    role: "customer",
    status: "draft",
    expiresAt: "2026-12-31T12:00:00Z",
    approved: false,
    canApprove: true,
    canCancel: true,
    configured: true,
    pricing: "market",
    minimumReceived: "100",
    providerFeeCapBps: 500,
    rateStatus: "ready",
    rateVersion: "priced",
    acceptedVersion: null,
    acceptedAt: null,
    payoutNeeded: false,
    refundNeeded: false,
    walletNode: null,
    feeCredit: null,
    requirements: [],
    receipts: [],
    terms: {
      customerSends: { asset: nativeCkb, amount: "5100000000" },
      providerSends: { asset: token, amount: "146" },
      customerReceives: { asset: token, amount: "146" },
      providerReceives: { asset: nativeCkb, amount: "5000000000" },
      fee: { asset: nativeCkb, amount: "100000000" },
      feePolicy: "ckb1",
    },
  };
}
test("an order can use local first and final hops to other peers, with no direct escrow channel", () => {
  const v = view();
  v.requirements = [
    { resource: nativeCkb.resource, amount: "200000000", direction: "send" },
    { resource: token.resource, amount: "100", direction: "receive" },
  ];
  const otherPeer: Channel = {
    channel_id: "0x01", channel_outpoint: "0x02", is_public: true, created_at: "0x0",
    tlc_expiry_delta: "0x10", tlc_fee_proportional_millionths: "0x0",
    pubkey: "02" + "ab".repeat(32), state: { state_name: "ChannelReady", state_flags: "" }, enabled: true,
    local_balance: "0xbebc200", remote_balance: "0x0", offered_tlc_balance: "0x0", received_tlc_balance: "0x0",
  };
  const tokenHop = { ...otherPeer, local_balance: "0x0", remote_balance: "0x64", funding_udt_type_script: token.typeScript } as Channel;
  assert.deepEqual(orderChannels(v, [otherPeer, tokenHop]).map(l => [l.direction, l.available, l.covered]),
    [["send", "200000000", true], ["receive", "100", true]]);
  assert.deepEqual(orderChannels(v, [otherPeer, { ...tokenHop, enabled: false }]).map(l => l.covered), [true, false]);
});
test("the customer's market authorization is for a fixed spend and a floor, with a separate current estimate", () => {
  const v = view();
  const model = displayOrder(v);
  assert.equal(model.give, "51 CKB");
  assert.equal(model.approve, "Approve and hold 51 CKB");
  assert.equal(model.receive, "0.000001 cWBTC");
  assert.equal(model.estimate, "0.00000146 cWBTC");
  assert.equal(model.expectedCapacityVersion, v.version);
  v.rateStatus = "unavailable";
  assert.equal(displayOrder(v).estimate, null);
});
test("a provider reviews the actual signed token amounts and cannot see a stale spend presented as current", () => {
  const v = view();
  v.role = "provider";
  v.status = "awaiting-provider";
  assert.equal(displayOrder(v).approve, "Accept and hold 0.00000146 cWBTC");
  assert.equal(displayOrder(v).receive, "50 CKB");
  assert.equal(displayOrder(v).expectedCapacityVersion, "priced");
  v.rateStatus = "below-minimum";
  assert.match(displayOrder(v).next, /below/);
  v.rateStatus = "unavailable";
  assert.equal(displayOrder(v).give, null);
  v.pricing = "fixed";
  v.rateVersion = null;
  assert.equal(displayOrder(v).give, "0.00000146 cWBTC");
  assert.equal(displayOrder(v).expectedCapacityVersion, v.version);
});
test("each wallet sees its own recovery status while the other transfer is unresolved", () => {
  const v = view();
  v.status = "refunding";
  v.receipts = [
    { ...v.terms.customerSends, role: "customer", kind: "deposit", hash: "a", status: "paid" },
    { ...v.terms.providerSends, role: "provider", kind: "deposit", hash: "b", status: "confirming" },
  ];
  assert.equal(displayOrder(v).heading, "Returning 51 CKB");
  assert.equal(displayOrder(v).estimate, null);
  v.receipts.push({ ...v.terms.customerSends, role: "customer", kind: "refund", hash: "c", status: "paid" });
  assert.equal(displayOrder(v).heading, "51 CKB returned");
  v.role = "provider";
  assert.match(displayOrder(v).next, /0.00000146 cWBTC deposit/);
  assert.equal(displayOrder(v).needsWallet, false);
});

test("terminal records distinguish proposed terms, confirmed payout and recovery for the original wallet", () => {
  const v = view();
  v.status = "expired";
  assert.equal(displayOrder(v).giveLabel, "Proposed payment");
  assert.match(displayOrder(v).next, /released/);
  v.status = "refunding";
  v.approved = true;
  v.refundNeeded = true;
  assert.equal(displayOrder(v).needsWallet, true);
  assert.match(displayOrder(v).next, /return invoice/);
  const key = resumeKey(v, "node");
  v.receipts.push({
    kind: "refund",
    role: "customer",
    asset: nativeCkb,
    amount: "5100000000",
    hash: "original",
    status: "paid",
  });
  assert.notEqual(resumeKey(v, "node"), key);
  assert.equal(receiptTitle(v.receipts[0], "customer"), "Your return");
  v.status = "complete";
  v.refundNeeded = false;
  v.acceptedAt = v.expiresAt;
  assert.equal(displayOrder(v).receiveLabel, "You received");
  assert.equal(displayOrder(v).estimate, null);
});
