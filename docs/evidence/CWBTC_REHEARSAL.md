# Provider reservation to actual multi-asset Fiber receipts

Observed December 10, 2026 on Windows, Node 24.14.0 and pinned Fiber v0.11.0-rc1. The owner explicitly authorized one bounded testnet rehearsal. This is actual Fiber testnet execution with synthetic counterparties and test tokens, not a mocked adapter or evidence of customer demand.

## What completed

A provider accepted CKB and offered official testnet cWBTC. The application fetched independent CoinGecko/CoinPaprika BTC and CKB references, quoted 100 CKB for **0.00000321 test cWBTC**, reserved its shared inventory, generated a two-person Fit, checked both exact-asset routes and recorded each participant's approval. The provider fee was 0%.

| Bound payment | Amount | Verified sender / recipient |
| --- | --- | --- |
| Provider → requester | 321 cWBTC base units (8 decimals) | Success / Paid |
| Requester → provider | 110 test CKB gross | Success / Paid |
| Provider → treasury after completion confirmations | 10 test CKB | Success / Paid |

The provider retains 100 CKB net. All three routing fees were zero. [Sanitized machine-readable receipts](cwbtc-receipts.json) bind exact scripts, network, amounts, hashes, node identities and timestamps. Repeated inventory reconciliation leaves capacity at 999,999,679 base units and the reservation fulfilled; it does not deduct twice.

The existing fee peer had to reconnect after a node restart. The preflight stopped the fee before sending. Recovery verified no sender payment and an Open recipient invoice, then reused that exact invoice after the route recovered. Neither successful payout was replayed. The prior [1,210 CKB rehearsal](FIBER_REHEARSAL.md) remains a separate completed agreement.

On December 10 at 19:41 UTC, all three existing nodes and the app were restarted from their current local state. Each of these three bound hashes still had sender Success and recipient Paid; the application retained all three paid receipts. This was read-only verification with zero new sends. It does not establish Windows-to-Linux migration.

## Asset and funding provenance

The [official cWBTC guide](https://www.fiber.world/docs/build/cwbtc-payment) and [faucet guide](https://faucet-cwbtc.ckb.dev/guide.html) identify an eight-decimal test token with **no monetary value**. It is not USDT, USDC, redeemable BTC or proof of a live cWBTC market. BTC market prices are a clearly labeled demonstration reference only.

The official faucet delivered 100 test cWBTC. A single private channel funded 10 test cWBTC with 370 test CKB capacity and 1,118 shannon (0.00001118 CKB) setup fee, within the authorized 500 CKB reserve / 1 CKB setup limits. The exact type-script dependency was independently checked live on CKB testnet. The committed funding transaction and exact script are in the receipt file.

## Reproduce safely

Run `npm run check` for deterministic asset, price, inventory, retry and restart regressions. To inspect this completed rehearsal, use its existing participant accounts and receipt route; refreshing status is read-only and needs no new payment. Do not run the private authorization script or create another transfer merely to reproduce this document.

A new live rehearsal requires its own explicit authorization and funded exact-asset channels. The checked app path is provider quote → reserve → currency Fit → each approval → recipient invoices → each payer authorization → both payouts verified → completion confirmations → separate fee → inventory reconciliation. The price calculator and reservation alone send nothing.

## Boundaries

Payments are sequential and non-atomic; one leg can complete before another fails. Completion confirmations assert the synthetic exchange, not physical delivery. A market reference does not supply liquidity. The original transfers ran on the Windows rehearsal nodes. On December 12 the migrated nodes on Render returned Success and Paid for the same three hashes, and the hosted phone view displayed all three receipts. A fresh swap originating on Render and genuine USDT/USDC routes still lack live proof. This December 10 run used operator-funded channels. The [current personal-wallet guide](../WALLETS.md#fund-a-personal-payment-wallet) covers customer funding on the later release.
