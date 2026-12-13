import type { Server, IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocket, WebSocketServer } from "ws";

export function liveUpdates(server: Server, session: (req: IncomingMessage) => { actor: string; active: () => boolean } | null, development: boolean, peer?: (req: IncomingMessage, socket: Duplex, head: Buffer) => void) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256, perMessageDeflate: false });
  const clients = new Map<WebSocket, { actor: string; active: () => boolean; alive: boolean }>();
  server.on("upgrade", (req, socket, head) => {
    if (req.url === "/" && peer) { try { peer(req,socket,head); } catch { socket.destroy(); } return; }
    if (req.url !== "/api/live") { if (!development) socket.destroy(); return; }
    let identity;
    try { identity = session(req); } catch { /* Reject without creating a session. */ }
    if (!identity || clients.size >= 512 || [...clients.values()].filter(c => c.actor === identity.actor).length >= 12) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    const connection = { ...identity, alive: true };
    wss.handleUpgrade(req, socket, head, ws => {
      clients.set(ws, connection);
      ws.on("pong", () => { connection.alive = true; });
      ws.on("message", () => ws.close(1008, "Updates are read only"));
      ws.on("error", () => ws.terminate());
      ws.on("close", () => clients.delete(ws));
      ws.send("ready");
    });
  });
  const heartbeat = setInterval(() => {
    for (const [ws, client] of clients) {
      if (!client.alive || !client.active()) { ws.terminate(); continue; }
      client.alive = false;
      ws.ping();
    }
  }, 25_000).unref();
  return {
    notify(topic: "trades" | "inbox" | "personal", actors?: ReadonlySet<string>) {
      for (const [ws, client] of clients) {
        if (actors && !actors.has(client.actor)) continue;
        if (!client.active()) { ws.close(1008, "Session ended"); continue; }
        if (ws.readyState === WebSocket.OPEN) ws.send(topic);
      }
    },
    close() {
      clearInterval(heartbeat);
      for (const ws of clients.keys()) ws.close(1001, "Reconnecting");
      wss.close();
    },
  };
}
