import { randomBytes } from "node:crypto";
import { ccc } from "@ckb-ccc/shell";
import { Store, Conflict, Denied } from "../server/store.ts";
import { field } from "../matching/model.ts";
export class WalletProofs {
  private store: Store;
  constructor(store: Store) {
    this.store = store;
    store.db.exec(
      "CREATE TABLE IF NOT EXISTS wallet_challenges(actor TEXT PRIMARY KEY,id TEXT,message TEXT,expires INTEGER,tries INTEGER); CREATE TABLE IF NOT EXISTS wallet_proofs(actor TEXT PRIMARY KEY,identity TEXT,scheme TEXT,verified TEXT);",
    );
  }
  challenge(actor: string, origin: string) {
    this.store.db.prepare("DELETE FROM wallet_proofs WHERE actor=?").run(actor);
    const id = randomBytes(24).toString("hex"),
      expires = Date.now() + 300000;
    const message = `I\u2019m In If wallet connection\nOrigin: ${origin}\nNetwork: CKB testnet\nNonce: ${id}\nExpires: ${new Date(expires).toISOString()}\nProve wallet ownership for this browser only. This does not authorize a transfer, channel funding, or account recovery.`;
    this.store.db
      .prepare(
        "INSERT INTO wallet_challenges VALUES(?,?,?,?,0) ON CONFLICT(actor) DO UPDATE SET id=excluded.id,message=excluded.message,expires=excluded.expires,tries=0",
      )
      .run(actor, id, message, expires);
    return { id, message, expires };
  }
  async verify(actor: string, id: string, raw: unknown) {
    const row = this.store.db
      .prepare("SELECT * FROM wallet_challenges WHERE actor=? AND id=?")
      .get(actor, id);
    if (!row || Number(row.expires) < Date.now() || Number(row.tries) >= 5)
      throw new Conflict("The wallet challenge expired. Request a new proof.");
    if (!raw || typeof raw !== "object")
      throw new Denied("A wallet signature is required.");
    const input = raw as Record<string, unknown>;
    const signature = {
      identity: field(input.identity, "wallet identity", 2048),
      signature: field(input.signature, "signature", 16384),
      signType: field(input.signType, "signing scheme") as ccc.SignerSignType,
    };
    this.store.db
      .prepare(
        "UPDATE wallet_challenges SET tries=tries+1 WHERE actor=? AND id=?",
      )
      .run(actor, id);
    let valid = false;
    try {
      valid = await ccc.Signer.verifyMessage(String(row.message), signature);
    } catch {
      /* Do not expose provider errors or signed material. */
    }
    if (!valid)
      throw new Denied("The signature does not prove this wallet challenge.");
    const consumed = this.store.db
      .prepare(
        "DELETE FROM wallet_challenges WHERE actor=? AND id=? AND expires>=?",
      )
      .run(actor, id, Date.now());
    if (!consumed.changes)
      throw new Conflict("This wallet proof was already used or expired.");
    this.store.db
      .prepare(
        "INSERT INTO wallet_proofs VALUES(?,?,?,?) ON CONFLICT(actor) DO UPDATE SET identity=excluded.identity,scheme=excluded.scheme,verified=excluded.verified",
      )
      .run(
        actor,
        signature.identity,
        signature.signType,
        new Date().toISOString(),
      );
    return this.snapshot(actor);
  }
  snapshot(actor: string) {
    const r = this.store.db
      .prepare(
        "SELECT identity,scheme,verified FROM wallet_proofs WHERE actor=?",
      )
      .get(actor);
    return {
      proof: r
        ? {
            identity: String(r.identity),
            scheme: String(r.scheme),
            verifiedAt: String(r.verified),
          }
        : null,
    };
  }
  disconnect(actor: string) {
    this.store.db.prepare("DELETE FROM wallet_proofs WHERE actor=?").run(actor);
    this.store.db
      .prepare("DELETE FROM wallet_challenges WHERE actor=?")
      .run(actor);
  }
}
