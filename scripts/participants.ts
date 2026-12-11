import { resolve } from "node:path";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Store } from "../src/server/store.ts";
import { Participants } from "../src/server/participants.ts";
const [command, file, count = "5"] = process.argv.slice(2);
if (!["issue", "revoke"].includes(command) || !file) throw Error("Usage: node scripts/participants.ts issue|revoke PRIVATE_FILE [COUNT]");
const database = resolve(process.env.IF_DATA_DIR ?? ".data", "board.db");
if (!existsSync(database)) throw Error("Start the application before issuing invitations.");
const path = resolve(file);
if (command === "issue" && existsSync(path)) throw Error("Use a fresh private output path; existing files are preserved.");
const store = new Store(database);
try {
  const participants = new Participants(store,true);
  if (command === "issue") {
    const issued = participants.issue(Number(count));
    writeFileSync(path,JSON.stringify(issued,null,2),{flag:"wx",mode:0o600});
    console.log(`Saved ${issued.codes.length} one-use invitations to the private output file. Expires ${issued.expires}. Do not commit or record its contents.`);
  } else {
    const data = JSON.parse(readFileSync(path,"utf8"));
    if (!Array.isArray(data.codes) || data.codes.length > 25) throw Error("Invalid invitation file.");
    let revoked = 0;
    for (const code of data.codes) revoked += Number(participants.revoke(code));
    console.log(`Revoked ${revoked} invitations and their associated participant access.`);
  }
} finally { store.db.close(); }
