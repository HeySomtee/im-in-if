import type { Order } from "../matching/model.ts";
import { parseTerms } from "../matching/model.ts";

export const rooms = [
  { id: "exchange", name: "Laptop exchange", description: "Trade laptops, accessories and repair services." },
  { id: "concert", name: "Saturday at the hall", description: "Bring together seats, services and contributions for a Saturday event." },
];
function offer(
  id: string,
  room: string,
  name: string,
  give: Record<string, number>,
  need: Record<string, number>,
): Order {
  const lots = (items: Record<string, number>) =>
    Object.entries(items).map(([resource, quantity]) => ({
      resource,
      quantity,
    }));
  return {
    id,
    room,
    name,
    actor: "sample-" + id,
    ...parseTerms({ give: lots(give), need: lots(need) }),
  };
}
export const offers = [
  offer(
    "sam",
    "exchange",
    "Sam · ThinkPad wanted",
    { "usd cent": 45000 },
    { thinkpad: 1 },
  ),
  offer(
    "maya",
    "exchange",
    "Maya · Dell upgrade",
    { thinkpad: 1, "usb-c dock": 1, "usd cent": 30000 },
    { dell: 1 },
  ),
  offer(
    "ari",
    "exchange",
    "Ari · MacBook upgrade",
    { dell: 1, "usd cent": 40000 },
    { macbook: 1 },
  ),
  offer(
    "jules",
    "exchange",
    "Jules · MacBook available",
    { macbook: 1 },
    { "usd cent": 120000 },
  ),
  offer(
    "shop",
    "exchange",
    "Repair shop · spare dock",
    { "usd cent": 5000 },
    { "usb-c dock": 1 },
  ),
  offer(
    "lee",
    "exchange",
    "Lee · alternate buyer",
    { "usd cent": 50000 },
    { thinkpad: 1 },
  ),
  offer(
    "venue",
    "concert",
    "Venue · 40-seat threshold",
    { "sat hall seat": 40 },
    { "sat hall admission credit": 40 },
  ),
  offer(
    "group",
    "concert",
    "Fan club · 32 admissions",
    { "sat hall admission credit": 32 },
    { "sat hall seat": 32 },
  ),
];
