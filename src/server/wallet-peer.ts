import { request, type IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

/** An authenticated WebSocket upgrade to one fixed Fiber P2P port. RPC is separate. */
export function walletPeerUpgrade(
  session: (
    req: IncomingMessage,
  ) => { actor: string; active: () => boolean } | null,
) {
  const active = new Map<string, Set<Duplex>>();
  return (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const connection = session(req);
    const key = req.headers["sec-websocket-key"];
    if (
      !connection ||
      typeof key !== "string" ||
      !/^[A-Za-z0-9+/]{22}==$/.test(key) ||
      req.headers["sec-websocket-version"] !== "13" ||
      req.headers.upgrade?.toLowerCase() !== "websocket" ||
      (active.get(connection.actor)?.size ?? 0) >= 2 ||
      active.size >= 32
    ) {
      socket.destroy();
      return;
    }
    const slots = active.get(connection.actor) ?? new Set<Duplex>();
    slots.add(socket);
    active.set(connection.actor, slots);
    const upstream = request({
      host: "127.0.0.1",
      port: 8258,
      method: "GET",
      path: "/",
      headers: {
        Host: "127.0.0.1:8258",
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Version": "13",
        "Sec-WebSocket-Key": key,
        ...(req.headers["sec-websocket-protocol"]
          ? { "Sec-WebSocket-Protocol": req.headers["sec-websocket-protocol"] }
          : {}),
      },
    });
    const deadline = setTimeout(() => upstream.destroy(), 6000).unref();
    const heartbeat = setInterval(() => {
      if (!connection.active()) socket.destroy();
    }, 20000).unref();
    function cleanup() {
      clearTimeout(deadline);
      clearInterval(heartbeat);
      upstream.destroy();
      slots.delete(socket);
      if (!slots.size) active.delete(connection!.actor);
    }
    socket.once("error", () => socket.destroy());
    socket.once("close", cleanup);
    upstream.on("error", () => socket.destroy());
    upstream.on("response", (r) => {
      r.resume();
      socket.destroy();
    });
    upstream.once("upgrade", (response, peer, buffer) => {
      clearTimeout(deadline);
      if (socket.destroyed || response.statusCode !== 101) {
        peer.destroy();
        socket.destroy();
        return;
      }
      const accept = response.headers["sec-websocket-accept"];
      if (!accept) {
        peer.destroy();
        socket.destroy();
        return;
      }
      let upgrade =
        "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " +
        accept +
        "\r\n";
      const protocol = response.headers["sec-websocket-protocol"];
      if (protocol) upgrade += "Sec-WebSocket-Protocol: " + protocol + "\r\n";
      socket.write(upgrade + "\r\n");
      if (buffer.length) socket.write(buffer);
      if (head.length) peer.write(head);
      peer.once("error", () => socket.destroy());
      peer.once("close", () => socket.destroy());
      socket.once("close", () => peer.destroy());
      socket.pipe(peer).pipe(socket);
    });
    upstream.end();
  };
}
