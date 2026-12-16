import { directChange } from "../matching/direct-trade.ts";
import { closeRoomSpelling, maxItemNames, reservedItemName, starterItems } from "../matching/item-names.ts";
import type { ItemName, RoomItemPage } from "../matching/item-names.ts";
import { fitMembers } from "../matching/fee.ts";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { field, parseTerms, InputError, isPaymentResource, resourceKey } from "../matching/model.ts";
import type { Fit, Order, Room, Terms } from "../matching/model.ts";
import { findFits, verifyFit } from "../matching/search.ts";
import { offers, rooms } from "./seeds.ts";
import { preparedOffers, preparedRooms, isExample } from "./examples.ts";

export class Conflict extends Error {}
export class Denied extends Error {}
export class NotFound extends Error {}
export interface BrowseQuery { q?: string; offset?: number; limit?: number; mine?: boolean; agreementOffset?: number; matches?: boolean; personal?: boolean }
const activeSql = "o.state='open' AND o.actor NOT LIKE 'sample-%' AND (json_extract(o.terms,'$.until') IS NULL OR json_extract(o.terms,'$.until')>?)";
const roomActiveSql = activeSql.replace("o.actor NOT LIKE 'sample-%'", "(o.actor NOT LIKE 'sample-%' OR (o.actor LIKE 'sample-example-%' AND o.room IN ('exchange','concert')))");
const visibleRoomSql = "(r.sample=0 OR EXISTS(SELECT 1 FROM offers own WHERE own.room=r.id AND own.actor NOT LIKE 'sample-%'))";
function readOrders(rows: Record<string, unknown>[]): Order[] { return rows.map(({terms,...row})=>({...row,...JSON.parse(String(terms))}) as Order); }
function pageQuery(query: BrowseQuery, fallback = 24) {
 const q=query.q?.trim()??'',offset=query.offset??0,limit=query.limit??fallback;
 if(q.length>80 || !Number.isSafeInteger(offset)||offset<0||offset>1000000||!Number.isSafeInteger(limit)||limit<1||limit>50)throw new InputError('Invalid search or page.');
 return {q,offset,limit};
}
export class Store {
  db: DatabaseSync;
  private assetResources = new Set<string>();
  private assetSymbols = new Set<string>();
  configureAssets(resources: string[], symbols: string[] = []) {
    this.assetResources = new Set(resources);
    this.db.exec("CREATE TABLE IF NOT EXISTS asset_aliases(symbol TEXT PRIMARY KEY)");
    for(const symbol of symbols)this.db.prepare("INSERT OR IGNORE INTO asset_aliases VALUES(?)").run(resourceKey(symbol));
    this.assetSymbols = new Set(this.db.prepare("SELECT symbol FROM asset_aliases").all().map(row=>String(row.symbol)));
  }
  isMonetary(resource: string) {return isPaymentResource(resource)||this.assetSymbols.has(resourceKey(resource));}
  validateAssets(terms: Terms) {
    if ([...terms.give, ...terms.need].some(lot => this.isMonetary(lot.resource) && !this.assetResources.has(lot.resource)))
      throw new InputError("Choose a configured exact Fiber asset. Price symbols alone cannot be paid.");
  }
  readonly personalPayments: boolean;
  constructor(path: string, seed = false, personalPayments = true) {
    this.personalPayments = personalPayments;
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
    const columns = new Set(this.db.prepare('PRAGMA table_info(rooms)').all().map(r=>r.name));
    if(!columns.has('description')) this.db.exec("ALTER TABLE rooms ADD COLUMN description TEXT NOT NULL DEFAULT ''");
    if(!columns.has('sample')) this.db.exec('ALTER TABLE rooms ADD COLUMN sample INTEGER NOT NULL DEFAULT 0');
    this.db.exec(`CREATE TABLE IF NOT EXISTS room_requests(actor TEXT,request_id TEXT,room_id TEXT REFERENCES rooms(id),PRIMARY KEY(actor,request_id));
      CREATE INDEX IF NOT EXISTS room_requests_by_creator ON room_requests(actor,room_id);
      CREATE TABLE IF NOT EXISTS offer_lots(offer_id TEXT REFERENCES offers(id),side TEXT,resource TEXT,PRIMARY KEY(offer_id,side,resource));
      CREATE INDEX IF NOT EXISTS lots_by_resource ON offer_lots(resource,offer_id);
      CREATE TABLE IF NOT EXISTS room_item_names(room TEXT REFERENCES rooms(id),name TEXT,last_offer INTEGER NOT NULL,PRIMARY KEY(room,name)) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS recent_room_names ON room_item_names(room,last_offer DESC,name);
      CREATE INDEX IF NOT EXISTS offers_by_actor ON offers(actor,state,room);
      CREATE TABLE IF NOT EXISTS review_members(ref TEXT NOT NULL, offer TEXT NOT NULL REFERENCES offers(id), PRIMARY KEY(ref,offer));
      CREATE INDEX IF NOT EXISTS reviews_by_offer ON review_members(offer,ref);`);
    this.db.exec(`INSERT OR IGNORE INTO offer_lots SELECT o.id,'give',json_extract(j.value,'$.resource') FROM offers o,json_each(o.terms,'$.give') j;
      INSERT OR IGNORE INTO offer_lots SELECT o.id,'need',json_extract(j.value,'$.resource') FROM offers o,json_each(o.terms,'$.need') j;`);
    if (!this.db.prepare("SELECT 1 FROM meta WHERE key='room-item-names-v1'").get())
      this.transaction(() => {
        // Offers retain their room even after withdrawal or settlement.
        this.db.exec(`INSERT OR IGNORE INTO room_item_names(room,name,last_offer)
          SELECT o.room,l.resource,MAX(o.rowid) FROM offer_lots l JOIN offers o ON o.id=l.offer_id
          WHERE o.actor NOT GLOB 'sample-*' GROUP BY o.room,l.resource;
          DROP TABLE IF EXISTS item_names;
          INSERT OR IGNORE INTO meta VALUES('room-item-names-v1');`);
      });
    if(this.db.prepare("SELECT key FROM meta WHERE key='seeded' AND NOT EXISTS(SELECT 1 FROM meta WHERE key='default-rooms-v1')").get()) this.db.prepare("UPDATE rooms SET sample=1 WHERE id IN ('exchange','concert')").run();
    if (seed)
      this.transaction(() => {
        if (this.db.prepare("SELECT key FROM meta WHERE key='seeded'").get())
          return;
        for (const room of rooms)
          this.db
            .prepare("INSERT INTO rooms(id,name,sample) VALUES(?,?,1)")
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
  ensureDefaultRooms() {
    this.transaction(() => {
      const upsert = this.db.prepare(`INSERT INTO rooms(id,name,description,sample) VALUES(?,?,?,0)
        ON CONFLICT(id) DO UPDATE SET sample=0,
          description=CASE WHEN rooms.description='' THEN excluded.description ELSE rooms.description END`);
      for (const room of rooms) upsert.run(room.id, room.name, room.description);
      this.db.prepare("INSERT OR IGNORE INTO meta VALUES('default-rooms-v1')").run();
      if (!this.db.prepare("SELECT key FROM meta WHERE key='prepared-rooms-v1'").get()) {
        for (const offer of preparedOffers) if (!this.db.prepare('SELECT id FROM offers WHERE id=?').get(offer.id)) this.insert(offer);
        this.db.prepare("INSERT INTO meta VALUES('prepared-rooms-v1')").run();
      }
    });
  }
  createRoom(name: unknown, options: { actor?: string; requestId?: unknown; description?: unknown } = {}) {
    const room={id:randomUUID(),name:field(name,'room name'),description:options.description==null||options.description===''?'':field(options.description,'room description',280)};
    const key=options.requestId==null ? randomUUID() : field(options.requestId,'request ID');
    return this.transaction(()=>{
      if(key&&options.actor){const old=this.db.prepare('SELECT r.id,r.name,r.description FROM room_requests q JOIN rooms r ON r.id=q.room_id WHERE q.actor=? AND q.request_id=?').get(options.actor,key);
        if(old){if(old.name!==room.name||old.description!==room.description)throw new Conflict('This request already created a different room. Start a new draft.');return old as unknown as typeof room;}}
      this.db.prepare('INSERT INTO rooms(id,name,description) VALUES(?,?,?)').run(room.id,room.name,room.description);
      if(key&&options.actor)this.db.prepare('INSERT INTO room_requests VALUES(?,?,?)').run(options.actor,key,room.id);
      return room;
    });
  }
  room(id:string) {
    const row=this.db.prepare(`SELECT r.id,r.name,r.description FROM rooms r WHERE r.id=? AND ${visibleRoomSql}`).get(id);
    if(!row)throw new NotFound('This room is unavailable. Search rooms to find another exchange.');
    return {...row as unknown as Room & {description:string}, example: preparedRooms[id] ?? null};
  }
  private isCatalogueItem(name: string) {
    return !reservedItemName(name) && !this.isMonetary(name) && !this.assetResources.has(name);
  }
  roomItems(room: string, offset = 0): RoomItemPage {
    if (!Number.isSafeInteger(offset) || offset < 0) throw new InputError("Invalid item page.");
    const items: ItemName[] = [];
    const recent = this.db.prepare("SELECT name FROM room_item_names WHERE room=? ORDER BY last_offer DESC,name LIMIT -1 OFFSET ?");
    let position = offset;
    for (const row of recent.iterate(room, offset)) {
      const name = String(row.name);
      if (this.isCatalogueItem(name)) {
        if (items.length === 16) return { items, nextOffset: position };
        items.push({ name });
      }
      position++;
    }
    return { items, nextOffset: null };
  }
  itemNames(raw: string, room = "", exactOnly = false): { items: ItemName[] } {
    if (raw.length > 128) throw new InputError("Item names can be up to 128 characters.");
    const query = resourceKey(raw);
    if (!room || !this.isCatalogueItem(query)) return { items: [] };
    const choices = new Map<string, ItemName>();
    const add = (item: ItemName) => {
      if (choices.size < maxItemNames && this.isCatalogueItem(item.name) && !choices.has(item.name))
        choices.set(item.name, item);
    };
    const starters = starterItems(query, exactOnly);
    const addRows = (rows: Iterable<Record<string, unknown>>) => {
      for (const row of rows) {
        const name = String(row.name);
        add(starters.find(item => item.name === name) ?? { name });
        if (choices.size === maxItemNames) break;
      }
    };
    if (exactOnly) {
      addRows(this.db.prepare("SELECT name FROM room_item_names WHERE room=? AND name=?").iterate(room, query));
    } else if (!query) {
      for (const item of this.roomItems(room).items) add(item);
    } else {
      addRows(this.db.prepare("SELECT name FROM room_item_names WHERE room=? AND name BETWEEN ? AND ? ORDER BY name")
        .iterate(room, query, query + "\u{10ffff}"));
      if (choices.size < maxItemNames && query.length >= 2)
        addRows(this.db.prepare("SELECT name FROM room_item_names WHERE room=? AND instr(name,' ' || ?) > 0 ORDER BY name").iterate(room, query));
    }
    // Aliases help find something the room already trades. They cannot seed its catalogue.
    if (query && choices.size < maxItemNames && starters.length) {
      const inRoom = this.db.prepare("SELECT 1 FROM room_item_names WHERE room=? AND name=?");
      for (const starter of starters) if (inRoom.get(room, starter.name)) add(starter);
    }
    if (!exactOnly && !choices.size && query.length >= 4) {
      const close = this.suggestRoomSpelling(room, query);
      if (close) add({ name: close, detail: "Similar name in this room" });
    }
    return { items: [...choices.values()] };
  }
  suggestRoomSpelling(room: string, name: string) {
    const query = resourceKey(name);
    if (!room || !this.isCatalogueItem(query) || query.length < 4) return null;
    if (this.db.prepare("SELECT 1 FROM room_item_names WHERE room=? AND name=?").get(room,query)) return null;
    const candidates = this.db.prepare("SELECT name FROM room_item_names WHERE room=? AND abs(length(name)-length(?))<=1");
    let best: string | null = null;
    for (const row of candidates.iterate(room,query)) {
      const term = String(row.name);
      if (!this.isCatalogueItem(term) || !closeRoomSpelling(query,term)) continue;
      if (best) return null;
      best = term;
    }
    return best;
  }
  listRooms(query:BrowseQuery & {createdBy?: string}={}) {
    const {q,offset,limit}=pageQuery(query,20),now=new Date().toISOString();
    const creatorFilter = query.createdBy ? ' AND EXISTS (SELECT 1 FROM room_requests c WHERE c.actor=? AND c.room_id=r.id)' : '';
    const values = query.createdBy ? [q, query.createdBy] : [q];
    const where=`${visibleRoomSql} AND instr(lower(r.name||' '||r.description),lower(?))>0${creatorFilter}`;
    const total=Number(this.db.prepare(`SELECT count(*) total FROM rooms r WHERE ${where}`).get(...values)!.total);
    const items=this.db.prepare(`SELECT r.id,r.name,r.description,(SELECT count(*) FROM offers o WHERE o.room=r.id AND ${roomActiveSql}) offerCount FROM rooms r WHERE ${where} ORDER BY r.rowid DESC LIMIT ? OFFSET ?`).all(now,...values,limit,offset) as unknown as (Room & {description:string;offerCount:number})[];
    return {items:items.map(item=>({...item,example:!!preparedRooms[item.id]})),total,offset,limit,hasNext:offset+items.length<total};
  }
  byIds(ids:string[],now=new Date().toISOString(),exampleRoom?:string) {
    if(!ids.length)return [];
    return readOrders(this.db.prepare(`SELECT o.id,o.room,o.actor,o.name,o.terms FROM offers o WHERE ${exampleRoom ? roomActiveSql : activeSql} AND o.id IN (${ids.map(()=>'?').join(',')})`).all(now,...ids)).filter(o=>!isExample(o)||o.room===exampleRoom);
  }
  private candidatePool(anchors:Order[],now:string) {
    const pool=new Map(anchors.map(o=>[o.id,o]));let limited=false;
    for(let round=0;round<24&&pool.size<200;round++){
      const allResources=[...new Set([...pool.values()].flatMap(o=>[...o.give,...o.need].map(l=>l.resource)))];
      if(!allResources.length)break;
      const resources=allResources.slice(0,512);limited ||= allResources.length>512;
      const ids=[...pool.keys()],remaining=200-pool.size;
      const rows=readOrders(this.db.prepare(`SELECT DISTINCT o.id,o.room,o.actor,o.name,o.terms FROM offers o JOIN offer_lots l ON l.offer_id=o.id WHERE ${activeSql} AND l.resource IN (${resources.map(()=>'?').join(',')}) AND o.id NOT IN (${ids.map(()=>'?').join(',')}) ORDER BY o.rowid DESC LIMIT ?`).all(now,...resources,...ids,remaining+1));
      limited ||= rows.length>remaining;
      for(const row of rows.slice(0,remaining))pool.set(row.id,row);
      if(!rows.length)break;
      if(round===23)limited=true;
    }
    return {orders:[...pool.values()],limited};
  }
  private insert(order: Order) {
    const { id, room, actor, name, ...terms } = order;
    const inserted = this.db
      .prepare("INSERT INTO offers(id,room,actor,name,terms) VALUES(?,?,?,?,?)")
      .run(id, room, actor, name, JSON.stringify(terms));
    const lotIndex = this.db.prepare("INSERT INTO offer_lots VALUES(?,?,?)");
    const catalogue = this.db.prepare(`INSERT INTO room_item_names(room,name,last_offer) VALUES(?,?,?)
      ON CONFLICT(room,name) DO UPDATE SET last_offer=excluded.last_offer`);
    for (const side of ["give", "need"] as const) for (const lot of terms[side]) {
      lotIndex.run(id, side, lot.resource);
      if (!isExample(order)) catalogue.run(room, lot.resource, inserted.lastInsertRowid);
    }
  }
  rememberReview(ref: string, members: Order[]) {
    const add = this.db.prepare("INSERT OR IGNORE INTO review_members(ref,offer) VALUES(?,?)");
    for (const order of members) add.run(ref, order.id);
  }
  private indexTrades(order: Order) {
    if (isExample(order)) return;
    const now = new Date().toISOString();
    const pool = this.candidatePool([order], now).orders;
    for (const fit of findFits(pool, { anchor: order.id, budget: 3000, now, personalPayments:this.personalPayments }).fits)
      this.rememberReview(fit.id, pool.filter(member => fit.orders.includes(member.id)));
    if (order.give.length !== 1 || order.need.length !== 1) return;
    // A popular item in other rooms must not crowd out a direct local exchange.
    const spellings = (word: string) => [word, word + "s", word.endsWith("s") ? word.slice(0, -1) : word];
    const direct = this.db.prepare(`SELECT o.id,o.room,o.actor,o.name,o.terms FROM offers o
      JOIN offer_lots gives ON gives.offer_id=o.id AND gives.side='give'
      JOIN offer_lots needs ON needs.offer_id=o.id AND needs.side='need'
      WHERE ${activeSql} AND o.room=? AND o.actor!=? AND json_array_length(o.terms,'$.give')=1 AND json_array_length(o.terms,'$.need')=1
      AND gives.resource IN (?,?,?) AND needs.resource IN (?,?,?)`);
    const currency = (resource: string) => this.isMonetary(resource);
    for (const row of direct.iterate(now, order.room, order.actor, ...spellings(order.need[0].resource), ...spellings(order.give[0].resource))) {
      const other = readOrders([row])[0], pair = [order, other];
      const fit = verifyFit(pair, now, this.personalPayments);
      if (fit) this.rememberReview(fit.id, pair);
      else if (directChange(order, other, currency, now) || directChange(other, order, currency, now))
        this.rememberReview([order.id, other.id].sort().join("~"), pair);
    }
  }
  backfillTradeReviews() {
    if (this.db.prepare("SELECT 1 FROM meta WHERE key='participant-reviews-v1'").get()) return;
    this.transaction(() => {
      const now = new Date().toISOString();
      const existing = readOrders(this.db.prepare("SELECT o.id,o.room,o.actor,o.name,o.terms FROM offers o WHERE " + activeSql).all(now));
      for (const order of existing) this.indexTrades(order);
      for (const { fit } of this.db.prepare("SELECT DISTINCT fit FROM votes").all()) {
        const members = this.byIds(fitMembers(String(fit)), now);
        if (verifyFit(members, now, this.personalPayments)?.id === fit) this.rememberReview(String(fit), members);
      }
      this.db.prepare("INSERT INTO meta VALUES('participant-reviews-v1')").run();
    });
  }
  // Caller owns the transaction and has checked the current open offer and its owner.
  replaceOpenOffer(original: Order, terms: Terms) {
    this.validateAssets(terms);
    const replacement = { ...original, ...terms, id: randomUUID() };
    this.withdraw(original.actor, original.id);
    this.insert({ id: replacement.id, room: original.room, actor: original.actor, name: original.name, ...terms });
    this.indexTrades(replacement);
    return replacement;
  }
  publish(actor: string, data: Record<string, unknown>) {
    const room = field(data.room, "room");
    this.room(room);
    const order = {
      id: randomUUID(),
      actor,
      room,
      name: field(data.name, "IF title", 80),
      ...parseTerms(data),
    };
    this.validateAssets(order);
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
              "This draft already published different terms. Return to the room to review that IF. Use Discard draft before writing a new one.",
            );
          return { ...order, id: String(previous.id) };
        }
      }
      if (order.until && order.until <= new Date().toISOString())
        throw new Conflict("Choose a future expiry.");
      this.insert(order);
      this.indexTrades(order);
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
  voters(id: string): string[] {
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
      if ([...ids].some(id => String(this.db.prepare('SELECT actor FROM offers WHERE id=?').get(id)?.actor ?? '').startsWith('sample-')))
        throw new Denied('Example participants cannot approve or send payments. Create your own IFs for a real exchange.');
      const members = this.byIds([...ids]);
      members.forEach(member => this.validateAssets(member));
      const fit = verifyFit(members, undefined, this.personalPayments);
      if (!fit || fit.id !== id)
        throw new Conflict("This Fit changed. Refresh the board.");
      if (!members.some((o) => o.actor === actor))
        throw new Denied("Only participants can approve.");
      this.rememberReview(id, members);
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
  agreementForMembers(ids: readonly string[]): Agreement | null {
    if (!ids.length || ids.length > 24) return null;
    const members = [...ids].sort().join("~");
    const record = this.db.prepare("SELECT record FROM deals WHERE id IN (?, ?, ?, ?, ?, ?)").get(
      members, "wallet:" + members, "ckb1:" + members, "wallet:ckb1:" + members, "ckb10:" + members, "wallet:ckb10:" + members,
    );
    return record ? JSON.parse(String(record.record)) as Agreement : null;
  }

  snapshot(actor:string,room?:string,proposalIds?:string[],query:BrowseQuery={}) {
    const {q,offset,limit}=pageQuery(query),now=new Date().toISOString();
    const roomInfo=room?this.room(room):null;
    const clauses=[roomInfo?.example ? roomActiveSql : activeSql],args:(string|number)[]=[now];
    if(room){clauses.push('o.room=?');args.push(room);}
    if(query.mine || query.personal){clauses.push('o.actor=?');args.push(actor);}
    if(q){clauses.push("(instr(lower(o.name),lower(?))>0 OR EXISTS(SELECT 1 FROM offer_lots l WHERE l.offer_id=o.id AND instr(lower(l.resource),lower(?))>0))");args.push(q,q);}
    const where=clauses.join(' AND ');
    const total=Number(this.db.prepare(`SELECT count(*) total FROM offers o WHERE ${where}`).get(...args)!.total);
    const page=readOrders(this.db.prepare(`SELECT o.id,o.room,o.actor,o.name,o.terms FROM offers o WHERE ${where} ORDER BY o.rowid DESC LIMIT ? OFFSET ?`).all(...args,limit,offset));
    const proposed=proposalIds&&proposalIds.length<=24?this.byIds(proposalIds,now,roomInfo?.example ? room : undefined):[];
    const candidate=proposalIds&&new Set(proposalIds).size===proposalIds.length&&proposed.length===proposalIds.length&&(!room||proposed.some(o=>o.room===room))&&(!proposed.some(isExample)||proposed.every(isExample))?verifyFit(proposed,now,this.personalPayments):null;
    const anchors=[...new Map([...page,...proposed].map(o=>[o.id,o])).values()];
    const pool=query.matches===false?{orders:anchors,limited:false}:this.candidatePool(anchors.filter(o=>!isExample(o)),now);
    const examples=anchors.filter(isExample);
    if(examples.length) pool.orders.push(...this.byIds(preparedOffers.filter(o=>o.room===room).map(o=>o.id),now,room));
    const found=query.matches===false?{fits:[],truncated:false}:findFits(pool.orders.filter(o=>!isExample(o)),{room,budget:3000,now,personalPayments:this.personalPayments});
    if (query.matches!==false && examples.length) found.fits.push(...findFits(pool.orders.filter(isExample),{room,budget:3000,now,personalPayments:this.personalPayments}).fits);
    const anchorIds=new Set(page.map(o=>o.id));
    const relevant=found.fits.filter(f=>f.orders.some(id=>anchorIds.has(id)));
    const fits=relevant.slice(0,12).map(f=>({...f,voters:this.voters(f.id)}));
    const needed=new Set([...page.map(o=>o.id),...proposed.map(o=>o.id),...fits.flatMap(f=>f.orders)]);
    const orders=[...new Map(pool.orders.filter(o=>needed.has(o.id)).map(o=>[o.id,o])).values()];
    const agreementOffset=pageQuery({offset:query.agreementOffset??0,limit:10}).offset;
    const dealClauses: string[] = [], dealArgs: string[] = [];
    if (room) { dealClauses.push("EXISTS(SELECT 1 FROM json_each(record,'$.members') m WHERE json_extract(m.value,'$.room')=?)"); dealArgs.push(room); }
    if (query.personal) { dealClauses.push("EXISTS(SELECT 1 FROM json_each(record,'$.members') m WHERE json_extract(m.value,'$.actor')=?)"); dealArgs.push(actor); }
    const dealWhere = dealClauses.length ? 'WHERE ' + dealClauses.join(' AND ') : '';
    const agreementTotal=Number(this.db.prepare(`SELECT count(*) total FROM deals ${dealWhere}`).get(...dealArgs)!.total);
    const agreements=this.db.prepare(`SELECT record FROM deals ${dealWhere} ORDER BY rowid DESC LIMIT 10 OFFSET ?`).all(...dealArgs,agreementOffset).map(r=>JSON.parse(String(r.record)) as Agreement);
    const saved = this.agreementForMembers(proposalIds ?? []);
    const selectedAgreement = saved && (!room || saved.members.some(order => order.room === room)) ? saved : null;
    const roomIds=[...new Set([...(room?[room]:[]),...orders.map(o=>o.room),...agreements.flatMap(a=>a.members.map(o=>o.room)),...(selectedAgreement?.members.map(o=>o.room)??[])])];
    const knownRooms=roomIds.length?this.db.prepare(`SELECT id,name FROM rooms WHERE id IN (${roomIds.map(()=>'?').join(',')})`).all(...roomIds) as unknown as Room[]:[];
    return {actor,room:roomInfo,rooms:knownRooms,orders,page:{ids:page.map(o=>o.id),total,offset,limit},fits,truncated:found.truncated||pool.limited||relevant.length>12,proposal:candidate?{...candidate,voters:this.voters(candidate.id)}:null,agreements,selectedAgreement,agreementPage:{total:agreementTotal,offset:agreementOffset,limit:10}};
  }

}
export interface Agreement {
  fit: Fit;
  members: Order[];
  acceptedAt: string;
}
export type Board = ReturnType<Store["snapshot"]>;
