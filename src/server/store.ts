import { fitMembers } from "../matching/fee.ts";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { field, parseTerms } from "../matching/model.ts";
import type { Fit, Order, Room } from "../matching/model.ts";
import { findFits, verifyFit } from "../matching/search.ts";
import { offers, rooms } from "./seeds.ts";

export class Conflict extends Error {}
export class Denied extends Error {}
export class Store {
  db: DatabaseSync;
  constructor(path: string, seed = true) {
    this.db = new DatabaseSync(path);
    this.db
      .exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON;
      CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY,name TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS offers(id TEXT PRIMARY KEY,room TEXT REFERENCES rooms(id),actor TEXT,name TEXT,terms TEXT,state TEXT DEFAULT 'open');
      CREATE INDEX IF NOT EXISTS active_offers ON offers(state,room);
      CREATE TABLE IF NOT EXISTS votes(fit TEXT,actor TEXT,PRIMARY KEY(fit,actor));
      CREATE TABLE IF NOT EXISTS deals(id TEXT PRIMARY KEY,record TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS requests(actor TEXT,request_id TEXT,offer_id TEXT REFERENCES offers(id),PRIMARY KEY(actor,request_id));`);
    if (seed)
      this.transaction(() => {
        if (this.db.prepare("SELECT key FROM meta WHERE key='seeded'").get())
          return;
        for (const room of rooms)
          this.db
            .prepare("INSERT INTO rooms VALUES(?,?)")
            .run(room.id, room.name);
        for (const order of offers) this.insert(order);
        this.db.prepare("INSERT INTO meta VALUES('seeded')").run();
      });
  }
  transaction<T>(work: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.db.exec("COMMIT");
      return result;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }
  createRoom(name: unknown) {
    const room = { id: randomUUID(), name: field(name, "room name") };
    this.db.prepare("INSERT INTO rooms VALUES(?,?)").run(room.id, room.name);
    return room;
  }
  private insert(order: Order) {
    const { id, room, actor, name, ...terms } = order;
    this.db
      .prepare("INSERT INTO offers(id,room,actor,name,terms) VALUES(?,?,?,?,?)")
      .run(id, room, actor, name, JSON.stringify(terms));
  }
  publish(actor: string, data: Record<string, unknown>) {
    const room = field(data.room, "room");
    if (!this.db.prepare("SELECT id FROM rooms WHERE id=?").get(room))
      throw new Conflict("Choose an existing room.");
    const order = {
      id: randomUUID(),
      actor,
      room,
      name: field(data.name, "IF title", 80),
      ...parseTerms(data),
    };
    const key =
      data.requestId == null ? null : field(data.requestId, "request ID");
    return this.transaction(() => {
      if (key) {
        const previous = this.db
          .prepare(
            "SELECT o.id,o.name,o.room,o.terms FROM offers o JOIN requests r ON r.offer_id=o.id WHERE r.actor=? AND r.request_id=?",
          )
          .get(actor, key);
        if (previous) {
          const fields = {
            room: order.room,
            name: order.name,
            give: order.give,
            need: order.need,
            from: order.from,
            until: order.until,
          };
          const old = {
            room: previous.room,
            name: previous.name,
            ...JSON.parse(String(previous.terms)),
          };
          if (JSON.stringify(old) !== JSON.stringify(fields))
            throw new Conflict(
              "This request already published different terms. Reopen the composer.",
            );
          return { ...order, id: String(previous.id) };
        }
      }
      if (order.until && order.until <= new Date().toISOString())
        throw new Conflict("Choose a future expiry.");
      this.insert(order);
      if (key)
        this.db
          .prepare("INSERT INTO requests VALUES(?,?,?)")
          .run(actor, key, order.id);
      return order;
    });
  }
  withdraw(actor: string, id: string) {
    const row = this.db
      .prepare("SELECT actor,state FROM offers WHERE id=?")
      .get(id);
    if (!row || row.actor !== actor)
      throw new Denied("Only the owner can withdraw this IF.");
    if (row.state === "withdrawn") return;
    if (row.state !== "open")
      throw new Conflict("This IF has already been committed.");
    this.db.prepare("UPDATE offers SET state='withdrawn' WHERE id=?").run(id);
  }
  private open(): Order[] {
    return this.db
      .prepare("SELECT id,room,actor,name,terms FROM offers WHERE state='open'")
      .all()
      .map(
        ({ terms, ...row }) =>
          ({ ...row, ...JSON.parse(String(terms)) }) as Order,
      );
  }
  private voters(id: string): string[] {
    return this.db
      .prepare("SELECT actor FROM votes WHERE fit=?")
      .all(id)
      .map((row) => String(row.actor));
  }
  approve(actor: string, id: string) {
    return this.transaction(() => {
      const deal = this.db
        .prepare("SELECT record FROM deals WHERE id=?")
        .get(id);
      if (deal) {
        const record = JSON.parse(String(deal.record)) as Agreement;
        if (!record.members.some((o) => o.actor === actor))
          throw new Denied("Only participants can approve.");
        return;
      }
      const ids = new Set(fitMembers(id));
      const members = this.open().filter((o) => ids.has(o.id));
      const fit = verifyFit(members);
      if (!fit || fit.id !== id)
        throw new Conflict("This Fit changed. Refresh the board.");
      if (!members.some((o) => o.actor === actor))
        throw new Denied("Only participants can approve.");
      this.db.prepare("INSERT OR IGNORE INTO votes VALUES(?,?)").run(id, actor);
      if (this.voters(id).length === members.length) {
        const record: Agreement = {
          fit,
          members,
          acceptedAt: new Date().toISOString(),
        };
        this.db
          .prepare("INSERT INTO deals VALUES(?,?)")
          .run(id, JSON.stringify(record));
        for (const member of members)
          this.db
            .prepare("UPDATE offers SET state='committed' WHERE id=?")
            .run(member.id);
      }
    });
  }
  snapshot(actor: string, room?: string, proposalIds?: string[]) {
    const orders = this.open().filter(
      (o) => !o.until || o.until > new Date().toISOString(),
    );
    const { fits, truncated } = findFits(orders, { room });
    const ballots = new Map<string, string[]>();
    for (const row of this.db.prepare("SELECT fit,actor FROM votes").all()) {
      const key = String(row.fit);
      const list = ballots.get(key) ?? [];
      list.push(String(row.actor));
      ballots.set(key, list);
    }
    const proposed = proposalIds && proposalIds.length <= 24
      ? orders.filter((o) => proposalIds.includes(o.id)) : [];
    const candidate = proposalIds && proposed.length === proposalIds.length &&
      (!room || proposed.some((o) => o.room === room)) ? verifyFit(proposed) : null;
    const agreements = this.db
      .prepare("SELECT record FROM deals ORDER BY rowid DESC")
      .all()
      .map((row) => JSON.parse(String(row.record)) as Agreement)
      .filter((a) => !room || a.members.some((o) => o.room === room));
    return {
      actor,
      rooms: this.db
        .prepare("SELECT id,name FROM rooms ORDER BY rowid")
        .all() as unknown as Room[],
      orders,
      fits: fits.map((f) => ({ ...f, voters: ballots.get(f.id) ?? [] })),
      truncated,
      proposal: candidate ? { ...candidate, voters: ballots.get(candidate.id) ?? [] } : null,
      agreements,
    };
  }
}
export interface Agreement {
  fit: Fit;
  members: Order[];
  acceptedAt: string;
}
export type Board = ReturnType<Store["snapshot"]>;
