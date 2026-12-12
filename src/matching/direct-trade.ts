import type { Order } from "./model.ts";
import { verifyFit } from "./search.ts";

// Spelling is a suggestion for an owner to explicitly adopt. The matcher always uses exact units.
function relatedItem(left: string, right: string) {
  if (left === right) return true;
  const [short, long] = left.length < right.length ? [left, right] : [right, left];
  return /^[a-z][a-z -]*$/.test(short) && !short.endsWith("s") && long === short + "s";
}
export function directChange(owner: Order, peer: Order, isCurrency: (resource: string) => boolean, now?: string) {
  if (owner.room !== peer.room || owner.actor === peer.actor ||
      [owner, peer].some(o => o.actor.startsWith("sample-") || o.give.length !== 1 || o.need.length !== 1)) return null;
  const before = owner.give[0], after = peer.need[0], receive = owner.need[0], payment = peer.give[0];
  if ([before, after, receive, payment].some(lot => isCurrency(lot.resource) || /^(?:ckb shannon|usd cent)$/.test(lot.resource))) return null;
  if (receive.resource !== payment.resource || receive.quantity > payment.quantity || !relatedItem(before.resource, after.resource)) return null;
  if (before.resource === after.resource && before.quantity >= after.quantity) return null;
  if (!verifyFit([{ ...owner, give: [after] }, peer], now)) return null;
  return { owner: owner.id, peer: peer.id, before, after, receive };
}
export type DirectChange = NonNullable<ReturnType<typeof directChange>>;
