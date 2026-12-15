import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { FIBER_VERSION, TESTNET_CHAIN, readPeerRequest, rpc, type Wallet } from "../src/payments/rpc.ts";
import { cwbtcTypeScript } from "../scripts/personal-peer-config.ts";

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

test("recovery requires a connected peer and protects pending or renamed channels of the exact asset", async t => {
  const customer = "02" + "12".repeat(32);
  const wallet = { id: "protocol", label: "Fixture", endpoint: "http://127.0.0.1:8231", pubkey: "03" + "ab".repeat(32) };
  const original = "0x" + "34".repeat(32);
  const final = "0x" + "56".repeat(32);
  const remote = (reference: string, script: typeof cwbtcTypeScript | null, state = "ChannelReady") => ({
    pubkey: customer, channel_id: reference, funding_udt_type_script: script, state: { state_name: state },
  });
  let online = false;
  let pending: ReturnType<typeof remote>[] = [];
  let regular = [remote(final, null)];
  const methods: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: URL, options: RequestInit) => {
    const { method, params } = JSON.parse(String(options.body));
    methods.push(method);
    switch (method) {
      case "node_info": return Response.json({ result: { pubkey: wallet.pubkey, chain_hash: TESTNET_CHAIN, version: FIBER_VERSION } });
      case "list_channels":
        assert.equal(params[0].pubkey, customer);
        assert.equal(params[0].include_closed, undefined);
        return Response.json({ result: { channels: params[0].only_pending ? pending : regular } });
      case "list_peers": return Response.json({ result: { peers: online ? [{ pubkey: "0x" + customer }] : [] } });
      default: throw Error("Unexpected RPC " + method);
    }
  });
  const inspect = () => readPeerRequest(wallet, customer, original, cwbtcTypeScript);
  assert.equal(await inspect(), "offline");
  online = true;
  assert.equal(await inspect(), "missing"); // An existing native channel can coexist with this token.
  assert.equal(await readPeerRequest(wallet, customer, original, null), "present");
  pending = [remote(original, cwbtcTypeScript, "NegotiatingFunding")];
  assert.equal(await inspect(), "present");
  pending = [];
  regular = [remote(final, cwbtcTypeScript)];
  assert.equal(await inspect(), "present");
  regular = [remote(final, cwbtcTypeScript, "Closed")];
  assert.equal(await inspect(), "missing");
  regular = [{ ...remote(final, cwbtcTypeScript), pubkey: wallet.pubkey }];
  assert.equal(await inspect(), "missing");
  assert.deepEqual(methods.slice(0, 4), ["node_info", "list_channels", "list_channels", "list_peers"]);
});
