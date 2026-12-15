import assert from "node:assert/strict";
import { test } from "node:test";
import { ccc } from "@ckb-ccc/ccc";
import { nativeCkb, tokenAsset } from "../src/payments/assets.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";
import { assertWalletAsset, channelReserve, checkChannelFunding, ckbScript, readOnchainBalance } from "../src/app/wallet-asset-balance.ts";

const token = tokenAsset({
  symbol: "CWBTC", label: "test cWBTC", decimals: 8, network: "CKB testnet",
  typeScript: cwbtcTypeScript, source: "https://www.fiber.world/docs/build/cwbtc-payment",
});
const type = ckbScript(cwbtcTypeScript);
const lock = ccc.Script.from({ codeHash: "0x" + "31".repeat(32), hashType: "type", args: "0x" + "99".repeat(20) });
const shannons = 100_000_000n;

function localClient() {
  return new ccc.ClientPublicTestnet({ url:"http://127.0.0.1:1", fallbacks:[] });
}

function cell(index: number, amount: bigint, options: {lock?: ccc.Script; type?: ccc.Script; data?: string} = {}) {
  return ccc.Cell.from({
    outPoint: { txHash: "0x" + "11".repeat(32), index },
    cellOutput: { lock: options.lock ?? lock, type: options.type ?? type, capacity: 250n * shannons },
    outputData: options.data ?? ccc.numLeToBytes(amount, 16),
  });
}

test("the spendable CKB view still uses the original funding lock and native decimals", async () => {
  const client = localClient();
  client.getBalance = async locks => {
    assert.deepEqual(locks,[lock]);
    return 19_003_999_876n;
  };
  client.findCellsPagedNoCache = async () => assert.fail("Native CKB should not query token cells");
  assert.equal(await readOnchainBalance(client, lock),"190.03999876");
  assert.equal(await readOnchainBalance(client, lock, nativeCkb),"190.03999876");
});

test("confirmed token cells on every page sum exact u128 balances and ignore extension bytes, other locks and similar type scripts", async () => {
  const client = localClient();
  const otherType = ccc.Script.from({ ...type, args: type.args + "00" });
  const otherLock = ccc.Script.from({ ...lock, args: lock.args + "00" });
  const large = 2n ** 100n;
  const cursors: (string | undefined)[] = [];
  client.getBalance = async () => assert.fail("Token reads cannot count cell CKB as tokens.");
  client.findCellsPagedNoCache = async (query, order, limit, after) => {
    assert(ccc.Script.from(query.script).eq(lock));
    assert(ccc.Script.from(query.filter!.script!).eq(type));
    assert.equal(query.scriptSearchMode, "exact");
    assert.equal(query.scriptType, "lock");
    assert.equal(query.withData, true);
    assert.equal(order, "asc");
    cursors.push(after);
    if (after === undefined) {
      const cells = Array.from({ length: Number(limit) }, (_, i) => cell(i, 1n));
      cells[0] = cell(0, large, {data: ccc.hexFrom(ccc.numLeToBytes(large,16)) + "deadbeef"});
      cells[1] = cell(1, 50n, {type: otherType});
      cells[2] = cell(2, 50n, {lock: otherLock});
      return { cells, lastCursor: "page-2" };
    }
    assert.equal(after, "page-2");
    return { cells: [cell(100, 3n)], lastCursor: "end" };
  };
  // 97 one-unit cells on page one, plus three more base units on page two.
  assert.equal(await readOnchainBalance(client,lock,token), "12676506002282294014967.03205476");
  assert.deepEqual(cursors,[undefined,"page-2"]);
});

test("a successful empty scan returns zero; invalid cell data, a page error or a cycling cursor reject the balance", async () => {
  const client = localClient();
  client.findCellsPaged = async () => ({cells:[],lastCursor:""});
  assert.equal(await readOnchainBalance(client,lock,token),"0");
  client.findCellsPaged = async () => ({cells:[cell(0,0n,{data:"0x1234"})],lastCursor:""});
  await assert.rejects(() => readOnchainBalance(client,lock,token), /unreadable/i);

  const page = Array.from({length:100}, (_,i) => cell(i,1n));
  client.findCellsPaged = async (_query,_order,_limit,after) => {
    if (after) throw Error("Indexer temporarily unavailable");
    return { cells:page, lastCursor:"repeated" };
  };
  await assert.rejects(() => readOnchainBalance(client,lock,token), /unavailable/);
  client.findCellsPaged = async () => ({ cells:page, lastCursor:"repeated" });
  await assert.rejects(() => readOnchainBalance(client,lock,token), /finish reading/);
});

test("zero tokens are accepted only for explicit receiving-only UDT funding with on-chain CKB for that return address", async () => {
  const client = localClient();
  let available = 500n * shannons;
  client.getBalance = async () => available;
  client.findCellsPaged = async () => assert.fail("A zero-token opener does not need token inputs.");
  assert.equal(channelReserve(lock),100n * shannons);
  assert.equal(channelReserve(lock,cwbtcTypeScript),185n * shannons);
  const longer = ccc.Script.from({...lock, args:"0x"+"42".repeat(60)});
  assert.equal(channelReserve(longer,cwbtcTypeScript),187n * shannons);
  await checkChannelFunding(client,lock,lock,token,0n,true);
  await assert.rejects(() => checkChannelFunding(client,lock,lock,token,0n),/positive/i);
  await assert.rejects(() => checkChannelFunding(client,lock,lock,token,1n,true),/zero tokens/i);
  await assert.rejects(() => checkChannelFunding(client,lock,lock,nativeCkb,0n,true),/token channel/i);
  available = 185n * shannons;
  await assert.rejects(() => checkChannelFunding(client,lock,lock,token,0n,true),/185 CKB/i);
  await assert.rejects(() => checkChannelFunding(client,lock,longer,token,0n,true),/187 CKB/i);
});

test("ordinary openings keep the amount positive and verify the CKB reserve or funded token amount", async () => {
  const client = localClient();
  client.getBalance = async () => 500n * shannons;
  client.findCellsPaged = async () => ({ cells:[cell(0,3n), cell(1,4n)], lastCursor:"" });
  await checkChannelFunding(client,lock,lock,token,7n);
  await assert.rejects(() => checkChannelFunding(client,lock,lock,token,8n), /exact testnet token/i);
  await assert.rejects(() => checkChannelFunding(client,lock,lock,token,-1n), /positive/i);
  await assert.rejects(() => checkChannelFunding(client,lock,lock,nativeCkb,20n*shannons), /at least 100 CKB/i);
  await assert.rejects(() => checkChannelFunding(client,lock,lock,nativeCkb,500n*shannons), /fee/i);
  await checkChannelFunding(client,lock,lock,nativeCkb,400n*shannons);
  assertWalletAsset(token,[nativeCkb,token]);
  assert.throws(() => assertWalletAsset({...token,typeScript:{...cwbtcTypeScript,args:"0x00"}},[token]),/selected testnet asset/i);
});
