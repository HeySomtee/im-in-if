import { field, InputError } from "../matching/model.ts";
import type { HeldCurrencyOrders } from "../market/held-orders.ts";
import { NotFound } from "./store.ts";

/** Caller establishes the session, invitation, same-origin mutation checks and request budget. */
export async function currencyOrderApi(
  orders: HeldCurrencyOrders,
  actor: string,
  method: string,
  url: URL,
  input: Record<string, unknown> = {},
) {
  if (method === "GET" && url.pathname === "/api/currency-orders/order")
    return orders.current(actor, field(url.searchParams.get("id"), "order"));
  if (method !== "POST") throw new InputError("Choose a supported currency order operation.");
  switch (url.pathname) {
    case "/api/currency-orders/start":
      return orders.start(actor, input);
    case "/api/currency-orders/approve":
      return orders.approve(actor, input);
    case "/api/currency-orders/deposit":
      return orders.deposit(actor, input);
    case "/api/currency-orders/destination":
      return orders.destination(actor, input);
    case "/api/currency-orders/cancel":
      return orders.cancel(actor, input);
    case "/api/currency-orders/sync":
      return orders.sync(actor, field(input.id, "order"));
    default:
      throw new NotFound("This currency order operation is unavailable.");
  }
}
