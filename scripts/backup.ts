import { DatabaseSync, backup } from "node:sqlite";
import { resolve } from "node:path";
import { existsSync, chmodSync, openSync, closeSync } from "node:fs";
const requested = process.argv[2];
if (!requested) throw Error("Supply a fresh private backup file path.");
const source = resolve(process.env.IF_DATA_DIR ?? ".data","board.db");
const destination = resolve(requested);
if (source === destination || existsSync(destination)) throw Error("The destination must be a new file.");
const db = new DatabaseSync(source,{readOnly:true});
try {
  closeSync(openSync(destination,"wx",0o600));
  await backup(db,destination);
  chmodSync(destination,0o600);
  const check = new DatabaseSync(destination,{readOnly:true});
  try { if (check.prepare("PRAGMA quick_check").get()?.quick_check !== "ok") throw Error("Backup verification failed."); }
  finally { check.close(); }
  console.log("Verified a consistent SQLite backup. Keep it private and back up Fiber stores separately.");
} finally { db.close(); }
