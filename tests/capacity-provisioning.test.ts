import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { ccc } from "@ckb-ccc/ccc";
import { nativeCkb, tokenAsset } from "../src/payments/assets.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";
import {
  capacityClaim,
  groupedCapacity,
  type CapacityLimit,
  type CapacityScope,
} from "../src/payments/capacity-plan.ts";
import { CapacityRequests, readClaim } from "../src/server/capacity-requests.ts";
import {
  CapacityOperator,
  parseCapacityPolicy,
  type CapacityPolicy,
  type Pending,
} from "../src/server/capacity-operator.ts";
import { Conflict, Denied, NotFound, Store } from "../src/server/store.ts";

const token = tokenAsset({
  symbol: "CWBTC",
  label: "Test cWBTC",
  decimals: 8,
  network: "CKB testnet",
  typeScript: cwbtcTypeScript,
  source: "https://www.fiber.world/",
});
const original = "0x" + "ab".repeat(32);
const finalId = "0x" + "cd".repeat(32);

async function fixture(t: TestContext) {
  const store = new Store(":memory:");
  t.after(() => store.db.close());
  const client = new ccc.ClientPublicTestnet({ url: "http://127.0.0.1:1", fallbacks: [] });
  const signer = new ccc.SignerCkbPrivateKey(client, randomBytes(32));
  const actor = "owner";
  const node = signer.publicKey.slice(2);
  const peerNode = "03" + "ab".repeat(32);
  const scope: CapacityScope = { kind: "order", id: "test-order" };
  const need = { resource: token.resource, direction: "receive" as const, amount: "10" };
  const terms = {
    id: scope.id,
    version: "frozen-v1",
    walletNode: null as string | null,
    requirements: [need],
  };
  const remote: { connected: boolean; channels: Pending[] } = { connected: true, channels: [] };
  const service = new CapacityRequests(
    store,
    [nativeCkb, token],
    { pubkey: peerNode, read: async () => remote },
    (user) => {
      if (user !== actor) throw new NotFound("Order unavailable.");
      return terms;
    },
    "5",
  );
  const proof = await signer.signMessageRaw(readClaim(actor, node));
  const auth = { node, proof, scope };
  const limit: CapacityLimit = {
    resource: token.resource,
    send: "0",
    receive: "10",
    reserve: "100",
    networkFee: "5",
  };
  async function payload(limits = [limit]) {
    const approvalId = randomUUID();
    return {
      ...auth,
      version: terms.version,
      confirm: true,
      limits,
      approvalId,
      signature: await signer.signMessageRaw(
        capacityClaim(actor, node, scope, terms.version, limits, approvalId),
      ),
    };
  }
  function channel(properties: Partial<Pending> = {}): Pending {
    return {
      channel_id: original,
      pubkey: node,
      enabled: false,
      is_acceptor: true,
      state: { state_name: "NegotiatingFunding" },
      channel_outpoint: null,
      funding_udt_type_script: token.typeScript,
      local_balance: "0",
      remote_balance: "0",
      offered_tlc_balance: "0",
      received_tlc_balance: "0",
      ...properties,
    };
  }
  async function pending() {
    const [row] = await service.authorize(actor, await payload());
    await service.act(actor, "start", { ...auth, id: row.id });
    remote.channels.push(channel());
    await service.act(actor, "attach", { ...auth, id: row.id, reference: original });
    return service.get(row.id);
  }
  return {
    store,
    actor,
    node,
    peerNode,
    scope,
    need,
    terms,
    service,
    remote,
    auth,
    limit,
    payload,
    channel,
    pending,
  };
}

test("capacity groups simultaneous obligations without double counting or mixing currencies", () => {
  const needs = [4, 6].map((n) => ({ resource: "x", direction: "send" as const, amount: String(n) }));
  assert.equal(groupedCapacity(needs, () => [5n])[0].shortfall, "5");
  assert.equal(groupedCapacity(needs, () => [4n, 6n])[0].split, false);
  assert.equal(groupedCapacity(needs, () => [5n, 5n])[0].split, true);
  const payment = [{ resource: "ckb", direction: "send" as const, amount: "10" }];
  assert.equal(groupedCapacity(payment, () => [6n])[0].split, true);
  assert.equal(groupedCapacity(payment, () => [6n], true)[0].split, false);
});
test("one new channel carries exactly the whole legs that existing channels cannot handle", () => {
  function plan(legs: number[], ready: number[], aggregate = false) {
    return groupedCapacity(legs.map(amount => ({resource: "ckb", direction: "send", amount: String(amount)})),
      () => ready.map(BigInt), aggregate)[0];
  }
  const one = plan([10], [6]);
  assert.deepEqual([one.available, one.shortfall, one.newChannel], ["6", "4", "10"]);
  assert.equal(plan([10], [6], true).newChannel, "4");
  assert.equal(plan([10], [10, 6]).newChannel, "0");
  assert.equal(plan([10, 4, 2], [6]).newChannel, "10");
  assert.equal(plan([6, 5, 5], [10]).newChannel, "6");
  assert.equal(plan([8, 6, 6, 5, 5], [12, 10, 8]).newChannel, "0");
});

test("direct-route repair can request only the failed side of an approved order", async t => {
  const f = await fixture(t);
  const scope: CapacityScope = { ...f.auth.scope, leg: "send" };
  const sending = await f.service.inspect(f.actor, { ...f.auth, scope });
  assert.deepEqual(sending.lines, []);
  const receiving = await f.service.inspect(f.actor, { ...f.auth, scope: { ...scope, leg: "receive" } });
  assert.deepEqual(receiving.lines.map(l => [l.resource, l.direction, l.shortfall]), [[token.resource, "receive", "10"]]);
  await assert.rejects(f.service.inspect(f.actor, { ...f.auth, scope: { ...scope, leg: "other" } }), /direction/);
});
test("a fragmented balance requires review of the full new channel and one opening per asset", async t => {
  const f = await fixture(t);
  f.remote.channels = [f.channel({ channel_id: finalId, enabled: true, state: { state_name: "ChannelReady" }, local_balance: "6" })];
  const quoted = await f.service.inspect(f.actor, f.auth);
  assert.deepEqual([quoted.lines[0].available, quoted.lines[0].newChannel], ["6", "10"]);
  await assert.rejects(f.service.authorize(f.actor, await f.payload([{ ...f.limit, receive: "4" }])), Conflict);
  const unsigned = f.channel();
  f.remote.channels.push(unsigned);
  assert.equal((await f.service.inspect(f.actor, f.auth)).ready, false);
  await assert.rejects(f.service.authorize(f.actor, await f.payload()), /already|existing/i);
  f.remote.channels.pop();
  const [approved] = await f.service.authorize(f.actor, await f.payload());
  assert.equal(approved.limit.receive, "10");
  f.remote.channels[0].local_balance = "10";
  await assert.rejects(f.service.act(f.actor, "start", { ...f.auth, id: approved.id }), Conflict);
  assert.equal(f.service.get(approved.id).state, "cancelled");
});
test("capacity uses the authenticated exact actor, node, testnet asset, direction and live unlocked balance", async (t) => {
  const f = await fixture(t);
  f.remote.channels = [
    f.channel({
      enabled: true,
      state: { state_name: "ChannelReady" },
      local_balance: "9",
      offered_tlc_balance: "2",
    }),
    f.channel({
      enabled: true,
      state: { state_name: "ChannelReady" },
      local_balance: "1000",
      funding_udt_type_script: null,
    }),
    f.channel({ local_balance: "100" }),
  ];
  const view = await f.service.inspect(f.actor, f.auth);
  assert.equal(view.lines[0].shortfall, "3");
  assert.equal(view.lines[0].newChannel, "10");
  assert.equal(view.ready, false);
  await assert.rejects(f.service.inspect("different", f.auth), Denied);
  await assert.rejects(f.service.inspect(f.actor, { ...f.auth, node: f.peerNode }), Denied);
  f.remote.connected = false;
  await assert.rejects(
    f.service.authorize(f.actor, await f.payload([{ ...f.limit, receive: "3" }])),
    Conflict,
  );
});

test("approval signs every amount and ceiling, deduplicates two tabs and cannot restart changed terms", async (t) => {
  const f = await fixture(t);
  const plan = await f.payload();
  await assert.rejects(
    f.service.authorize(f.actor, { ...plan, limits: [{ ...f.limit, reserve: "200" }] }),
    Denied,
  );
  await assert.rejects(
    f.service.authorize(f.actor, await f.payload([{ ...f.limit, networkFee: "6" }])),
    Conflict,
  );
  await assert.rejects(
    f.service.authorize(f.actor, await f.payload([{ ...f.limit, receive: "20" }])),
    Conflict,
  );
  const [[a], [b]] = await Promise.all([
    f.service.authorize(f.actor, plan),
    f.service.authorize(f.actor, await f.payload()),
  ]);
  assert.equal(a.id, b.id);
  await assert.rejects(f.service.act("another", "start", { ...f.auth, id: a.id }), NotFound);
  f.terms.version = "new-version";
  await assert.rejects(f.service.act(f.actor, "start", { ...f.auth, id: a.id }), Conflict);
  assert.equal(f.service.get(a.id).state, "cancelled");
  const [replacement] = await f.service.authorize(f.actor, await f.payload());
  f.remote.channels.push(
    f.channel({ enabled: true, state: { state_name: "ChannelReady" }, local_balance: "10" }),
  );
  await assert.rejects(f.service.act(f.actor, "start", { ...f.auth, id: replacement.id }), Conflict);
  assert.equal(f.service.get(replacement.id).state, "cancelled");
});

test("order approval binds capacity to its signed wallet; a role that owes nothing needs no new channel", async (t) => {
  const f = await fixture(t);
  const row = await f.pending();
  f.terms.walletNode = f.peerNode;
  await assert.rejects(f.service.inspect(f.actor, f.auth), Denied);
  await assert.rejects(f.service.act(f.actor, "check", { ...f.auth, id: row.id }), Denied);
  f.terms.walletNode = f.node;
  f.terms.requirements = [];
  await assert.rejects(f.service.act(f.actor, "check", { ...f.auth, id: row.id }), Conflict);
  f.remote.connected = false;
  assert.equal((await f.service.inspect(f.actor, f.auth)).ready, true);
});

test("the peer recovers an abandoned order's exact channel independently and preserves uncertain acceptances", async (t) => {
  const f = await fixture(t);
  const row = await f.pending();
  f.remote.channels[0].state = { state_name: "Closed" };
  f.service.peer!.manualAcceptance = async () => "unconfirmed";
  assert.equal((await f.service.reconcileEvidence(row)).state, "accepting");
  f.service.peer!.manualAcceptance = async () => finalId;
  assert.equal((await f.service.reconcileEvidence(f.service.get(row.id))).state, "opening");
  f.remote.channels.push(f.channel({ channel_id: finalId, state: { state_name: "Closed" } }));
  assert.equal((await f.service.reconcileEvidence(f.service.get(row.id))).state, "cancelled");
  assert.equal(f.service.active(f.node, f.limit.resource), null);
});

test("an authenticated peer's pre-funding abort retires only its assigned channel and preserves its budget debit", async (t) => {
  const f = await fixture(t);
  const row = await f.pending();
  // Sanitized escrow-side list_channels({only_pending:true}) response from the
  // pinned 0.11.0-rc1 testnet run. Bind its peer key to this isolated signer.
  const assigned = "0x786314ad1a0e0b7fa7633e5cb8323f83b9e9bc2fbb89799a661c654a88dd8ca1";
  const abort = f.channel({
    channel_id: assigned,
    state: { state_name: "Closed", state_flags: "FUNDING_ABORTED" },
    enabled: false, is_acceptor: true, funding_udt_type_script: null, channel_outpoint: null,
  });
  const calls: bigint[] = [];
  const operator = new CapacityOperator(f.service, {
    inspect: async () => ({
      connected: true, channels: [f.channel()], reserve: 100n, hotWalletCkb: 110n, hotWalletToken: 10n,
    }),
    accept: async (_, amount) => { calls.push(amount); return assigned; },
  });
  const policy: CapacityPolicy = {
    network: "CKB testnet", id: "abort-check", operatorNode: f.peerNode, participants: { nodes: [f.node] },
    expiresAt: new Date(Date.now() + 60_000).toISOString(), maxChannels: 1, maxPerParticipant: 1,
    maxHotWalletCkb: "110", totalCkbExposure: "110", totalPeerUnits: { [token.resource]: "10" },
  };
  await f.service.act(f.actor, "funded", { ...f.auth, id: row.id, channelId: assigned });
  f.remote.channels = [abort, { ...abort, channel_id: original }];
  assert.equal((await f.service.reconcileEvidence(row)).state, "peer-review");
  assert.equal(await operator.apply(row, policy), "opening");
  const ledger = () => f.store.db.prepare("SELECT * FROM capacity_acceptance WHERE request=?").get(row.id);
  const debit = ledger();
  assert.ok(debit);
  const opening = f.service.get(row.id);
  for (const invalid of [
    { channel_id: original }, { pubkey: f.peerNode }, { enabled: true }, { is_acceptor: false },
    { state: { state_name: "Closed", state_flags: "COOPERATIVE" } },
    { state: { state_name: "NegotiatingFunding", state_flags: "FUNDING_ABORTED" } },
    { channel_outpoint: assigned }, { channel_outpoint: undefined },
    { funding_udt_type_script: { ...cwbtcTypeScript, args: "0xff" } },
  ]) {
    f.remote.channels = [{ ...abort, ...invalid }];
    assert.equal((await f.service.reconcileEvidence(opening)).state, "opening");
  }
  // Only the authenticated operator has to be online to read its terminal record.
  f.remote.connected = false;
  f.remote.channels = [abort];
  assert.equal((await f.service.reconcileEvidence(opening)).state, "cancelled");
  assert.equal(f.service.active(f.node, token.resource), null);
  assert.equal((await f.service.reconcileEvidence(opening)).state, "cancelled");
  assert.deepEqual(ledger(), debit);
  assert.equal(f.service.get(row.id).finalId, assigned);
  assert.equal(f.service.get(row.id).reference, original);
  assert.deepEqual(calls, [10n]);
  f.remote.connected = true;
  const [replacement] = await f.service.authorize(f.actor, await f.payload());
  assert.notEqual(replacement.id, row.id);
  assert.equal(replacement.state, "approved");
});

test("restart uses the original request; a pending or manually accepted row never counts as available", async (t) => {
  const f = await fixture(t);
  const row = await f.pending();
  const restarted = new CapacityRequests(
    f.store,
    f.service.assets,
    f.service.peer,
    f.service.resolve,
    "5",
  );
  await assert.rejects(restarted.act(f.actor, "withdraw", { ...f.auth, id: row.id }), Conflict);
  await assert.rejects(
    restarted.act(f.actor, "attach", { ...f.auth, id: row.id, reference: finalId }),
    Conflict,
  );
  await restarted.act(f.actor, "funded", { ...f.auth, id: row.id, channelId: finalId });
  assert.equal(restarted.get(row.id).state, "peer-review");
  assert.equal((await restarted.inspect(f.actor, f.auth)).ready, false);
  f.remote.channels.push(
    f.channel({
      channel_id: finalId,
      state: { state_name: "ChannelReady" },
      enabled: true,
      local_balance: "10",
    }),
  );
  assert.equal((await restarted.inspect(f.actor, f.auth)).requests.length, 1);
  restarted.peer!.manualAcceptance = async () => finalId;
  const ready = await restarted.inspect(f.actor, f.auth);
  assert.equal(ready.ready, true);
  assert.equal(ready.requests.length, 0);
  assert.equal(restarted.get(row.id).state, "ready");
});

test("operator policy rejects another token, a mismatched pending request and an over-budget hot wallet", async (t) => {
  const f = await fixture(t);
  const row = await f.pending();
  const evidence = {
    connected: true,
    channels: [f.channel()],
    reserve: 100n,
    hotWalletCkb: 110n,
    hotWalletToken: 10n,
  };
  const calls: bigint[] = [];
  const operator = new CapacityOperator(f.service, {
    inspect: async () => evidence,
    accept: async (_, amount) => {
      calls.push(amount);
      return finalId;
    },
  });
  const policy: CapacityPolicy = {
    network: "CKB testnet",
    id: "test-budget",
    operatorNode: f.peerNode,
    participants: { nodes: [f.node] },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    maxChannels: 2,
    maxPerParticipant: 1,
    maxHotWalletCkb: "110",
    totalCkbExposure: "110",
    totalPeerUnits: { [f.need.resource]: "10" },
  };
  assert.throws(() => parseCapacityPolicy({ ...policy, expiresAt: "2000-01-01" }, f.service.assets));
  assert.equal(
    await operator.apply(row, { ...policy, participants: { nodes: [f.peerNode] } }),
    "operator-review",
  );
  assert.equal(
    await operator.apply(row, { ...policy, totalPeerUnits: { [nativeCkb.resource]: "20" } }),
    "waiting",
  );
  assert.equal(await operator.apply(row, { ...policy, maxHotWalletCkb: "109" }), "operator-review");
  assert.equal(await operator.apply(row, { ...policy, totalCkbExposure: "109" }), "operator-review");
  assert.equal(
    await operator.apply(row, { ...policy, totalPeerUnits: { [f.need.resource]: "9" } }),
    "operator-review",
  );
  evidence.hotWalletToken = 0n;
  assert.equal(await operator.apply(row, policy), "operator-review");
  evidence.hotWalletToken = 10n;
  evidence.channels = [f.channel({ pubkey: f.peerNode })];
  assert.equal(await operator.apply(row, policy), "waiting");
  evidence.channels = [f.channel({ funding_udt_type_script: null })];
  assert.equal(await operator.apply(row, policy), "waiting");
  evidence.channels = [
    f.channel(),
    f.channel({
      channel_id: finalId,
      enabled: true,
      state: { state_name: "ChannelReady" },
      local_balance: "6",
    }),
  ];
  assert.equal(await operator.apply(row, { ...policy, totalPeerUnits: { [f.need.resource]: "4" } }), "operator-review");
  assert.equal(await operator.apply(row, policy), "opening");
  assert.deepEqual(calls, [10n]);
  await operator.apply(row, policy);
  assert.deepEqual(calls, [10n]);
});

test("a wallet target requests only the missing native incoming amount and passes the operator reserve separately", async (t) => {
  const f = await fixture(t);
  const wanted = { resource: nativeCkb.resource, direction: "receive" as const, amount: "7" };
  const scope: CapacityScope = {
    kind: "wallet",
    id: [wanted.resource, wanted.direction, wanted.amount].join("/"),
  };
  const auth = { ...f.auth, scope, wanted };
  f.remote.channels = [
    f.channel({
      channel_id: finalId,
      funding_udt_type_script: null,
      state: { state_name: "ChannelReady" },
      enabled: true,
      local_balance: "2",
    }),
  ];
  const view = await f.service.inspect(f.actor, auth);
  assert.equal(view.lines[0].shortfall, "5");
  await assert.rejects(
    f.service.inspect(f.actor, { ...auth, wanted: { ...wanted, amount: "9" } }),
    Conflict,
  );
  const signer = new ccc.SignerCkbPrivateKey(new ccc.ClientPublicTestnet(), randomBytes(32));
  const node = signer.publicKey.slice(2);
  f.remote.channels[0].pubkey = node;
  const proof = await signer.signMessageRaw(readClaim(f.actor, node));
  const limits = [
    { resource: nativeCkb.resource, receive: "5", send: "0", reserve: "100", networkFee: "5" },
  ];
  const approvalId = randomUUID();
  const signature = await signer.signMessageRaw(
    capacityClaim(f.actor, node, scope, view.version, limits, approvalId),
  );
  const [row] = await f.service.authorize(f.actor, {
    ...auth,
    node,
    proof,
    limits,
    signature,
    confirm: true,
    version: view.version,
    approvalId,
  });
  await f.service.act(f.actor, "start", { id: row.id, proof, node });
  f.remote.channels.push(
    f.channel({ pubkey: node, funding_udt_type_script: null, remote_balance: "100" }),
  );
  const discovered = await f.service.discover(f.service.get(row.id));
  assert.equal(discovered.state, "peer-review");
  const calls: bigint[] = [];
  const operator = new CapacityOperator(f.service, {
    inspect: async () => ({
      connected: true,
      channels: f.remote.channels,
      hotWalletCkb: 200n,
      reserve: 100n,
    }),
    accept: async (_, n) => {
      calls.push(n);
      return "0x" + "fe".repeat(32);
    },
  });
  const policy: CapacityPolicy = {
    network: "CKB testnet",
    id: "native-target",
    operatorNode: f.peerNode,
    participants: "all-admitted",
    expiresAt: new Date(Date.now() + 60000).toISOString(),
    maxChannels: 1,
    maxPerParticipant: 1,
    maxHotWalletCkb: "200",
    totalCkbExposure: "200",
    totalPeerUnits: { [nativeCkb.resource]: "105" },
  };
  assert.equal(await operator.apply(discovered, policy), "opening");
  assert.deepEqual(calls, [105n]);
});

test("an unknown operator RPC outcome consumes its slot across a restart", async (t) => {
  const f = await fixture(t);
  const row = await f.pending();
  let sent = 0;
  const port = {
    inspect: async () => ({
      connected: true,
      channels: [f.channel()],
      reserve: 1n,
      hotWalletCkb: 2n,
      hotWalletToken: 10n,
    }),
    accept: async () => {
      sent++;
      throw Error("reply lost");
    },
  };
  const policy: CapacityPolicy = {
    network: "CKB testnet",
    id: "one-attempt",
    operatorNode: f.peerNode,
    participants: { nodes: [f.node] },
    expiresAt: new Date(Date.now() + 60000).toISOString(),
    maxChannels: 1,
    maxPerParticipant: 1,
    maxHotWalletCkb: "2",
    totalCkbExposure: "2",
    totalPeerUnits: { [f.need.resource]: "10" },
  };
  await assert.rejects(new CapacityOperator(f.service, port).apply(row, policy), /reply lost/);
  assert.equal(f.service.get(row.id).state, "accepting");
  const replay = new CapacityOperator(f.service, port);
  assert.equal(replay.pending().length, 0);
  await replay.apply(row, policy);
  assert.equal(sent, 1);
});
