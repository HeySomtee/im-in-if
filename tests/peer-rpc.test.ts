import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { rpc, type Wallet } from "../src/payments/rpc.ts";

test("managed peer startup accepts Fiber's void result without weakening payment response checks", async t => {
  let mode:"success"|"missing"|"error"="success";
  const calls:string[]=[];
  const server=createServer((req,res)=>{let body="";req.on("data",c=>body+=c);req.on("end",()=>{const value=JSON.parse(body);calls.push(value.method);res.setHeader("content-type","application/json");res.end(JSON.stringify({jsonrpc:"2.0",id:1,...(mode==="success"?{result:null}:mode==="error"?{error:{code:-1,message:"Peer connection refused"}}:{})}));});});
  server.listen(0,"127.0.0.1");await once(server,"listening");
  t.after(()=>{server.closeAllConnections();server.close();});
  const wallet:Wallet={id:"fixture",label:"Unfunded fixture",endpoint:`http://127.0.0.1:${(server.address() as {port:number}).port}`,pubkey:"02"+"1".repeat(64),pairingHash:"0".repeat(64)};
  assert.equal(await rpc(wallet,"connect_peer",[{pubkey:"03"+"2".repeat(64),address:"/ip4/127.0.0.1/tcp/8248",save:true}]),null);
  for(const method of ["node_info","get_payment","send_payment","get_invoice"]) await assert.rejects(()=>rpc(wallet,method),/incomplete response/);
  mode="missing";await assert.rejects(()=>rpc(wallet,"connect_peer"),/incomplete response/);
  mode="error";await assert.rejects(()=>rpc(wallet,"connect_peer"),/Peer connection refused/);
  assert(calls.includes("connect_peer"));
});
