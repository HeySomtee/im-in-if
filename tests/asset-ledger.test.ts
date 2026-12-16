import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { Channel } from "@nervosnetwork/fiber-js";
import { assetRegistry, nativeCkb, type FiberAsset } from "../src/payments/assets.ts";
import { assetRows, balanceReader, validPins } from "../src/app/asset-ledger.ts";

const tokens = Array.from({ length: 32 }, (_, i) => ({
  symbol: "TEST" + i, label: "Pilot currency " + i, decimals: 8,
  network: "CKB testnet", source: "https://example.test/tokens",
  typeScript: { code_hash: "0x" + "18".repeat(32), hash_type: "type", args: "0x" + i.toString(16).padStart(8, "0") },
}));
const assets = assetRegistry(tokens.slice(0, 19));

test("wallet registry admits 20–32 exact assets including native CKB and keeps distinct identity checks", () => {
  assert.equal(assets.length, 20);
  assert.equal(assetRegistry(tokens.slice(0, 31)).length, 32);
  assert.throws(() => assetRegistry(tokens), /at most 32/);
  assert.throws(() => assetRegistry([tokens[0], { ...tokens[1], symbol: tokens[0].symbol }]), /unique/);
  assert.throws(() => assetRegistry([tokens[0], { ...tokens[0], symbol: "ANOTHER" }]), /unique/);
});

test("pinning orders visible resources first and never invents a match for missing or invalid pins", () => {
  const ids = assets.map(asset => asset.resource);
  const pins = validPins(["old", 2, ids[3], ids[3], ids[17], ids[8], ids[5]], assets);
  assert.deepEqual(pins, [ids[3], ids[17], ids[8]]);
  assert.deepEqual(validPins("corrupted", assets), []);
  const ledger = assetRows(assets, {}, undefined, [], pins, "", false);
  assert.deepEqual(ledger.slice(0, 4).map(row => row.asset.resource), [ids[3], ids[8], ids[17], ids[0]]);
  assert.equal(assetRows(assets, {}, undefined, [], pins, "  TeSt16 ", false)[0].asset.resource, ids[17]);
  assert.equal(assetRows(assets, {}, undefined, [], pins, "currency 18", false)[0].asset.resource, ids[19]);
  assert.deepEqual(assetRows(assets, {}, undefined, [], pins, "missing", false), []);
});

test("hide zero preserves exact tiny balances, incoming capacity, unavailable reads and unfinished channels", () => {
  const rows = (onChain: string | null | undefined, channels: Channel[] | undefined, pending = false) =>
    assetRows([nativeCkb], { [nativeCkb.resource]: onChain }, channels, pending ? [nativeCkb] : [], [], "", true);
  const channel = (state: string, enabled = true) => ({
    state: { state_name: state }, enabled,
    funding_udt_type_script: null, local_balance: "0x1", remote_balance: "0x2",
    offered_tlc_balance: "0x1", received_tlc_balance: "0x1",
  }) as unknown as Channel;
  assert.equal(rows("0", []).length, 0);
  assert.equal(rows("0.00000000", [channel("Closed")]).length, 0);
  assert.equal(rows("0", undefined).length, 1);
  assert.equal(rows(null, []).length, 1);
  assert.equal(rows(undefined, []).length, 1);
  assert.equal(rows("0.00000001", []).length, 1);
  assert.equal(rows("0", [], true)[0].opening, true);
  assert.equal(rows("0", [channel("NegotiatingFunding")])[0].opening, true);
  assert.equal(rows("0", [channel("ChannelReady", false)])[0].needsReview, true);
  const row = rows("0", [channel("ChannelReady")])[0];
  assert.equal(row.capacity?.incoming, 1n);
  assert.equal(row.capacity?.outgoing, 0n);
});

test("balance polling caps parallel reads, merges refreshes and isolates an unavailable currency", async () => {
  const published = new Map<string, string | null>();
  let running = 0, peak = 0, count = 0;
  const reader = balanceReader(assets, async (asset: FiberAsset) => {
    count++;
    peak = Math.max(peak, ++running);
    await Promise.resolve();
    running--;
    if (asset === assets[9]) throw Error("Indexer unavailable");
    return "9007199254740993.00000001";
  }, (id, value) => published.set(id, value));
  await Promise.all([reader.refresh(), reader.refresh(), reader.refresh()]);
  assert.equal(peak, 3);
  assert.equal(count, 20);
  assert.equal(published.size, 20);
  assert.equal(published.get(assets[9].resource), null);
  assert.equal(published.get(assets[19].resource), "9007199254740993.00000001");
  await reader.refresh();
  assert.equal(count, 40);
});

test("closing a wallet stops queued balance reads and ignores late results", async () => {
  let reads = 0;
  const reader = balanceReader(assets, async () => { reads++; return "12"; }, () => assert.fail("stale data"));
  const refresh = reader.refresh();
  reader.close();
  await refresh;
  await reader.refresh();
  assert.equal(reads, 3);
});
