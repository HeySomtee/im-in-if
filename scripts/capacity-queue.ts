import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { assetRegistry } from "../src/payments/assets.ts";
import { readFiberConfig } from "../src/payments/service.ts";
import { humanUnits } from "../src/market/units.ts";

// This command has no signing keys or mutation path. It can run on a service with an existing board.
const dir = process.env.IF_DATA_DIR;
const config = process.env.FIBER_CONFIG;
if (!dir || !config) throw Error("Use IF_DATA_DIR and FIBER_CONFIG from the private testnet service.");
const fiber = readFiberConfig(config);
if (!fiber) throw Error("The private service Fiber configuration is unavailable.");
const assets = assetRegistry(fiber.assets);
const db = new DatabaseSync(resolve(dir, "board.db"), { readOnly: true });
try {
  const rows = db
    .prepare(
      `SELECT id,node,resource,limits,state,reference,finalId,created FROM capacity_requests
    WHERE state NOT IN ('ready','cancelled') ORDER BY created`,
    )
    .all();
  for (const row of rows) {
    const asset = assets.find((a) => a.resource === row.resource);
    if (!asset) continue;
    const limit = JSON.parse(String(row.limits));
    console.log(
      JSON.stringify({
        request: row.id,
        state: row.state,
        requestedAt: new Date(Number(row.created)).toISOString(),
        node: row.node,
        channel: row.reference || null,
        finalChannel: row.finalId || null,
        asset: asset.symbol,
        resource: asset.resource,
        script: asset.typeScript,
        additionalSending: humanUnits(limit.send, asset.decimals),
        additionalReceiving: humanUnits(limit.receive, asset.decimals),
      }),
    );
  }
  if (!rows.length) console.log("No outstanding capacity requests.");
} finally {
  db.close();
}
