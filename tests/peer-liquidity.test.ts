import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parsePilotPolicy, processPilotRequests } from "../scripts/peer-auto-accept.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse, parseDocument } from "yaml";
import { pendingRequests, reviewRequest } from "../scripts/peer-liquidity.ts";
import {
  peerConfig,
  cwbtcCellDep,
  cwbtcTypeScript,
} from "../scripts/personal-peer-config.ts";
import { assetRegistry } from "../src/payments/assets.ts";

const assets = assetRegistry([
  {
    symbol: "CWBTC",
    label: "test cWBTC",
    decimals: 8,
    network: "CKB testnet",
    typeScript: cwbtcTypeScript,
    source: "https://www.fiber.world",
  },
]);
const key = "02" + "ab".repeat(32),
  id = "0x" + "1a".repeat(32);
const treasury = {
  id: "protocol",
  label: "Treasury",
  pubkey: "03" + "cd".repeat(32),
  endpoint: "http://127.0.0.1:8247",
};
const pending = {
  channel_id: id,
  pubkey: key,
  state: { state_name: "NegotiatingFunding", state_flags: "" },
  is_acceptor: true,
  enabled: false,
  channel_outpoint: null,
  funding_udt_type_script: null,
  local_balance: "0x0",
  remote_balance: "0x9502f9000",
};

test("generated peer policy keeps exact token scripts, disables all automatic contributions, and enables route gossip", () => {
  const source = `fiber:
  auto_accept_channel_ckb_funding_amount: 20000000000
  sync_network_graph: false
ckb:
  udt_whitelist:
    - name: Old token
      script:
        code_hash: 0x00000000000000000000000000000001
      auto_accept_amount: 12
`;
  const result = peerConfig(source, assets);
  const data = parse(result),
    raw = parseDocument(result, { schema: "failsafe" }).toJS();
  assert.equal(data.fiber.auto_accept_channel_ckb_funding_amount, 0);
  assert.equal(data.fiber.sync_network_graph, true);
  assert.equal(
    raw.ckb.udt_whitelist[0].script.code_hash,
    "0x00000000000000000000000000000001",
  );
  assert(
    !raw.ckb.udt_whitelist.some((x: object) =>
      Object.hasOwn(x, "auto_accept_amount"),
    ),
  );
  assert.deepEqual(raw.ckb.udt_whitelist[1], {
    name: "cWBTC",
    script: { ...cwbtcTypeScript, args: "^" + cwbtcTypeScript.args + "$" },
    cell_deps: [{ cell_dep: cwbtcCellDep }],
  });
  assert.equal(
    parseDocument(peerConfig(result, assets), { schema: "failsafe" }).toJS().ckb
      .udt_whitelist.length,
    2,
  );
  assert.equal(
    parseDocument(peerConfig(source, assetRegistry()), {
      schema: "failsafe",
    }).toJS().ckb.udt_whitelist.length,
    1,
  );
  assert.throws(() => peerConfig("fiber: {}\nckb: {udt_whitelist: oops}"));
});
test("operator can review only a pending inbound request for the approved peer, asset and amount", () => {
  assert.equal(
    pendingRequests([
      pending,
      { ...pending, is_acceptor: false },
      { ...pending, enabled: true },
      {
        ...pending,
        state: {
          state_name: "NegotiatingFunding",
          state_flags: "OUR_INIT_SENT",
        },
      },
      { ...pending, state: { state_name: "ChannelReady", state_flags: "" } },
    ]).length,
    1,
  );
  const proposal = reviewRequest(
    [pending],
    assets,
    treasury,
    id,
    key,
    "CKB",
    "500",
  );
  assert.equal(proposal.plan.customerChannelBalance, "400");
  assert.equal(proposal.plan.peerContribution, "500");
  assert.equal(proposal.plan.peerContributionBaseUnits, "50000000000");
  assert.notEqual(
    reviewRequest([pending], assets, treasury, id, key, "CKB", "500.1").digest,
    proposal.digest,
  );
  assert.throws(() =>
    reviewRequest([pending], assets, treasury, id, key, "CWBTC", "500"),
  );
  assert.throws(() =>
    reviewRequest(
      [pending],
      assets,
      treasury,
      id,
      "03" + "ab".repeat(32),
      "CKB",
      "500",
    ),
  );
  const token = {
    ...pending,
    funding_udt_type_script: cwbtcTypeScript,
    remote_balance: "0x64",
  };
  assert.equal(
    reviewRequest([token], assets, treasury, id, key, "CWBTC", "0.000005").plan
      .peerContributionBaseUnits,
    "500",
  );
  assert.throws(() =>
    reviewRequest(
      [
        {
          ...token,
          funding_udt_type_script: { ...cwbtcTypeScript, args: "0x1234" },
        },
      ],
      assets,
      treasury,
      id,
      key,
      "CWBTC",
      "10",
    ),
  );
});

test("automatic pilot admits two exact CKB nodes and never resubmits a reserved slot", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "if-peer-pilot-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const seller = "03" + "ef".repeat(32), sellerChannel = "0x" + "2a".repeat(32);
  const body = { network: "CKB testnet", buyer: key, seller, expiresAt: new Date(Date.now() + 60_000).toISOString() };
  const policy = parsePilotPolicy(body);
  assert.throws(() => parsePilotPolicy({ ...body, network: "CKB mainnet" }));
  assert.throws(() => parsePilotPolicy({ ...body, seller: key }));
  assert.throws(() => parsePilotPolicy({ ...body, expiresAt: "2099-01-01T00:00:00Z" }));
  const buyer = pending;
  const recipient = { ...pending, pubkey: seller, channel_id: sellerChannel };
  const calls: string[][] = [];
  const submit = async (args: string[]) => {
    calls.push(args);
    if (args[0] === sellerChannel) throw Error("lost response");
  };
  const ineligible = [
    { ...buyer, remote_balance: "0x1" },
    { ...recipient, funding_udt_type_script: cwbtcTypeScript },
    { ...buyer, pubkey: treasury.pubkey },
  ];
  assert.deepEqual(await processPilotRequests(dir, policy, ineligible, assets, treasury, submit), []);
  const competing = [{ ...buyer, channel_id: "0x" + "3a".repeat(32) }, buyer];
  assert.deepEqual(await processPilotRequests(dir, policy, competing, assets, treasury, submit), []);
  const results = (await Promise.all([
    processPilotRequests(dir, policy, [buyer, recipient], assets, treasury, submit),
    processPilotRequests(dir, policy, [buyer, recipient], assets, treasury, submit),
  ])).flat().sort((a, b) => a.role.localeCompare(b.role));
  assert.deepEqual(results, [{ role: "buyer", state: "submitted" }, { role: "seller", state: "needs-review" }]);
  assert.deepEqual(calls.map(([channel, , asset, amount]) => [channel, asset, amount]).sort(), [
    [id, "CKB", "100"],
    [sellerChannel, "CKB", "101"],
  ]);
  await readFile(join(dir, "peer-auto-accept", "seller.intent.json"));
  const replacement = { ...recipient, channel_id: "0x" + "4a".repeat(32) };
  assert.deepEqual(await processPilotRequests(dir, policy, [replacement], assets, treasury, submit), []);
  assert.equal(calls.length, 2);
});
