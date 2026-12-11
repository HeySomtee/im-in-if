import { createHash, randomBytes } from "node:crypto";
import type { Store } from "./store.ts";
import { Denied, Conflict } from "./store.ts";
import { InputError } from "../matching/model.ts";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export type ParticipantStatus = { required: boolean; admitted: boolean };
export class Participants {
  private store: Store;
  private required: boolean;
  private now: () => number;
  constructor(store: Store, required: boolean, now = Date.now) {
    this.store = store; this.required = required; this.now = now;
    store.db.exec(`CREATE TABLE IF NOT EXISTS participant_invites(hash TEXT PRIMARY KEY,expires INTEGER NOT NULL,actor TEXT UNIQUE,claimed INTEGER,revoked INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS participant_attempts(actor TEXT PRIMARY KEY,window INTEGER NOT NULL,count INTEGER NOT NULL);`);
  }
  status(actor: string): ParticipantStatus {
    return { required: this.required, admitted: !this.required || !!this.store.db.prepare("SELECT 1 FROM participant_invites WHERE actor=? AND revoked=0").get(actor) };
  }
  require(actor: string) {
    if (!this.status(actor).admitted) throw new Denied("Enter your participant invitation in Account access before making changes.");
  }
  issue(count: number, hours = 168) {
    if (!Number.isInteger(count) || count < 1 || count > 25 || !Number.isInteger(hours) || hours < 1 || hours > 720) throw new InputError("Issue 1–25 invitations, valid for 1–720 hours.");
    const expires = this.now() + hours * 3600_000;
    const insert = this.store.db.prepare("INSERT INTO participant_invites VALUES(?,?,NULL,NULL,0)");
    const codes = Array.from({length: count}, () => randomBytes(24).toString("hex"));
    this.store.db.exec("BEGIN IMMEDIATE");
    try { for (const code of codes) insert.run(digest(code), expires); this.store.db.exec("COMMIT"); }
    catch (error) { this.store.db.exec("ROLLBACK"); throw error; }
    return { codes, expires: new Date(expires).toISOString() };
  }
  revoke(code: string) {
    if (!/^[a-f0-9]{48}$/.test(code)) throw new InputError("Invalid invitation file.");
    return this.store.db.prepare("UPDATE participant_invites SET revoked=1 WHERE hash=?").run(digest(code)).changes;
  }
  claim(actor: string, code: unknown) {
    if (this.status(actor).admitted) return this.status(actor);
    const window = Math.floor(this.now() / 3600_000);
    this.store.db.prepare(`INSERT INTO participant_attempts VALUES(?,?,1) ON CONFLICT(actor) DO UPDATE SET window=excluded.window,count=CASE WHEN participant_attempts.window=excluded.window THEN participant_attempts.count+1 ELSE 1 END`).run(actor,window);
    if (Number(this.store.db.prepare("SELECT count FROM participant_attempts WHERE actor=?").get(actor)!.count) > 10) throw new Denied("Too many invitation attempts. Try again next hour.");
    if (typeof code !== "string" || !/^[a-f0-9]{48}$/.test(code.trim())) throw new InputError("Enter the complete invitation code.");
    if (this.store.db.prepare("SELECT 1 FROM participant_invites WHERE actor=? AND revoked=1").get(actor)) throw new Denied("Participant access was revoked. Contact the release operator.");
    const hash = digest(code.trim());
    const result = this.store.db.prepare("UPDATE participant_invites SET actor=?,claimed=? WHERE hash=? AND actor IS NULL AND revoked=0 AND expires>?").run(actor,this.now(),hash,this.now());
    if (!result.changes) throw new Conflict("This invitation is expired or already used. Sign in to your existing account, or request a new invitation.");
    return this.status(actor);
  }
}
