import { assetRegistry } from "../src/payments/assets.ts";
import { peerConfig } from "./personal-peer-config.ts";
import { assertRestoredStore } from "./managed-state.ts";
import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { readFiberConfig } from "../src/payments/service.ts";
import { liveFiber, rpc } from "../src/payments/rpc.ts";
import { hosting } from "../src/server/hosting.ts";

// One disk-owning instance. Never start these identities on two machines.
const children: ChildProcess[] = [];
let stopping = false;
async function stop(code: number) {
  if (stopping) return;
  stopping = true;
  children.forEach(child => { if (child.exitCode === null) child.kill("SIGTERM"); });
  const expired = delay(12_000).then(() => {
    children.forEach(child => { if (child.exitCode === null) child.kill("SIGKILL"); });
  });
  await Promise.race([Promise.all(children.map(child => child.exitCode !== null ? Promise.resolve() : new Promise<void>(done => child.once("exit", () => done())))), expired]);
  process.exit(code);
}
function launch(command: string, args: string[], env: NodeJS.ProcessEnv, log?: string) {
  const fd = log ? openSync(log, "a", 0o600) : null;
  const child = spawn(command, args, { env, stdio: fd === null ? ["ignore", "inherit", "inherit"] : ["ignore", fd, fd] });
  if (fd !== null) closeSync(fd);
  children.push(child);
  child.once("error", () => { console.error("A release process could not start. Inspect private operator logs."); void stop(1); });
  child.once("exit", () => { if (!stopping) { console.error("A release process stopped; shutting down the instance."); void stop(1); } });
}
async function start() {
  hosting(); // Reject unsafe public origin/data configuration before starting nodes.
  if (process.env.IF_MANAGED_FIBER === "1") {
    const config = readFiberConfig(process.env.FIBER_CONFIG ?? "");
    if (!config || !process.env.FIBER_SECRET_KEY_PASSWORD) throw Error("Managed Fiber needs its private configuration and password.");
    const root = resolve(process.env.IF_FIBER_DATA_ROOT ?? "/var/data/fiber");
    const roles = [{id:"shop",rpc:8227,p2p:8228},{id:"recipient",rpc:8237,p2p:8238},{id:"protocol",rpc:8247,p2p:8248}];
    if (config.wallets.length !== roles.length || config.protocolWallet !== "protocol") throw Error("Use the reviewed three-node testnet topology.");
    for (const role of roles) {
      const wallet = config.wallets.find(w => w.id === role.id);
      if (!wallet || wallet.endpoint !== `http://127.0.0.1:${role.rpc}`) throw Error("Managed RPC must stay on the expected loopback port.");
      const base = resolve(root,"nodes",role.id);
      for (const path of ["config.yml","fiber/sk","fiber/store","ckb/key"]) if (!existsSync(resolve(base,path))) throw Error("Restore the stopped node's complete state; never regenerate its identity.");
      assertRestoredStore(base);
      const activeConfig=readFileSync(resolve(base,"config.yml"),"utf8").split(/\r?\n/).filter(line=>!line.trimStart().startsWith("#")).join("\n");
      if (/(^|[\s,{])["']?(listening_addrs|ws_listening_addr)["']?\s*:/m.test(activeConfig)) throw Error("Remove optional additional or WebSocket listeners from managed node configuration.");
    }
    mkdirSync(resolve(root,"logs"), {recursive:true,mode:0o700});
    // Model keys and application session secrets are not needed by Fiber children.
    const nodeEnv: NodeJS.ProcessEnv = {PATH:process.env.PATH,HOME:process.env.HOME,FIBER_SECRET_KEY_PASSWORD:process.env.FIBER_SECRET_KEY_PASSWORD,RUST_LOG:"info"};
    for (const role of roles) {
      const base = resolve(root,"nodes",role.id);
      const edge = role.id === "protocol";
      const configPath = resolve(base, edge ? "personal-peer.generated.yml" : "config.yml");
      if (edge) {
        const source = readFileSync(resolve(base,"config.yml"),"utf8");
        writeFileSync(configPath, peerConfig(source, assetRegistry(config.assets)), { mode:0o600 });
      }
      launch(process.env.FNN_BIN ?? "/opt/fiber/fnn", ["-c",configPath,"-d",base,"--fiber-chain","testnet","--fiber-store-sync-writes","true","--fiber-announce-listening-addr","false","--rpc-listening-addr",`127.0.0.1:${role.rpc}`,"--fiber-listening-addr",`/ip4/127.0.0.1/tcp/${role.p2p}`, ...(edge ? ["--fiber-listening-addrs","/ip4/127.0.0.1/tcp/8258/ws","--fiber-auto-accept-channel-ckb-funding-amount","0"] : [])], nodeEnv, resolve(root,"logs",`${role.id}.log`));
    }
    const deadline = Date.now()+90_000;
    for (const wallet of config.wallets) {
      while (!stopping) {
        try { await liveFiber.check(wallet); break; }
        catch { if (Date.now()>deadline) throw Error("Pinned testnet node readiness timed out."); await delay(500); }
      }
    }
    if (stopping) return;
    for (const [from,to] of [["shop","recipient"],["recipient","protocol"]]) {
      const sender=config.wallets.find(w=>w.id===from)!, recipient=config.wallets.find(w=>w.id===to)!, target=roles.find(r=>r.id===to)!;
      try { await rpc(sender,"connect_peer",[{pubkey:recipient.pubkey,address:`/ip4/127.0.0.1/tcp/${target.p2p}`,save:true}]); }
      catch (error) { if (!/already|connected/i.test((error as Error).message)) throw Error("Could not restore the private peer topology."); }
    }
    console.log("Pinned testnet node identities verified; private peers connected.");
  }
  const webEnv={...process.env}; delete webEnv.FIBER_SECRET_KEY_PASSWORD;
  launch(process.execPath,["src/server/start.ts"],webEnv);
}
process.on("SIGTERM",()=>void stop(0));
process.on("SIGINT",()=>void stop(0));
void start().catch(() => { console.error("Release startup failed. Check private configuration and operator logs."); void stop(1); });
