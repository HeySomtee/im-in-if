import type { Lot } from "../matching/model.ts";
import { directChange, type DirectChange } from "../matching/direct-trade.ts";
import { verifyFit } from "../matching/search.ts";
import { fitMembers } from "../matching/fee.ts";
import { InputError } from "../matching/model.ts";
import type { Negotiation } from "./negotiation.ts";
import type { Store } from "./store.ts";

type State = "change" | "counter" | "review" | "shared" | "waiting-change" | "waiting-counter" | "sent" | "declined" | "approved" | "agreement";
export type TradeUpdate = {
  key: string; title: string; room: string; state: State;
  opening?: string; counter?: string; fit?: string; change?: DirectChange; gives?: Lot[]; gets?: Lot[];
};
const priority: State[] = ["counter", "review", "change", "shared", "declined", "waiting-counter", "waiting-change", "sent", "approved", "agreement"];

export function tradeInbox(store: Store, negotiations: Negotiation, actor: string, room?: string, offset = 0, archived?: (fit: string) => boolean) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000) throw new InputError("Invalid updates page.");
  const result = new Map<string, TradeUpdate>();
  const now = new Date().toISOString();
  const represented = new Set<string>();
  const threads = store.db.prepare(`SELECT n.id FROM openings n WHERE n.state='open'
    AND (n.owner=? OR EXISTS(SELECT 1 FROM json_each(n.members) m JOIN offers o ON o.id=m.value WHERE o.actor=?)
      OR EXISTS(SELECT 1 FROM counteroffers c WHERE c.opening=n.id AND c.author=?))
    AND (? IS NULL OR n.room=? OR EXISTS(SELECT 1 FROM json_each(n.members) m JOIN offers o ON o.id=m.value WHERE o.room=?))
    ORDER BY coalesce((SELECT max(c.created) FROM counteroffers c WHERE c.opening=n.id),n.created) DESC,n.rowid DESC`).all(actor, actor, actor, room ?? null, room ?? null, room ?? null);
  for (const row of threads) {
    const { opening, counters } = negotiations.get(actor, String(row.id));
    if (opening.stale && !opening.agreementId) continue;
    const own = opening.members.find(o => o.actor === actor);
    const pending = counters.find(c => c.canRespond);
    const sent = counters.some(c => c.author === actor && !c.stale && !c.expired && c.state === "pending");
    const declined = counters.some(c => c.author === actor && !c.stale && c.state === "declined");
    if (!own && (opening.agreementId || (!sent && !declined && opening.owner !== actor))) continue;
    let state: State = opening.owner === actor ? "sent" : "shared";
    if (declined) state = "declined";
    if (sent) state = "waiting-counter";
    if (own && opening.fit) state = store.voters(opening.fit.id).includes(actor) ? "approved" : "review";
    if (pending) state = "counter";
    if (opening.agreementId) state = "agreement";
    const key = opening.members.map(o => o.id).sort().join("~");
    const item: TradeUpdate = { key: opening.id, title: opening.title, room: own?.room ?? opening.reviewRoom,
      state, opening: opening.id, counter: pending?.id, fit: own ? opening.fit?.id : undefined };
    // Several independently shared proposals may have the same members and different counters.
    result.set("opening:" + opening.id, item);
    if (state === "counter" || state === "review" || state === "approved" || state === "agreement")
      represented.add(key);
  }

  const refs = store.db.prepare(`SELECT m.ref FROM offers o JOIN review_members m ON m.offer=o.id
    WHERE o.actor=? AND (? IS NULL OR EXISTS(SELECT 1 FROM review_members n JOIN offers p ON p.id=n.offer WHERE n.ref=m.ref AND p.room=?))
      AND NOT EXISTS(SELECT 1 FROM review_members n JOIN offers p ON p.id=n.offer WHERE n.ref=m.ref AND p.state='withdrawn')
    ORDER BY m.rowid DESC`).all(actor, room ?? null, room ?? null);
  for (const { ref } of refs) {
    const id = String(ref), ids = fitMembers(id), key = [...ids].sort().join("~");
    if (represented.has(key)) continue;
    const members = store.byIds(ids, now);
    const agreement = members.length === ids.length ? null : store.agreementForMembers(ids);
    const current = agreement?.members ?? members;
    if (current.length !== ids.length) continue;
    const own = current.find(o => o.actor === actor);
    if (!own) continue;
    const others = current.filter(o => o.actor !== actor);
    const title = others.map(o => o.name).join(" + ");
    const fit = agreement?.fit ?? verifyFit(current, now);
    if (fit) {
      const state = agreement ? "agreement" : store.voters(fit.id).includes(actor) ? "approved" : "review";
      result.set(key, { key, state, room: own.room, title, fit: fit.id,
        gives: fit.fee ? undefined : fit.transfers.filter(t => t.from === own.id), gets: fit.fee ? undefined : fit.transfers.filter(t => t.to === own.id) });
    } else if (others.length === 1) {
      const currency = (resource: string) => store.isMonetary(resource);
      const change = directChange(own, others[0], currency, now) ?? directChange(others[0], own, currency, now);
      if (change) result.set(key, { key, state: change.owner === own.id ? "change" : "waiting-change", room: own.room, title, change });
    }
  }
  const items = [...result.values()]
    .filter(item => item.state !== "agreement" || !item.fit || !archived?.(item.fit))
    .sort((a, b) => priority.indexOf(a.state) - priority.indexOf(b.state));
  const limit = 6;
  return { items: items.slice(offset, offset + limit), total: items.length, offset, limit,
    attention: items.filter(i => ["change", "counter", "review", "shared"].includes(i.state)).length };
}
export type TradeInbox = ReturnType<typeof tradeInbox>;

// The public board refresh never carries a private link. Only affected accounts refresh their inbox.
export function tradeAudience(store: Store, actor: string, route: string, input: Record<string, unknown>, result: unknown) {
  const audience = new Set([actor]), ids = new Set<string>();
  const saved = result && typeof result === "object" ? result as Record<string, unknown> : {};
  if (route === "/api/orders" && typeof saved.id === "string") ids.add(saved.id);
  if (route === "/api/withdraw" && typeof input.id === "string") ids.add(input.id);
  if (route === "/api/approve" && typeof input.id === "string") for (const id of fitMembers(input.id)) ids.add(id);
  if (route === "/api/trades/adjust" && typeof saved.fit === "string") {
    for (const id of fitMembers(saved.fit)) ids.add(id);
    if (typeof input.owner === "string") ids.add(input.owner);
  }
  const threads = new Set<string>();
  if (route.startsWith("/api/openings/")) {
    const id = route.endsWith("/counter") ? saved.opening : saved.id;
    if (typeof id === "string") threads.add(id);
    if (typeof saved.replacement === "string") ids.add(saved.replacement);
    if (typeof input.counter === "string") {
      const previous = store.db.prepare("SELECT target FROM counteroffers WHERE id=?").get(input.counter);
      if (previous) ids.add(String(previous.target));
    }
  }
  if (ids.size) {
    const members = JSON.stringify([...ids]);
    for (const row of store.db.prepare(`SELECT DISTINCT o.actor FROM review_members m JOIN review_members n ON n.ref=m.ref
      JOIN offers o ON o.id=n.offer WHERE m.offer IN (SELECT value FROM json_each(?))`).all(members)) audience.add(String(row.actor));
    for (const row of store.db.prepare(`SELECT id FROM openings o WHERE EXISTS(SELECT 1 FROM json_each(o.members) m WHERE m.value IN (SELECT value FROM json_each(?)))`).all(members)) threads.add(String(row.id));
  }
  if (threads.size) {
    const keys = JSON.stringify([...threads]);
    const participants = store.db.prepare(`SELECT owner actor FROM openings WHERE id IN (SELECT value FROM json_each(?))
      UNION SELECT f.actor FROM openings o,json_each(o.members) m JOIN offers f ON f.id=m.value WHERE o.id IN (SELECT value FROM json_each(?))
      UNION SELECT author FROM counteroffers WHERE opening IN (SELECT value FROM json_each(?))`).all(keys,keys,keys);
    for (const row of participants) audience.add(String(row.actor));
  }
  return audience;
}
