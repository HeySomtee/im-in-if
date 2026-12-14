import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { request, type IncomingHttpHeaders } from "node:http";
import { createServer } from "node:net";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { Store } from "../src/server/store.ts";
import { Participants } from "../src/server/participants.ts";

test("hosted HTTP boundary, participant recovery and consistent backup",{timeout:60000},async()=>{
 const data=await mkdtemp(join(tmpdir(),"im-in-if-hosted-"));
 const reservation=createServer();reservation.listen(0,"127.0.0.1");await once(reservation,"listening");
 const port=(reservation.address() as {port:number}).port;await new Promise<void>(r=>reservation.close(()=>r()));
 const origin="https://release.example";
 const env={...process.env,PORT:String(port),IF_PUBLIC_ORIGIN:origin,IF_BIND_ADDRESS:"127.0.0.1",IF_DATA_DIR:data,FIBER_CONFIG:join(data,"missing.json"),OPENAI_API_KEY:"",ANTHROPIC_API_KEY:"",MARKET_DATA_PRIMARY_API_KEY:""};
 const fixedClock = new URL("./fixtures/fixed-wall-clock.mjs", import.meta.url);
 const child=spawn(process.execPath,["--import",fixedClock.href,"src/server/start.ts"],{env,windowsHide:true,stdio:["ignore","pipe","pipe"]});
 const stopped=once(child,"close");
 const call=(path:string, options:{method?:string;cookie?:string;host?:string;origin?:string;forwarded?:string;body?:unknown}={})=>new Promise<{status:number;headers:IncomingHttpHeaders;body:any}>((resolve,reject)=>{
   const body=options.body===undefined?undefined:JSON.stringify(options.body);
   const req=request({hostname:"127.0.0.1",port,path,method:options.method??(body?"POST":"GET"),headers:{Host:options.host??"release.example",...(options.cookie?{Cookie:options.cookie}:{}),...(options.origin?{Origin:options.origin}:{}),...(options.forwarded?{"X-Forwarded-Host":options.forwarded}:{}),...(body?{"Content-Type":"application/json","Content-Length":Buffer.byteLength(body)}:{})}},res=>{
    let value="";res.on("data",chunk=>value+=chunk);res.on("end",()=>{resolve({status:res.statusCode!,headers:res.headers,body:JSON.parse(value)})});
   });req.on("error",reject);req.end(body);
 });
 let store: Store|undefined;
 try {
  await new Promise<void>((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error("Startup timeout")),30000);
    child.stdout!.on("data",chunk=>{if(String(chunk).includes(origin)){clearTimeout(timeout);resolve();}});
    child.once("exit",()=>{clearTimeout(timeout);reject(Error("Unexpected startup exit"));});
  });
  store=new Store(join(data,"board.db"));
  const count=()=>Number(store!.db.prepare("SELECT count(*) AS n FROM account_sessions").get()!.n);
  assert.equal((await call("/healthz",{host:"internal-render"})).status,200);assert.equal(count(),0);
  assert.equal((await call("/api/session",{host:"evil.example",forwarded:"release.example"})).status,403);assert.equal(count(),0);
  assert.equal((await call("/api/session/start",{body:{confirm:true},origin:"https://evil.example"})).status,403);assert.equal(count(),0);
  const session=await call("/api/session");assert.equal(session.status,200);
  assert.match(session.headers["set-cookie"]![0],/; Secure$/);assert.equal(session.body.participation.admitted,false);
  assert.match(String(session.headers["content-security-policy"]),/frame-ancestors 'none'/);
  const cookie=session.headers["set-cookie"]![0].split(";")[0];
  assert.equal((await call("/api/rooms",{cookie,origin,body:{name:"Hosted room"}})).status,403);
  assert.equal((await call("/api/ai/draft",{cookie,origin,body:{}})).status,403);
  assert.equal((await call("/api/fiber/pay",{cookie,origin,body:{}})).status,403);
  const account=await call("/api/account",{cookie});
  const challenge=await call("/api/account/wallet/challenge",{cookie,origin,forwarded:"evil.example",body:{mode:"link"}});
  assert.equal(challenge.status,200);assert.match(challenge.body.message,/Origin: https:\/\/release\.example/);assert.doesNotMatch(challenge.body.message,/evil/);
  const invitations=new Participants(store,true),issued=invitations.issue(1);
  assert.equal((await call("/api/participants/claim",{cookie,origin,body:{code:issued.codes[0]}})).status,200);
  assert.equal((await call("/api/participants/claim",{cookie,origin,body:{code:issued.codes[0]}})).status,200);
  const room=await call("/api/rooms",{cookie,origin,body:{name:"Hosted participant room",requestId:crypto.randomUUID()}});assert.equal(room.status,201);
  assert.equal((await call("/api/account/recovery",{cookie,origin,body:{key:"a".repeat(64),revision:account.body.revision,confirm:true}})).status,200);
  const guest=await call("/api/session"),guestCookie=guest.headers["set-cookie"]![0].split(";")[0];
  const recovered=await call("/api/account/restore",{cookie:guestCookie,origin,body:{key:"a".repeat(64),confirm:true}});assert.equal(recovered.status,200);
  const recoveredCookie=recovered.headers["set-cookie"]![0].split(";")[0];
  assert.equal((await call("/api/account",{cookie:recoveredCookie})).body.participation.admitted,true);
  invitations.revoke(issued.codes[0]);
  assert.equal((await call("/api/rooms",{cookie:recoveredCookie,origin,body:{name:"Revoked",requestId:crypto.randomUUID()}})).status,403);
  execFileSync(process.execPath,["scripts/backup.ts",join(data,"private-backup.db")],{env,windowsHide:true,stdio:"pipe"});
  const restored=new Store(join(data,"private-backup.db"));try {assert(restored.listRooms({}).items.some(r=>r.name==="Hosted participant room"));assert.equal(new Participants(restored,true).status(session.body.actor).admitted,false);}finally{restored.db.close();}
  let rotatingCookie=recoveredCookie;const beforeRotations=count();let rejected=false;
  for(let i=0;i<65;i++) {
    const result=await call("/api/account/signout",{cookie:rotatingCookie,origin,body:{confirm:true}});
    if(result.status===429){rejected=true;break;}
    assert.equal(result.status,200);rotatingCookie=result.headers["set-cookie"]![0].split(";")[0];
  }
  assert(rejected,"Sign-out must share the session creation budget");assert(count()-beforeRotations<=60);
  const before=count();
  for(let i=0;i<65;i++) await call("/api/session",{cookie:"if_session="+i.toString(16).padStart(64,"0")});
  assert(count()-before<=60);assert.equal((await call("/api/session")).status,429);
 } finally {store?.db.close();child.kill();await stopped;await rm(data,{recursive:true,force:true});}
});
