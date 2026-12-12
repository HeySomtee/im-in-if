import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { WebSocket } from "ws";
import { liveUpdates } from "../src/server/live.ts";

test("live updates reconnect and deliver private refresh signals only to their audience", {timeout: 8000}, async t => {
  const server = createServer(), clients: WebSocket[] = [];
  const live = liveUpdates(server, req => {
    const actor = req.headers.cookie;
    return actor ? {actor, active:() => true} : null;
  }, false);
  server.listen(0, "127.0.0.1"); await once(server,"listening");
  t.after(async () => {
    for (const socket of clients) socket.terminate();
    live.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  const port=server.address();
  assert(port && typeof port !== "string");
  async function connect(actor: string) {
    const socket = new WebSocket("ws://127.0.0.1:" + (port as {port:number}).port + "/api/live",{headers:{cookie:actor}});
    clients.push(socket);
    assert.equal(String((await once(socket,"message"))[0]),"ready");
    return socket;
  }
  const recipient=await connect("recipient"), visitor=await connect("visitor");
  const visitorMessages: string[] = [];
  visitor.on("message",data=>visitorMessages.push(String(data)));
  const delivery=once(recipient,"message");live.notify("personal",new Set(["recipient"]));
  assert.equal(String((await delivery)[0]),"personal");
  const shared=once(visitor,"message");live.notify("trades");await shared;
  assert.deepEqual(visitorMessages,["trades"]);
  const closed=once(recipient,"close");recipient.close();await closed;
  const returning=await connect("recipient");
  const update=once(returning,"message");live.notify("trades");assert.equal(String((await update)[0]),"trades");
});
