import { checkoutTransfers } from "../matching/checkout.ts";
import { InputError } from "../matching/model.ts";
import type { Agreement, Store } from "../server/store.ts";
import type { FiberAsset } from "./assets.ts";

const pageSize = 6;

/** Return only transfers with a verified movement of funds for this participant. */
export function walletHistory(store: Store, actor: string, assets: readonly FiberAsset[], offset: number) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000)
    throw new InputError("Invalid payment history page.");
  const hasOrders = !!store.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='currency_order_receipts'").get();
  const orderRows = hasOrders ? `
    UNION ALL
    SELECT r.id, r.kind, r.hash, r.verifiedAt, NULL, r.asset, r.amount
    FROM currency_order_receipts r JOIN currency_held_orders o ON r.id = o.id
    WHERE r.status = 'paid' AND r.verifiedAt IS NOT NULL AND r.kind IN ('deposit','payout','refund')
      AND ((r.role = 'customer' AND o.customer = $actor) OR (r.role = 'provider' AND o.provider = $actor))
  ` : "";
  const rows = store.db.prepare(`
    SELECT i.agreement, i.leg, i.hash, i.verified, d.record, NULL AS asset, NULL AS amount
    FROM checkout_invoices i JOIN deals d ON d.id = i.agreement
    WHERE i.verified IS NOT NULL AND i.state IN ('paid','proven') AND (
      (i.state = 'paid' AND i.leg LIKE 'fee-%') OR
      (i.state = 'proven' AND i.leg LIKE 'payout-%')
    ) AND EXISTS (
      SELECT 1 FROM json_each(d.record, '$.members') m
      WHERE m.value ->> '$.actor' = $actor AND (
        (i.leg LIKE 'fee-%' AND m.value ->> '$.id' = substr(i.leg, 5)) OR
        (i.leg LIKE 'payout-%' AND m.value ->> '$.id' IN (
          json_extract(d.record, '$.fit.transfers[' || substr(i.leg, 8) || '].from'),
          json_extract(d.record, '$.fit.transfers[' || substr(i.leg, 8) || '].to')
        ))
      )
    )
    ${orderRows}
    ORDER BY verified DESC, hash ASC, agreement ASC LIMIT $limit OFFSET $offset
  `).all({ $actor: actor, $limit: pageSize + 1, $offset: offset });
  const items = rows.slice(0, pageSize).map(row => {
    if (row.record === null) {
      const asset = JSON.parse(String(row.asset)) as FiberAsset;
      const kind = row.leg as "deposit" | "payout" | "refund";
      return {
        source: "currency-order" as const, id: String(row.agreement), room: null, key: kind, hash: String(row.hash),
        verifiedAt: String(row.verified), amount: String(row.amount), kind,
        direction: kind === "deposit" ? "sent" as const : "received" as const,
        counterparty: "Currency exchange escrow", asset, resource: asset.resource,
      };
    }
    const agreement = JSON.parse(String(row.record)) as Agreement;
    const transfer = checkoutTransfers(agreement.fit).find(t => t.key === row.leg)!;
    const sender = agreement.members.find(m => m.id === transfer.from)!;
    const receiver = agreement.members.find(m => m.id === transfer.to);
    const sent = sender.actor === actor;
    return {
      source: "fit" as const, id: agreement.fit.id, room: sender.room, key: transfer.key, hash: String(row.hash),
      verifiedAt: String(row.verified), amount: transfer.quantity, kind: transfer.kind,
      direction: sent ? "sent" as const : "received" as const,
      counterparty: transfer.kind === "protocol-fee" ? "I’m In If treasury" : sent ? receiver!.name : sender.name,
      asset: assets.find(asset => asset.resource === transfer.resource) ?? null, resource: transfer.resource,
    };
  });
  return { items, hasMore: rows.length > pageSize, pageSize };
}
export type WalletHistoryPage = ReturnType<typeof walletHistory>;
