import { createHash, randomBytes, randomUUID } from "node:crypto";
import { ccc } from "@ckb-ccc/shell";
import { Store, Conflict, Denied } from "./store.ts";
import { field, InputError } from "../matching/model.ts";

const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const lifetime = 30 * 86400000;
export class SessionEnded extends Denied {}
export interface Session {
  actor: string;
  token: string;
  hash: string;
  fresh: boolean;
}
export class Accounts {
  private store: Store;
  private now: () => number;
  constructor(store: Store, now = Date.now) {
    this.store = store;
    this.now = now;
    store.db
      .exec(`CREATE TABLE IF NOT EXISTS account_sessions(hash TEXT PRIMARY KEY,actor TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS account_sessions_actor ON account_sessions(actor);
      CREATE TABLE IF NOT EXISTS accounts(actor TEXT PRIMARY KEY,recovery TEXT UNIQUE,revision TEXT NOT NULL,created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS account_wallets(identity TEXT PRIMARY KEY,actor TEXT UNIQUE NOT NULL,scheme TEXT NOT NULL,linked INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS account_challenges(actor TEXT PRIMARY KEY,id TEXT NOT NULL,mode TEXT NOT NULL,message TEXT NOT NULL,expires INTEGER NOT NULL,tries INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS account_limits(actor TEXT,kind TEXT,window INTEGER,count INTEGER,PRIMARY KEY(actor,kind));`);
  }
  private ensure(actor: string) {
    this.store.db
      .prepare("INSERT OR IGNORE INTO accounts VALUES(?,NULL,?,?)")
      .run(actor, randomUUID(), this.now());
  }
  recognizes(raw?: string) {
    return !!raw && !!this.store.db.prepare("SELECT 1 FROM account_sessions WHERE hash=?").get(hash(raw));
  }
  ended(raw?: string) {
    if (!raw) return false;
    const row = this.store.db
      .prepare("SELECT revoked,expires FROM account_sessions WHERE hash=?")
      .get(hash(raw));
    return !!row && (!!row.revoked || Number(row.expires) <= this.now());
  }
  session(raw?: string): Session {
    let token =
      raw && /^[a-f0-9]{64}$/.test(raw) ? raw : randomBytes(32).toString("hex");
    let key = hash(token);
    const old = this.store.db
      .prepare("SELECT * FROM account_sessions WHERE hash=?")
      .get(key);
    if (old && !old.revoked && Number(old.expires) > this.now())
      return { actor: String(old.actor), token, hash: key, fresh: false };
    if (old) {
      token = randomBytes(32).toString("hex");
      key = hash(token);
    }
    // Adopt the old cookie hash as its actor once, preserving pre-account IF ownership.
    this.ensure(key);
    this.store.db
      .prepare("INSERT INTO account_sessions VALUES(?,?,?,?,0)")
      .run(key, key, this.now(), this.now() + lifetime);
    return { actor: key, token, hash: key, fresh: true };
  }
  private rotate(current: Session, actor: string): Session {
    const token = randomBytes(32).toString("hex"),
      key = hash(token);
    this.ensure(actor);
    this.store.db
      .prepare("UPDATE account_sessions SET revoked=1 WHERE hash=?")
      .run(current.hash);
    this.store.db
      .prepare("INSERT INTO account_sessions VALUES(?,?,?,?,0)")
      .run(key, actor, this.now(), this.now() + lifetime);
    return { actor, token, hash: key, fresh: true };
  }
  private limit(actor: string, kind: string, max: number) {
    const window = Math.floor(this.now() / 3600000);
    this.store.db
      .prepare(
        `INSERT INTO account_limits VALUES(?,?,?,1) ON CONFLICT(actor,kind) DO UPDATE SET window=excluded.window,count=CASE WHEN account_limits.window=excluded.window THEN account_limits.count+1 ELSE 1 END`,
      )
      .run(actor, kind, window);
    const row = this.store.db
      .prepare("SELECT count FROM account_limits WHERE actor=? AND kind=?")
      .get(actor, kind)!;
    if (Number(row.count) > max)
      throw new Denied("Too many account attempts. Try again next hour.");
  }
  snapshot(session: Session) {
    this.ensure(session.actor);
    const account = this.store.db
      .prepare("SELECT * FROM accounts WHERE actor=?")
      .get(session.actor)!;
    const wallet = this.store.db
      .prepare("SELECT scheme,linked FROM account_wallets WHERE actor=?")
      .get(session.actor);
    const sessions = this.store.db
      .prepare(
        "SELECT count(*) AS count FROM account_sessions WHERE actor=? AND revoked=0 AND expires>?",
      )
      .get(session.actor, this.now())!;
    return {
      actor: session.actor,
      recoveryReady: !!account.recovery,
      revision: String(account.revision),
      wallet: wallet
        ? {
            scheme: String(wallet.scheme),
            linkedAt: new Date(Number(wallet.linked)).toISOString(),
          }
        : null,
      sessions: Number(sessions.count),
      expiresAt: new Date(
        Number(
          this.store.db
            .prepare("SELECT expires FROM account_sessions WHERE hash=?")
            .get(session.hash)!.expires,
        ),
      ).toISOString(),
    };
  }
  saveRecovery(session: Session, input: Record<string, unknown>) {
    if (
      input.confirm !== true ||
      typeof input.key !== "string" ||
      !/^[a-f0-9]{64}$/.test(input.key)
    )
      throw new InputError(
        "Save the full recovery key and confirm you kept a private copy.",
      );
    const key = hash("recovery:" + input.key);
    this.ensure(session.actor);
    const row = this.store.db
      .prepare("SELECT recovery,revision FROM accounts WHERE actor=?")
      .get(session.actor)!;
    if (row.recovery === key) return this.snapshot(session);
    if (row.revision !== input.revision)
      throw new Conflict(
        "Account access changed. Refresh before replacing the recovery key.",
      );
    this.store.db
      .prepare("UPDATE accounts SET recovery=?,revision=? WHERE actor=?")
      .run(key, randomUUID(), session.actor);
    return this.snapshot(session);
  }
  restore(session: Session, input: Record<string, unknown>) {
    this.limit(session.actor, "restore", 12);
    if (input.confirm !== true)
      throw new InputError("Confirm switching to the recovered account.");
    const key = typeof input.key === "string" ? input.key.trim() : "";
    const row = /^[a-f0-9]{64}$/.test(key)
      ? this.store.db
          .prepare("SELECT actor FROM accounts WHERE recovery=?")
          .get(hash("recovery:" + key))
      : undefined;
    if (!row) throw new Denied("That recovery key is not recognized.");
    return this.rotate(session, String(row.actor));
  }
  revokeOthers(session: Session) {
    this.store.db
      .prepare(
        "UPDATE account_sessions SET revoked=1 WHERE actor=? AND hash<>?",
      )
      .run(session.actor, session.hash);
    return this.snapshot(session);
  }
  unlinkWallet(session: Session, input: Record<string, unknown>) {
    const row = this.store.db
      .prepare("SELECT recovery FROM accounts WHERE actor=?")
      .get(session.actor);
    if (
      input.confirm !== true ||
      typeof input.key !== "string" ||
      row?.recovery !== hash("recovery:" + input.key.trim())
    )
      throw new Denied("Enter your saved recovery key to remove this wallet.");
    this.store.db
      .prepare("DELETE FROM account_wallets WHERE actor=?")
      .run(session.actor);
    this.store.db
      .prepare("DELETE FROM account_challenges WHERE actor=?")
      .run(session.actor);
    return this.revokeOthers(session);
  }
  signOut(session: Session, confirm: unknown) {
    if (confirm !== true)
      throw new InputError(
        "Confirm signing out. Keep a recovery method to return.",
      );
    this.store.db
      .prepare("UPDATE account_sessions SET revoked=1 WHERE hash=?")
      .run(session.hash);
    return this.session();
  }
  challenge(session: Session, origin: string, mode: unknown) {
    if (mode !== "link" && mode !== "signin")
      throw new InputError("Choose link wallet or sign in.");
    this.limit(session.actor, "wallet", 20);
    const id = randomBytes(24).toString("hex"),
      expires = this.now() + 300000;
    const message = `I’m In If account ${mode === "link" ? "wallet link" : "sign in"}\nOrigin: ${origin}\nNetwork: CKB testnet\nNonce: ${id}\nExpires: ${new Date(expires).toISOString()}\n${mode === "link" ? "Link this wallet as a sign-in method for this account." : "Sign in to the account previously linked to this wallet."} This does not authorize payments or channel funding.`;
    this.store.db
      .prepare(
        "INSERT INTO account_challenges VALUES(?,?,?,?,?,0) ON CONFLICT(actor) DO UPDATE SET id=excluded.id,mode=excluded.mode,message=excluded.message,expires=excluded.expires,tries=0",
      )
      .run(session.actor, id, mode, message, expires);
    return { id, message, expires };
  }
  async verifyWallet(session: Session, id: string, raw: unknown) {
    const row = this.store.db
      .prepare("SELECT * FROM account_challenges WHERE actor=? AND id=?")
      .get(session.actor, id);
    if (!row || Number(row.expires) <= this.now() || Number(row.tries) >= 5)
      throw new Conflict(
        "The account challenge expired. Request a new signature.",
      );
    if (!raw || typeof raw !== "object")
      throw new Denied("A wallet signature is required.");
    const v = raw as Record<string, unknown>,
      signature = {
        identity: field(v.identity, "wallet identity", 2048),
        signature: field(v.signature, "signature", 16384),
        signType: field(v.signType, "signing scheme") as ccc.SignerSignType,
      };
    this.store.db
      .prepare(
        "UPDATE account_challenges SET tries=tries+1 WHERE actor=? AND id=?",
      )
      .run(session.actor, id);
    let valid = false;
    try {
      valid = await ccc.Signer.verifyMessage(String(row.message), signature);
    } catch {
      /* Never disclose signed material. */
    }
    if (!valid)
      throw new Denied("The signature does not prove this account challenge.");
    // Consume after async verification; replacement, expiry and concurrent verification cannot replay it.
    if (
      !this.store.db
        .prepare(
          "DELETE FROM account_challenges WHERE actor=? AND id=? AND expires>?",
        )
        .run(session.actor, id, this.now()).changes
    )
      throw new Conflict("This account challenge was already used or expired.");
    const live = this.store.db
      .prepare("SELECT revoked,expires FROM account_sessions WHERE hash=?")
      .get(session.hash);
    if (!live || live.revoked || Number(live.expires) <= this.now())
      throw new Denied("This browser session ended. Reload before signing in.");
    const canonical = /^(0x)?[a-f0-9]+$/i.test(signature.identity)
      ? signature.identity.toLowerCase()
      : signature.identity;
    const identity = hash(signature.signType + ":" + canonical);
    const owner = this.store.db
      .prepare("SELECT actor FROM account_wallets WHERE identity=?")
      .get(identity);
    if (row.mode === "signin") {
      if (!owner)
        throw new Denied(
          "This wallet has not been linked to an account. Open the original browser and link it first.",
        );
      return this.rotate(session, String(owner.actor));
    }
    if (owner && owner.actor !== session.actor)
      throw new Conflict(
        "This wallet belongs to another account. Use wallet sign in to return to it.",
      );
    const current = this.store.db
      .prepare("SELECT identity FROM account_wallets WHERE actor=?")
      .get(session.actor);
    if (current && current.identity !== identity)
      throw new Conflict(
        "A wallet is already linked. Keep your existing sign-in method.",
      );
    this.store.db
      .prepare("INSERT OR IGNORE INTO account_wallets VALUES(?,?,?,?)")
      .run(identity, session.actor, signature.signType, this.now());
    return session;
  }
}
export type AccountSnapshot = ReturnType<Accounts["snapshot"]>;
