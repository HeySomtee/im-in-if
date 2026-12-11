import { isAbsolute } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Denied } from "./store.ts";

export class TooManyRequests extends Error {}
export function hosting(env: NodeJS.ProcessEnv = process.env) {
  const port = Number(env.PORT ?? 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("PORT must be a valid port.");
  const configured = env.IF_PUBLIC_ORIGIN || (env.RENDER_EXTERNAL_HOSTNAME ? `https://${env.RENDER_EXTERNAL_HOSTNAME}` : "");
  let publicOrigin = "";
  if (configured) {
    const url = new URL(configured);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/") throw Error("IF_PUBLIC_ORIGIN must be an HTTPS origin without a path.");
    publicOrigin = url.origin;
  }
  const hosted = !!publicOrigin;
  if (hosted && (!env.IF_DATA_DIR || !isAbsolute(env.IF_DATA_DIR))) throw Error("Hosted mode requires an absolute persistent IF_DATA_DIR.");
  if (env.NODE_ENV === "production" && !hosted) throw Error("Production requires IF_PUBLIC_ORIGIN or RENDER_EXTERNAL_HOSTNAME.");
  const bind = env.IF_BIND_ADDRESS ?? (hosted ? "0.0.0.0" : "127.0.0.1");
  if (!["127.0.0.1", "0.0.0.0", "::1"].includes(bind) || (!hosted && bind === "0.0.0.0")) throw Error("A public bind requires a configured HTTPS origin.");
  const localHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  return {
    port, bind, hosted, publicOrigin,
    origin(req: IncomingMessage) {
      const host = req.headers.host ?? "";
      if (hosted) {
        if (host !== new URL(publicOrigin).host) throw new Denied("Use the configured application address.");
        return publicOrigin;
      }
      if (!localHosts.has(host)) throw new Denied("Use the local board address.");
      return `http://${host}`;
    },
    mutation(req: IncomingMessage, origin: string) {
      if ((hosted || req.headers.origin) && req.headers.origin !== origin) throw new Denied("Open this app in its own tab before continuing.");
      if (req.headers["sec-fetch-site"] === "cross-site") throw new Denied("Foreign origin.");
    },
    cookie(token: string) {
      if (!/^[a-f0-9]{64}$/.test(token)) throw Error("Invalid session token.");
      return `if_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${hosted ? "; Secure" : ""}`;
    },
    headers(res: ServerResponse) {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
      if (hosted) {
        res.setHeader("Strict-Transport-Security", "max-age=31536000");
        // CCC wallets use injected providers and cross-origin RPC. Scripts/styles stay local.
        res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https:; connect-src 'self' https: wss:; frame-src https://app.joy.id https://testnet.joyid.dev; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'");
      }
    },
  };
}

// Global ceilings work behind a proxy without trusting spoofable forwarding headers.
// This is a single-instance testnet release, not an internet-scale rate limiter.
export class RequestBudget {
  private counters = new Map<string, { window: number; count: number }>();
  private now: () => number;
  constructor(now = Date.now) { this.now = now; }
  take(kind: "read" | "write" | "session") {
    const limits = { read: 2400, write: 300, session: 60 };
    const window = Math.floor(this.now() / 60_000);
    const old = this.counters.get(kind);
    const next = old?.window === window ? old : { window, count: 0 };
    this.counters.set(kind, next);
    if (++next.count > limits[kind]) throw new TooManyRequests("This demo is busy. Wait a minute and retry.");
  }
}
