import type { IncomingMessage, ServerResponse } from "node:http";
import { open } from "node:fs/promises";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";

// Only these two verified copies on the persistent disk are public. Never serve a
// caller-supplied filename from the directory that holds the application's data.
export const demoMedia: Readonly<Record<string, string>> = {
  "im-in-if.mp4": "dbb9fd6e0e648580b7706514b5fbf9217bc71e47c6c570498abf0c04738da6c0",
  "im-in-if-4k.mp4": "c4240c20f4e2865e4d9a406fee90e6eb182f0000d242f82f4c4cbe0ac90c3b3c",
};
const playerFiles = new Map([
  ["index.html", "text/html; charset=utf-8"],
  ["player.js", "text/javascript; charset=utf-8"],
  ["page.css", "text/css; charset=utf-8"],
  ["im-in-if.vtt", "text/vtt; charset=utf-8"],
  ["testnet-receipts.json", "application/json"],
  ["laptop-trade.jpg", "image/jpeg"],
  ["stills/seek.jpg", "image/jpeg"],
  ["dm-sans-latin-500-normal.woff2", "font/woff2"],
  ["dm-sans-latin-600-normal.woff2", "font/woff2"],
  ["spectral-latin-400-italic.woff2", "font/woff2"],
  ["dm-sans-license.txt", "text/plain; charset=utf-8"],
  ["spectral-license.txt", "text/plain; charset=utf-8"],
]);
for (let n = 1; n <= 11; n++) playerFiles.set("stills/" + String(n).padStart(2, "0") + ".jpg", "image/jpeg");

// One byte range per request. Multi-range and unknown units fall back to a full response.
function byteRange(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (!match) return undefined;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end ? { start, end } : null;
}

export async function serveDemo(
  req: IncomingMessage, res: ServerResponse, pathname: string, playerRoot: string, mediaRoot: string,
) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  if (pathname === "/demo") {
    res.writeHead(308, { Location: "/demo/" }).end();
    return;
  }
  const name = pathname.slice("/demo/".length) || "index.html";
  const digest = Object.hasOwn(demoMedia, name) ? demoMedia[name] : undefined;
  const type = digest ? "video/mp4" : playerFiles.get(name);
  if (!type) {
    res.writeHead(404).end();
    return;
  }
  const path = digest ? join(mediaRoot, digest + ".mp4") : join(playerRoot, name);
  const file = await open(path, "r").catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (!file) {
    res.writeHead(404, { "Cache-Control": "no-store" }).end();
    return;
  }
  try {
    const { size } = await file.stat();
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    const etag = '"' + digest + '"';
    if (digest) {
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("ETag", etag);
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304).end();
        return;
      }
    }
    const range = digest && req.method === "GET" && req.headers.range &&
      (!req.headers["if-range"] || req.headers["if-range"] === etag)
      ? byteRange(req.headers.range, size) : undefined;
    if (range === null) {
      res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
      return;
    }
    if (range) res.setHeader("Content-Range", "bytes " + range.start + "-" + range.end + "/" + size);
    res.writeHead(range ? 206 : 200, {
      "Content-Type": type,
      "Content-Length": range ? range.end - range.start + 1 : size,
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    // Seeking cancels the prior request. Stop reading the disk as soon as the client leaves.
    await pipeline(file.createReadStream(range), res);
  } catch (error) {
    if (!res.headersSent && !res.destroyed) throw error;
    if (!res.destroyed) res.destroy();
  } finally {
    await file.close();
  }
}
