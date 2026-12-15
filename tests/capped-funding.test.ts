import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { ccc } from "@ckb-ccc/ccc";
import { nativeCkb, tokenAsset } from "../src/payments/assets.ts";
import {
  checkNegotiatedFunding,
  signNegotiatedFunding,
  testnetFundingCode,
  type NegotiatedFunding,
} from "../src/app/capped-channel-funding.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";
import { hotWalletExposure } from "../src/server/capacity-worker.ts";

const unit = 100000000n;
const hex = (n: bigint) => ("0x" + n.toString(16)) as `0x${string}`;
const type = tokenAsset({
  symbol: "CWBTC",
  label: "test cWBTC",
  typeScript: cwbtcTypeScript,
  network: "CKB testnet",
  decimals: 8,
  source: "https://www.fiber.world/",
});
async function environment(tkn = false) {
  const client = new ccc.ClientPublicTestnet({ url: "http://127.0.0.1:1", fallbacks: [] });
  const signer = new ccc.SignerCkbPrivateKey(client, randomBytes(32));
  const owner = (await signer.getRecommendedAddressObj()).script;
  const own = { code_hash: owner.codeHash, hash_type: owner.hashType, args: owner.args };
  const asset = tkn ? type : nativeCkb;
  const tokenAmount = 20n;
  const data = (q: bigint) => ccc.hexFrom(ccc.numLeToBytes(q, 16));
  const point = { tx_hash: ("0x" + "21".repeat(32)) as `0x${string}`, index: "0x0" as const };
  const input = ccc.Cell.from({
    outPoint: { txHash: point.tx_hash, index: 0 },
    cellOutput: {
      capacity: 1000n * unit,
      lock: owner,
      type: tkn
        ? {
            codeHash: cwbtcTypeScript.code_hash,
            hashType: cwbtcTypeScript.hash_type,
            args: cwbtcTypeScript.args,
          }
        : undefined,
    },
    outputData: tkn ? data(tokenAmount) : "0x",
  });
  client.getCell = async () => input;
  const funding = {
    code_hash: testnetFundingCode,
    hash_type: "type",
    args: ("0x" + "ff".repeat(20)) as `0x${string}`,
  } as const;
  const reserve = (tkn ? 245n : 100n) * unit,
    send = tkn ? 10n : 2n * unit,
    fee = 2000n;
  const deposited = reserve + (tkn ? 0n : send);
  const raw: NegotiatedFunding["unsigned_funding_tx"] = {
    version: "0x0",
    cell_deps: [],
    header_deps: [],
    witnesses: [],
    inputs: [{ previous_output: point, since: "0x0" }],
    outputs: [
      { lock: funding, capacity: hex(deposited), type: tkn ? cwbtcTypeScript : undefined },
      {
        lock: own,
        capacity: hex(1000n * unit - deposited - fee),
        type: tkn ? cwbtcTypeScript : undefined,
      },
    ],
    outputs_data: tkn ? [data(send), data(tokenAmount - send)] : ["0x", "0x"],
  };
  return {
    client,
    owner,
    signer,
    asset,
    raw,
    limit: {
      resource: asset.resource,
      send: String(send),
      receive: "0",
      reserve: String(reserve),
      networkFee: String(fee),
    },
  };
}
test("a real disposable deposit key signs only witnesses for a verified native channel", async () => {
  const { raw, client, owner, asset, signer, limit } = await environment();
  await checkNegotiatedFunding(raw, client, owner, asset, limit);
  const signed = await signNegotiatedFunding(raw, signer, owner, asset, limit);
  assert(signed.witnesses[0].length > 130);
  assert.deepEqual({ ...signed, witnesses: [] }, raw);
  await assert.rejects(
    checkNegotiatedFunding(raw, client, owner, asset, { ...limit, networkFee: "1999" }),
    /exceeds/,
  );
  await assert.rejects(
    checkNegotiatedFunding(raw, client, owner, asset, { ...limit, reserve: "1" }),
    /exceeds/,
  );
  const fake = structuredClone(raw);
  fake.outputs[0].lock.code_hash = owner.codeHash;
  await assert.rejects(checkNegotiatedFunding(fake, client, owner, asset, limit), /exceeds/);
  const duplicate = structuredClone(raw);
  duplicate.inputs.push(duplicate.inputs[0]);
  await assert.rejects(checkNegotiatedFunding(duplicate, client, owner, asset, limit), /duplicate/);
});
test("the exact token and token amount must stay within the channel and change outputs", async () => {
  const { raw, client, owner, asset, limit } = await environment(true);
  await checkNegotiatedFunding(raw, client, owner, asset, limit);
  await assert.rejects(checkNegotiatedFunding(raw, client, owner, asset, { ...limit, receive: "10" }), /exceeds/);
  const wrong = structuredClone(raw);
  wrong.outputs[0].type = { ...wrong.outputs[0].type!, args: "0x00" };
  await assert.rejects(checkNegotiatedFunding(wrong, client, owner, asset, limit), /exceeds/);
  const diverted = structuredClone(raw);
  diverted.outputs[1].lock.args = "0x55";
  await assert.rejects(checkNegotiatedFunding(diverted, client, owner, asset, limit), /exceeds/);
  const smaller = structuredClone(raw);
  smaller.outputs_data[0] = ccc.hexFrom(ccc.numLeToBytes(1n, 16));
  await assert.rejects(checkNegotiatedFunding(smaller, client, owner, asset, limit), /exceeds/);
});
test("the operator charges CKB in typed cells against the total wallet exposure", async () => {
  const { client, owner } = await environment(true);
  const cell = await client.getCell(ccc.OutPoint.from({ txHash: "0x" + "00".repeat(32), index: 0 }));
  client.findCellsPaged = async () => ({ cells: [cell!], lastCursor: "0x" });
  assert.equal(await hotWalletExposure(client, owner), 1000n * unit);
});
