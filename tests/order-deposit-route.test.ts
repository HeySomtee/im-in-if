import test from "node:test";
import assert from "node:assert/strict";
import type { Fiber, HexString, SendPaymentCommandParams } from "@nervosnetwork/fiber-js";
import { OrderDepositRouteUnavailable, prepareDepositPayment } from "../src/app/order-deposit-route.ts";

const original = { invoice:"signed-original", hash:("0x" + "11".repeat(32)) as HexString };
const hop = { pubkey:"02" + "ab".repeat(32), channel_outpoint:("0x" + "bb".repeat(36)) as HexString,
  fee_rate:"0x0" as const, tlc_expiry_delta:"0x927c00" as const };
function simulation(result: (params:SendPaymentCommandParams) => object) {
  const requests: SendPaymentCommandParams[] = [];
  const sendPayment = async (params:SendPaymentCommandParams) => {
    requests.push(params);
    assert.equal(params.dry_run,true);
    assert.equal(params.invoice,original.invoice);
    assert.equal(params.max_fee_amount,"0x0");
    assert.equal(params.max_parts,"0x1");
    return { payment_hash:original.hash, status:"Created", fee:"0x0", ...result(params) };
  };
  return { node: { sendPayment:sendPayment as Fiber["sendPayment"] }, requests };
}
const missed = () => { throw Error("Build payment route error: PathFind error: no path found"); };
test("native route is first and legacy invoices retain their original native behavior", async () => {
  for (const enabled of [false,true]) {
    const {node,requests}=simulation(()=>({}));
    const approved=await prepareDepositPayment(node,original,enabled,()=>{throw Error("Unexpected hint request");});
    assert.equal(requests.length,1);
    assert.equal(approved.invoice, original.invoice);
    assert.equal(approved.hop_hints,undefined);
    assert.equal(approved.dry_run,undefined);
  }
  await assert.rejects(prepareDepositPayment(simulation(missed).node,original,false,()=>{throw Error("Queried an unsigned hint");}),OrderDepositRouteUnavailable);
});
test("the original hash and zero fee are verified through the authenticated fallback", async () => {
  const {node,requests}=simulation(p=>p.hop_hints?{}:missed());
  const approved=await prepareDepositPayment(node,original,true,async()=>hop);
  assert.equal(requests.length,2);
  assert.deepEqual(approved.hop_hints,[hop]);
  assert.equal(approved.dry_run,undefined);
  for(const invalid of [{fee:"0x1"},{payment_hash:"0x"+"99".repeat(32)}]) {
    const withBadResponse=simulation(p=>p.hop_hints?invalid:missed());
    await assert.rejects(prepareDepositPayment(withBadResponse.node,original,true,async()=>hop));
  }
});
test("ambiguous transport, missing/unverified hints, or non-routing errors never authorize submission", async () => {
  await assert.rejects(prepareDepositPayment(simulation(()=>{throw Error("Network timeout");}).node,original,true,()=>{throw Error("Unexpected hint request");}),/Network timeout/);
  await assert.rejects(prepareDepositPayment(simulation(missed).node,original,true,async()=>null),OrderDepositRouteUnavailable);
  const f=simulation(missed);
  await assert.rejects(prepareDepositPayment(f.node,original,true,async()=>({...hop,channel_outpoint:"0x42"})),OrderDepositRouteUnavailable);
  assert.equal(f.requests.length,1);
});
