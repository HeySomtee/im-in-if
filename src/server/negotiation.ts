import { directChange } from "../matching/direct-trade.ts";
import { verifyFit } from "../matching/search.ts";
import { randomUUID, createHash } from "node:crypto";
import type { Order, Terms } from "../matching/model.ts";
import { field, InputError, parseTerms } from "../matching/model.ts";
import { inspectProposal } from "../matching/proposal.ts";
import { Store, Conflict, Denied, NotFound } from "./store.ts";

type OpeningRow = {
  id: string;
  owner: string;
  room: string;
  title: string;
  note: string;
  members: string;
  version: number;
  state: "open" | "closed";
  created: string;
};
type CounterRow = {
  id: string;
  opening: string;
  author: string;
  target: string;
  version: number;
  terms: string;
  note: string;
  state: "pending" | "accepted" | "declined";
  replacement: string | null;
  created: string;
};
function note(value: unknown) {
  return value == null || value === "" ? "" : field(value, "note", 500);
}
function ids(value: unknown): string[] {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > 24 ||
    new Set(value).size !== value.length
  )
    throw new InputError("Connect 1–24 different IFs.");
  return value.map((v) => field(v, "IF"));
}
function revision(value: unknown) {
  if (!Number.isSafeInteger(value) || (value as number) < 1)
    throw new InputError("Reload this Opening before changing it.");
  return value as number;
}
export class Negotiation {
  store: Store;
  constructor(store: Store) {
    this.store = store;
    store.db
      .exec(`CREATE TABLE IF NOT EXISTS openings(id TEXT PRIMARY KEY,owner TEXT NOT NULL,room TEXT NOT NULL REFERENCES rooms(id),title TEXT NOT NULL,note TEXT NOT NULL,members TEXT NOT NULL,version INTEGER NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS openings_browse ON openings(state,room,created);
      CREATE TABLE IF NOT EXISTS counteroffers(id TEXT PRIMARY KEY,opening TEXT NOT NULL REFERENCES openings(id),author TEXT NOT NULL,target TEXT NOT NULL REFERENCES offers(id),version INTEGER NOT NULL,terms TEXT NOT NULL,note TEXT NOT NULL,state TEXT NOT NULL,replacement TEXT REFERENCES offers(id),created TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS counters_opening ON counteroffers(opening,created);
      CREATE TABLE IF NOT EXISTS negotiation_requests(actor TEXT,request_id TEXT,fingerprint TEXT,result TEXT,PRIMARY KEY(actor,request_id));`);
  }
  private once<T>(
    actor: string,
    input: Record<string, unknown>,
    action: string,
    work: () => T,
  ): T {
    const key = field(input.requestId, "request ID");
    const fingerprint = createHash("sha256")
      .update(JSON.stringify({ action, input }))
      .digest("hex");
    return this.store.transaction(() => {
      const old = this.store.db
        .prepare(
          "SELECT fingerprint,result FROM negotiation_requests WHERE actor=? AND request_id=?",
        )
        .get(actor, key);
      if (old) {
        if (old.fingerprint !== fingerprint)
          throw new Conflict(
            "This request already saved different terms. Reload before trying again.",
          );
        return JSON.parse(String(old.result)) as T;
      }
      const result = work();
      this.store.db
        .prepare("INSERT INTO negotiation_requests VALUES(?,?,?,?)")
        .run(actor, key, fingerprint, JSON.stringify(result));
      return result;
    });
  }
  private row(id: string) {
    const row = this.store.db
      .prepare("SELECT * FROM openings WHERE id=?")
      .get(id) as unknown as OpeningRow | undefined;
    if (!row) throw new NotFound("This Opening is unavailable.");
    return row;
  }
  private orders(members: string[]) {
    return members.map((id) => {
      const row = this.store.db
        .prepare("SELECT id,room,actor,name,terms,state FROM offers WHERE id=?")
        .get(id);
      if (!row) throw new NotFound("An IF is unavailable.");
      const { terms, ...rest } = row;
      return { ...rest, ...JSON.parse(String(terms)) } as Order & {
        state: string;
      };
    });
  }
  private active(orders: (Order & { state: string })[]) {
    if (orders.some((o) => o.actor.startsWith("sample-")))
      throw new Denied(
        "Examples cannot be shared, counteroffered or committed. Use your own IF.",
      );
    if (
      orders.some(
        (o) =>
          o.state !== "open" ||
          (o.until && o.until <= new Date().toISOString()),
      )
    )
      throw new Conflict(
        "An IF expired, was withdrawn or was committed elsewhere. Refresh the Opening.",
      );
    if (new Set(orders.map((o) => o.actor)).size !== orders.length)
      throw new Conflict("Use one IF per participant in a proposal.");
  }
  private editable(row: OpeningRow, value: unknown) {
    if (row.state !== "open") throw new Conflict("This Opening has closed.");
    if (this.store.agreementForMembers(JSON.parse(row.members) as string[]))
      throw new Conflict("Everyone has approved this trade. Its terms are final.");
    if (row.version !== revision(value))
      throw new Conflict(
        "This Opening changed. Reload and review the latest terms.",
      );
  }
  private summary(row: OpeningRow) {
    const members = this.orders(JSON.parse(row.members) as string[]);
    const stale = members.some(
      (o) =>
        o.state !== "open" ||
        !!(o.until && o.until <= new Date().toISOString()),
    );
    const analysis = inspectProposal(members);
    const agreement = members.every(order => order.state === "committed")
      ? this.store.agreementForMembers(members.map(order => order.id))
      : null;
    return {
      ...row,
      members,
      reviewRoom: members[0]?.room ?? row.room,
      agreementId: agreement?.fit.id ?? null,
      stale,
      ...analysis,
      fit: agreement?.fit ?? (stale || row.state === "closed" ? null : analysis.fit),
    };
  }
  list(
    actor: string,
    query: { q?: string; room?: string; mine?: boolean; offset?: number } = {},
  ) {
    const q = query.q?.trim() ?? "",
      offset = query.offset ?? 0,
      limit = 20;
    if (
      q.length > 80 ||
      !Number.isSafeInteger(offset) ||
      offset < 0 ||
      offset > 1_000_000
    )
      throw new InputError("Invalid search or page.");
    const where = [
      "o.state='open'",
      "instr(lower(o.title||' '||o.note),lower(?))>0",
    ];
    const args: (string | number)[] = [q];
    if (query.room) {
      where.push("o.room=?");
      args.push(query.room);
    }
    if (query.mine) {
      where.push(
        "(o.owner=? OR EXISTS(SELECT 1 FROM offers f,json_each(o.members) m WHERE f.id=m.value AND f.actor=?))",
      );
      args.push(actor, actor);
    }
    const total = Number(
      this.store.db
        .prepare(
          `SELECT count(*) total FROM openings o WHERE ${where.join(" AND ")}`,
        )
        .get(...args)!.total,
    );
    const rows = this.store.db
      .prepare(
        `SELECT o.* FROM openings o WHERE ${where.join(" AND ")} ORDER BY o.created DESC,o.id LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset) as unknown as OpeningRow[];
    return {
      items: rows.map((row) => this.summary(row)),
      total,
      offset,
      limit,
    };
  }
  get(actor: string, id: string) {
    const opening = this.summary(this.row(id));
    const counters = this.store.db
      .prepare(
        "SELECT * FROM counteroffers WHERE opening=? ORDER BY (state='pending' AND version=?) DESC,created DESC,id DESC LIMIT 50",
      )
      .all(id, opening.version) as unknown as CounterRow[];
    return {
      actor,
      opening,
      counters: counters.map((counter) => {
        const terms = JSON.parse(counter.terms) as Terms;
        const original = this.orders([counter.target])[0];
        const alternative = opening.members.map((o) =>
          o.id === counter.target ? { ...o, ...terms } : o,
        );
        const stale =
          counter.version !== opening.version ||
          opening.stale ||
          opening.state !== "open";
        const expired = Boolean(
          terms.until && terms.until <= new Date().toISOString(),
        );
        return {
          ...counter,
          terms,
          original,
          stale,
          expired,
          canDecline:
            counter.state === "pending" && !stale && original.actor === actor,
          preview: inspectProposal(alternative),
          canRespond:
            counter.state === "pending" &&
            !stale &&
            !expired &&
            original.actor === actor,
        };
      }),
    };
  }
  share(actor: string, input: Record<string, unknown>) {
    const members = ids(input.members),
      room = field(input.room, "room"),
      title = field(input.title, "Opening title", 80),
      description = note(input.note);
    return this.once(actor, input, "share", () => {
      this.store.room(room);
      const orders = this.orders(members);
      this.active(orders);
      if (!orders.some((o) => o.actor === actor))
        throw new Denied("Connect your own IF before sharing an Opening.");
      if (!orders.some((o) => o.room === room))
        throw new InputError("Connect an IF from this room.");
      const id = randomUUID();
      this.store.db
        .prepare("INSERT INTO openings VALUES(?,?,?,?,?,?,1,'open',?)")
        .run(
          id,
          actor,
          room,
          title,
          description,
          JSON.stringify(members),
          new Date().toISOString(),
        );
      return { id };
    });
  }
  connect(actor: string, input: Record<string, unknown>) {
    return this.once(actor, input, "connect", () => {
      const row = this.row(field(input.id, "Opening"));
      this.editable(row, input.version);
      const members = JSON.parse(row.members) as string[],
        orderId = field(input.order, "IF"),
        order = this.orders([orderId])[0];
      if (input.remove === true) {
        if (order.actor !== actor)
          throw new Denied("Each person can remove only their own offer from a shared Opening.");
        if (!members.includes(orderId)) throw new Conflict("This offer is already outside the shared proposal.");
        const next = members.filter((id) => id !== orderId);
        this.store.db
          .prepare("UPDATE openings SET members=?,state=?,version=version+1 WHERE id=?")
          .run(JSON.stringify(next), next.length ? "open" : "closed", row.id);
      } else {
        if (order.actor !== actor)
          throw new Denied(
            "You can connect only your own IF to a shared Opening.",
          );
        if (members.includes(orderId) || members.length >= 24)
          throw new Conflict(
            "This IF is already linked, or the 24-participant limit is reached.",
          );
        const next = [...members, orderId];
        this.active(this.orders(next));
        this.store.db
          .prepare("UPDATE openings SET members=?,version=version+1 WHERE id=?")
          .run(JSON.stringify(next), row.id);
      }
      return { id: row.id };
    });
  }
  counter(actor: string, input: Record<string, unknown>) {
    const terms = parseTerms(input),
      description = note(input.note);
    this.store.validateAssets(terms);
    return this.once(actor, input, "counter", () => {
      const row = this.row(field(input.id, "Opening"));
      this.editable(row, input.version);
      const members = JSON.parse(row.members) as string[],
        target = field(input.target, "IF");
      if (!members.includes(target))
        throw new InputError("Choose an IF in this Opening.");
      const orders = this.orders(members);
      this.active(orders);
      if (terms.until && terms.until <= new Date().toISOString())
        throw new InputError("Choose a future expiry.");
      const original = orders.find((o) => o.id === target)!;
      if (JSON.stringify(parseTerms(original)) === JSON.stringify(terms))
        throw new InputError(
          "Change a condition before proposing a counteroffer.",
        );
      const count = Number(
        this.store.db
          .prepare(
            "SELECT count(*) n FROM counteroffers WHERE opening=? AND state='pending' AND version=?",
          )
          .get(row.id, row.version)!.n,
      );
      if (count >= 24)
        throw new Conflict(
          "This revision already has 24 counteroffers. Resolve one before adding another.",
        );
      const id = randomUUID();
      this.store.db
        .prepare(
          "INSERT INTO counteroffers VALUES(?,?,?,?,?,?,?,'pending',NULL,?)",
        )
        .run(
          id,
          row.id,
          actor,
          target,
          row.version,
          JSON.stringify(terms),
          description,
          new Date().toISOString(),
        );
      return { id, opening: row.id };
    });
  }
  respond(actor: string, input: Record<string, unknown>) {
    return this.once(actor, input, "respond", () => {
      const counter = this.store.db
        .prepare("SELECT * FROM counteroffers WHERE id=?")
        .get(field(input.counter, "counteroffer")) as unknown as
        CounterRow | undefined;
      if (!counter) throw new NotFound("This counteroffer is unavailable.");
      const original = this.orders([counter.target])[0];
      if (original.actor !== actor)
        throw new Denied(
          "Only the owner of these conditions can accept or decline.",
        );
      if (counter.state !== "pending")
        throw new Conflict("This counteroffer has already been answered.");
      const row = this.row(counter.opening);
      this.editable(row, input.version);
      if (counter.version !== row.version)
        throw new Conflict("Newer terms exist. Ask for a fresh counteroffer.");
      if (input.accept !== true && input.accept !== false)
        throw new InputError("Accept or decline these exact conditions.");
      if (input.accept === false) {
        this.store.db
          .prepare("UPDATE counteroffers SET state='declined' WHERE id=?")
          .run(counter.id);
        return { id: row.id, replacement: null };
      }
      const members = JSON.parse(row.members) as string[];
      this.active(this.orders(members));
      const terms = parseTerms(JSON.parse(counter.terms));
      this.store.validateAssets(terms);
      if (terms.until && terms.until <= new Date().toISOString())
        throw new Conflict("The proposed terms expired.");
      const replacement = this.store.replaceOpenOffer(original, terms).id;
      this.store.db
        .prepare(
          "UPDATE counteroffers SET state='accepted',replacement=? WHERE id=?",
        )
        .run(replacement, counter.id);
      this.store.db
        .prepare("UPDATE openings SET members=?,version=version+1 WHERE id=?")
        .run(
          JSON.stringify(
            members.map((id) => (id === original.id ? replacement : id)),
          ),
          row.id,
        );
      return { id: row.id, replacement };
    });
  }
  adjust(actor: string, input: Record<string, unknown>) {
    return this.once(actor, input, "adjust", () => {
      const [owner, peer] = this.orders([field(input.owner, "your offer"), field(input.peer, "other offer")]);
      if (owner.actor !== actor) throw new Denied("Only the owner can change this offer.");
      this.active([owner, peer]);
      const change = directChange(owner, peer, resource => this.store.isMonetary(resource));
      if (!change || input.resource !== change.after.resource || input.quantity !== change.after.quantity)
        throw new Conflict("The offers changed. Open My trades to check their current terms.");
      const replacement = this.store.replaceOpenOffer(owner, parseTerms({ ...owner, give: [change.after] }));
      const fit = verifyFit([replacement, peer]);
      if (!fit) throw new Conflict("These offers no longer match.");
      this.store.rememberReview(fit.id, [replacement, peer]);
      // Keep already shared proposals for this exact pair on the same durable URL.
      this.store.db.prepare(`UPDATE openings SET members=json_array(?,?),version=version+1
        WHERE state='open' AND json_array_length(members)=2 AND ? IN (SELECT value FROM json_each(members)) AND ? IN (SELECT value FROM json_each(members))`)
        .run(replacement.id, peer.id, owner.id, peer.id);
      return { room: owner.room, fit: fit.id };
    });
  }
  close(actor: string, input: Record<string, unknown>) {
    return this.once(actor, input, "close", () => {
      const row = this.row(field(input.id, "Opening"));
      if (row.owner !== actor)
        throw new Denied("Only the creator can close this Opening.");
      this.editable(row, input.version);
      this.store.db
        .prepare(
          "UPDATE openings SET state='closed',version=version+1 WHERE id=?",
        )
        .run(row.id);
      return { id: row.id };
    });
  }
}
export type OpeningPage = ReturnType<Negotiation["get"]>;
export type OpeningList = ReturnType<Negotiation["list"]>;
