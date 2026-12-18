import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { serveDemo, demoMedia } from "../src/server/demo.ts";

test("public demo player and video delivery", { timeout: 15000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), "im-in-if-demo-"));
  const player = join(root, "player"), media = join(root, "media");
  const movie = Buffer.from([0, 255, 1, 2, 3, 128, 4, 5, 6, 7]);
  const ultra = Buffer.from("separate 4k fixture");
  const server = createServer((req, res) => {
    // Preserve the raw path so URL normalization cannot hide traversal cases from the handler.
    const pathname = req.url!.split("?")[0];
    serveDemo(req, res, pathname, player, media).catch(error => res.destroy(error));
  });
  t.after(async () => {
    if (server.listening) await new Promise<void>(resolve => server.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  });
  await Promise.all([mkdir(join(player, "stills"), { recursive: true }), mkdir(media)]);
  const hd = demoMedia["im-in-if.mp4"], uhd = demoMedia["im-in-if-4k.mp4"];
  for (const digest of [hd, uhd]) assert.match(digest, /^[0-9a-f]{64}$/);
  assert.notEqual(hd, uhd);
  await Promise.all([
    writeFile(join(player, "index.html"), "<title>Demo</title>"),
    writeFile(join(player, "page.css"), "video { width: 100% }"),
    writeFile(join(player, "im-in-if.vtt"), "WEBVTT\n\n"),
    writeFile(join(player, "testnet-receipts.json"), "[]"),
    writeFile(join(player, "stills", "01.jpg"), "poster"),
    writeFile(join(player, "private.txt"), "unlisted"),
    writeFile(join(root, "private.txt"), "outside"),
    writeFile(join(media, hd + ".mp4"), movie),
    writeFile(join(media, uhd + ".mp4"), ultra),
  ]);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const { port } = address;
  const video = "/demo/im-in-if.mp4";
  function read(path: string, headers: Record<string, string> = {}, method = "GET") {
    return new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port, path, headers, method, agent: false }, res => {
        const chunks: Buffer[] = [];
        res.on("data", chunk => chunks.push(chunk));
        res.on("error", reject);
        res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      req.on("error", reject);
      req.end();
    });
  }

  await t.test("redirects to the player directory and serves only published assets", async () => {
    const redirect = await read("/demo");
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.location, "/demo/");
    const page = await read("/demo/");
    assert.equal(page.status, 200);
    assert.match(page.headers["content-type"]!, /^text\/html\b/);
    assert.equal(page.body.toString(), "<title>Demo</title>");
    const css = await read("/demo/page.css");
    assert.equal(css.status, 200);
    assert.match(css.headers["content-type"]!, /^text\/css\b/);
    assert.equal(css.body.toString(), "video { width: 100% }");
    for (const [name, type] of [["im-in-if.vtt", "text/vtt"], ["testnet-receipts.json", "application/json"],
      ["stills/01.jpg", "image/jpeg"]]) {
      const asset = await read("/demo/" + name);
      assert.equal(asset.status, 200, name);
      assert.equal(asset.headers["content-type"]?.split(";")[0], type, name);
    }
    for (const name of ["missing", "private.txt", "../private.txt", "%2e%2e%2fprivate.txt",
      "..%5cprivate.txt", "inner/index.html", hd + ".mp4", "constructor", "__proto__"]) {
      assert.equal((await read("/demo/" + name)).status, 404, name);
    }
    const missing = await read("/demo/stills/02.jpg");
    assert.equal(missing.status, 404);
    assert.equal(missing.headers["cache-control"], "no-store");
    const post = await read(video, {}, "POST");
    assert.equal(post.status, 405);
    assert.deepEqual(post.headers.allow?.split(/,\s*/).sort(), ["GET", "HEAD"]);
  });

  await t.test("uses the right file for each rendition and serves metadata without a HEAD body", async () => {
    for (const [path, expected] of [[video, movie], ["/demo/im-in-if-4k.mp4", ultra]] as const) {
      const full = await read(path), head = await read(path, {}, "HEAD");
      for (const reply of [full, head]) {
        assert.equal(reply.status, 200);
        assert.equal(reply.headers["content-type"], "video/mp4");
        assert.equal(reply.headers["accept-ranges"], "bytes");
        assert.equal(reply.headers["content-length"], String(expected.length));
      }
      assert.deepEqual(full.body, expected);
      assert.equal(head.body.length, 0);
      assert.ok(full.headers.etag);
      assert.equal(head.headers.etag, full.headers.etag);
    }
  });

  await t.test("serves inclusive, open-ended, suffix and clamped byte ranges exactly", async () => {
    for (const [range, first, last] of [["0-0", 0, 0], ["2-5", 2, 5], ["5-", 5, 9],
      ["-3", 7, 9], ["8-999", 8, 9]] as const) {
      const reply = await read(video, { range: "bytes=" + range });
      assert.equal(reply.status, 206, range);
      assert.equal(reply.headers["content-range"], `bytes ${first}-${last}/${movie.length}`);
      assert.equal(reply.headers["content-length"], String(last - first + 1));
      assert.deepEqual(reply.body, movie.subarray(first, last + 1));
    }
    for (const range of ["10-", "7-2", "-0"]) {
      const reply = await read(video, { range: "bytes=" + range });
      assert.equal(reply.status, 416, range);
      assert.equal(reply.headers["content-range"], `bytes */${movie.length}`);
    }
    const multiple = await read(video, { range: "bytes=0-1,4-5" });
    assert.equal(multiple.status, 200);
    assert.deepEqual(multiple.body, movie);
  });

  await t.test("honors If-Range only for the matching video revision", async () => {
    const current = (await read(video, {}, "HEAD")).headers.etag;
    assert.ok(current);
    const cached = await read(video, { "if-none-match": current });
    assert.equal(cached.status, 304);
    assert.equal(cached.body.length, 0);
    const match = await read(video, { range: "bytes=2-4", "if-range": current });
    assert.equal(match.status, 206);
    assert.deepEqual(match.body, movie.subarray(2, 5));
    const stale = await read(video, { range: "bytes=2-4", "if-range": '"old-cut"' });
    assert.equal(stale.status, 200);
    assert.equal(stale.headers["content-range"], undefined);
    assert.deepEqual(stale.body, movie);
  });
});
