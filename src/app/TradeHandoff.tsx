import { useRef, useState } from "react";
import type { TradeInbox, TradeUpdate } from "../server/trade-inbox";
import type { Lot } from "../matching/model";
import { Action, amount } from "../design/system";
import { ErrorNotice, Pagination, api, fitUrl, updateQuery } from "./navigation";
import "./trade-handoff.css";

function formatLots(lots: Lot[]) {
  const totals = new Map<string, number>();
  for (const lot of lots) totals.set(lot.resource, (totals.get(lot.resource) ?? 0) + lot.quantity);
  return new Intl.ListFormat("en").format([...totals].map(([resource, quantity]) => amount({resource, quantity})));
}
function Update({ item }: { item: TradeUpdate }) {
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  const request = useRef(crypto.randomUUID());
  const { state, change } = item;
  const ownChange = state === "change" && change;
  const heading = state === "change" ? "One change would make this trade work" : state === "waiting-change" ? "Waiting for the other offer to match" :
    state === "review" ? "Your trade is ready to review" : state === "counter" ? "Someone proposed a change to your offer" :
    state === "approved" ? "You approved this trade" : state === "agreement" ? "Everyone agreed" :
    state === "sent" ? "Your proposal is shared" : state === "declined" ? "Your counteroffer was declined" :
    state === "waiting-counter" ? "Your counteroffer was sent" : "A proposal includes your offer";
  const opening = "#openings/" + encodeURIComponent(item.opening ?? "");
  const href = state === "counter" ? opening + "?" + new URLSearchParams({counter: item.counter!}) :
    item.fit && ["review","approved","agreement"].includes(state) ? fitUrl(item.room, item.fit) : opening;
  const label = state === "review" ? "Review Fit" : state === "approved" ? "View approvals" : state === "agreement" ? "View agreement" :
    state === "counter" ? "Review counteroffer" : "Open proposal";
  async function adjust() {
    if (!ownChange || saving) return;
    setSaving(true); setError("");
    try {
      const result = await api<{room: string; fit: string}>("trades/adjust", {
        owner: ownChange.owner, peer: ownChange.peer, resource: ownChange.after.resource,
        quantity: ownChange.after.quantity, requestId: request.current,
      });
      location.hash = fitUrl(result.room, result.fit);
    } catch (err) { setError((err as Error).message); } finally { setSaving(false); }
  }
  return <li className="trade-handoff-row"><div className="trade-handoff-copy">
    <h3>{heading}</h3>
    {ownChange ? <p>Update your posted offer from {ownChange.before.quantity} × {ownChange.before.resource} to <strong>{amount(ownChange.after)}</strong> for <strong>{amount(ownChange.receive)}</strong>. Trades using the old terms will need a fresh review.</p> :
      state === "waiting-change" && change ? <p>You asked for <strong>{amount(change.after)}</strong>. The other person currently offers {change.before.quantity} × {change.before.resource}. You’ll see the Fit here if they update their offer.</p> :
      item.gives?.length && state === "review" ? <p>You give <strong>{formatLots(item.gives)}</strong> and receive <strong>{formatLots(item.gets ?? [])}</strong>.</p> :
      <p>{state === "approved" ? "Waiting for the remaining approvals. The agreement will appear here." :
        state === "sent" ? "Everyone whose offer you included can open this proposal in My trades." :
        state === "declined" ? "The original offer stays open. You can review its terms or suggest a different change." :
        state === "waiting-counter" ? "The offer owner can review it in My trades. Their response will appear here." :
        state === "counter" ? "Compare the proposed terms and choose whether to accept them." :
        state === "agreement" ? "The approved transfers are saved for each participant." :
        state === "review" ? "Read the exact transfers before you approve." : "Open the shared terms to see what this trade still needs."}</p>}
    <small>{item.title}</small>
  </div>{ownChange ? <Action primary disabled={saving} onClick={() => void adjust()}>{saving ? "Updating offer…" : "Offer " + amount(ownChange.after)}</Action> :
    state !== "waiting-change" && <a className={`ui-action${["counter","review","shared"].includes(state) ? " ui-primary" : ""}`} href={href}>{label}</a>}
    {error && <ErrorNotice message={error}/>}
  </li>;
}
export function TradeHandoff({ inbox, compact = false }: { inbox: TradeInbox; compact?: boolean }) {
  if (!inbox.total) return null;
  const items = compact ? inbox.items.slice(0, 1) : inbox.items;
  return <section className="trade-handoff" aria-label="Trade updates">
    <h2 className="sr-only">Trade updates</h2>
    <ul>{items.map(item => <Update key={item.key + item.state} item={item}/>)}</ul>
    {compact && inbox.total > 1 && <a className="handoff-more" href="#me">See all trade updates</a>}
    {!compact && (inbox.total > inbox.limit || inbox.offset > 0) && <Pagination {...inbox} change={offset => updateQuery({updatesOffset: offset})}/>}
  </section>;
}
