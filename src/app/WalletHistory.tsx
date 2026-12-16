import { useState } from "react";
import type { WalletHistoryPage } from "../payments/wallet-history";
import { Action } from "../design/system";
import { fitUrl, useRemote } from "./navigation";
import { shortAssetAmount } from "./asset-display";
import "./trade-surfaces.css";

const localTime = new Intl.DateTimeFormat(undefined, {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
});

export function WalletHistory({ address }: { address: string }) {
  const [offset, setOffset] = useState(0);
  const { data, error, refresh } = useRemote<WalletHistoryPage>("checkout/history?offset=" + offset);
  return <section className="wallet-history" aria-labelledby="wallet-history-title">
    <div className="wallet-history-heading"><h2 id="wallet-history-title">Payment history</h2><span>Verified receipts</span></div>
    {error && <div className="wallet-history-retry"><p role="alert">Payment history is unavailable.</p><Action onClick={refresh}>Try again</Action></div>}
    {!data && !error && <p role="status">Loading receipts…</p>}
    {data && <>
      {!data.items.length && <p>{offset ? "No older receipts." : "Your first verified payment will appear here."}</p>}
      {!!data.items.length && <ul className="wallet-history-list">
        {data.items.map(item => {
          const incoming = item.direction === "received";
          const order = item.source === "currency-order";
          const title = order ? {deposit: "Exchange deposit", payout: "Exchange payout", refund: "Exchange refund"}[item.kind]
            : item.kind === "protocol-fee" ? "Success fee collected" : incoming ? "Payment received" : "Payment sent";
          const href = order ? "/wallet?order=" + encodeURIComponent(item.id) + "&receipt=1" :
            "/wallet?fit=" + encodeURIComponent(item.id) + "&receipt=1&back=" + encodeURIComponent(fitUrl(item.room, item.id));
          return <li key={item.id + ":" + item.hash}>
            <a href={href}>
              <span className="wallet-history-event"><strong>{title}</strong><span>{item.counterparty}</span></span>
              <span className="wallet-history-amount" data-incoming={incoming}><strong>
                {incoming ? "+" : "−"}{item.asset ? shortAssetAmount(item.amount, item.asset) : item.amount + " base units"}
              </strong><time dateTime={item.verifiedAt}>{localTime.format(new Date(item.verifiedAt))}</time></span>
            </a>
          </li>;
        })}
      </ul>}
      {(offset > 0 || data.hasMore) && <nav aria-label="Payment history pages">
        {offset > 0 && <Action onClick={() => setOffset(Math.max(0, offset - data.pageSize))}>Newer receipts</Action>}
        {data.hasMore && <Action onClick={() => setOffset(offset + data.pageSize)}>Older receipts</Action>}
      </nav>}
    </>}
    <a className="wallet-chain-history" href={"https://pudge.explorer.nervos.org/address/" + encodeURIComponent(address)}
      target="_blank" rel="noreferrer">View on-chain transactions <span aria-hidden="true">↗</span><span className="sr-only"> in the CKB testnet explorer, opens in a new tab</span></a>
  </section>;
}
