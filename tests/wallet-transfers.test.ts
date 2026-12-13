import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { ccc } from "@ckb-ccc/ccc";
import { prepare, supported } from "../src/app/wallet-transfers.ts";
import { nativeCkb, tokenAsset } from "../src/payments/assets.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";
const token = tokenAsset({
  symbol: "CWBTC",
  label: "cWBTC",
  network: "CKB testnet",
  decimals: 8,
  typeScript: cwbtcTypeScript,
  source: "https://www.fiber.world",
});

async function fixture() {
  // Only the indexer's collectable cells and fee estimate are substituted.
  // CCC constructs and signs with a fresh, unfunded key. Nothing is broadcast.
  const client = new ccc.ClientPublicTestnet({
    url: "http://127.0.0.1:1",
    fallbacks: [],
  });
  client.getFeeRate = async () => 1000n;
  const payer = new ccc.SignerCkbPrivateKey(client, randomBytes(32)),
    recipient = new ccc.SignerCkbPrivateKey(client, randomBytes(32));
  const lock = (await payer.getRecommendedAddressObj()).script,
    to = await recipient.getRecommendedAddress();
  const type = {
    codeHash: cwbtcTypeScript.code_hash,
    hashType: cwbtcTypeScript.hash_type,
    args: cwbtcTypeScript.args,
  };
  const coin = ccc.Cell.from({
    cellOutput: { capacity: 50000000000n, lock },
    outputData: "0x",
    outPoint: { txHash: "0x" + "11".repeat(32), index: 0 },
  });
  const tokenCell = ccc.Cell.from({
    cellOutput: { capacity: 25000000000n, lock, type },
    outputData: ccc.numLeToBytes(99000n, 16),
    outPoint: { txHash: "0x" + "22".repeat(32), index: 0 },
  });
  payer.findCells = async function* (filter) {
    yield filter.script ? tokenCell : coin;
  };
  return { payer, to, client, type, lock, tokenCell };
}
test("funding or withdrawal signs the exact CKB amount and sweeping preserves every shannon after the fee", async () => {
  const { payer, to } = await fixture();
  const plan = await prepare(payer, to, nativeCkb, "125.5", false);
  assert.equal(plan.amount, 12550000000n);
  assert.equal(plan.tx.outputs[0].capacity, plan.amount);
  assert.ok(plan.fee > 0n);
  assert.equal(
    plan.tx.outputs[1].capacity + plan.amount + plan.fee,
    50000000000n,
  );
  const signed = await payer.signTransaction(plan.tx.clone());
  assert.equal(signed.hash(), plan.tx.hash());
  assert.equal(
    ccc.Transaction.fromBytes(signed.toBytes()).hashFull(),
    signed.hashFull(),
  );
  const all = await prepare(payer, to, nativeCkb, "", true);
  assert.equal(all.tx.outputs.length, 1);
  assert.equal(all.amount + all.fee, 50000000000n);
  await assert.rejects(
    prepare(payer, to, nativeCkb, "0.5", false),
    /receiving address needs at least/,
  );
});
test("cWBTC transfers conserve raw token units and disclose the recipient cell's exact CKB", async () => {
  const { payer, to, type, lock } = await fixture();
  const plan = await prepare(payer, to, token, "0.0002", false);
  assert.equal(plan.amount, 20000n);
  assert.equal(plan.carrier, plan.tx.outputs[0].capacity);
  assert.ok(plan.carrier > 0n);
  assert.equal(plan.tx.getOutputsUdtBalance(type), 99000n);
  assert.equal(ccc.numLeFromBytes(plan.tx.outputsData[0]), 20000n);
  assert.equal(ccc.numLeFromBytes(plan.tx.outputsData[1]), 79000n);
  assert.ok(plan.tx.outputs[1].lock.eq(lock));
  assert.equal(
    (await payer.signTransaction(plan.tx.clone())).hash(),
    plan.tx.hash(),
  );
  assert.equal(
    supported({ ...token, typeScript: { ...cwbtcTypeScript, args: "0x00" } }),
    false,
  );
  await assert.rejects(
    prepare(payer, to, token, "1.000000001", false),
    /decimal places/,
  );
});
