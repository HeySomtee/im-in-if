import type { Lot, Order } from "../matching/model.ts";
import { verifyFit } from "../matching/search.ts";

export const PREVIEW_PROPOSAL = "laptop-exchange";
const cash = (dollars: number): Lot => ({ resource: "usd cent", quantity: dollars * 100 });
const item = (resource: string): Lot => ({ resource, quantity: 1 });
const order = (id: string, name: string, give: Lot[], need: Lot[]): Order => ({
  id, name, actor: id, room: PREVIEW_PROPOSAL, give, need, from: null, until: null,
});

/** Sample terms use the same integer-unit contract and verifier as stored IFs. */
export function previewOrders(connected: boolean, bid: number): Order[] {
  return [
    order("sam", "Sam", [cash(450)], [item("thinkpad")]),
    order("maya", "Maya", [item("thinkpad"), ...(connected ? [item("usb-c dock")] : []), cash(300)], [item("dell")]),
    order("ari", "Ari", [item("dell"), cash(400)], [item("macbook")]),
    order("jules", "Jules", [item("macbook")], [cash(1200)]),
    ...(connected ? [order("shop", "Repair shop", [cash(bid)], [item("usb-c dock")])] : []),
  ];
}

export function assessPreviewProposal(orders: Order[]) {
  const total = (side: "give" | "need") => orders.flatMap(order => order[side])
    .filter(lot => lot.resource === "usd cent").reduce((sum, lot) => sum + lot.quantity, 0);
  return { fit: verifyFit(orders), cashGap: Math.max(0, total("need") - total("give")) / 100 };
}
