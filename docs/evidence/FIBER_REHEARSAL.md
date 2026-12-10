# Verified local Fiber rehearsal

December 10, 2026 · CKB testnet · Fiber v0.11.0-rc1 · account release `ebcf6badbd07f2c4a872c272dc09bed9791c74ec`.

The owner explicitly authorized these two transfers. The existing approved agreement and original paired participants were reused; no substitute or duplicate payment was created. The obligation was a **synthetic demo laptop handover**, not an actual delivery.

| Bound leg | Amount | Sender | Recipient | Routing fee |
| --- | --- | --- | --- | --- |
| Gross payout | 1,210 CKB | Success | Paid | 0 |
| Protocol success fee, after both completion confirmations | 10 CKB | Success | Paid | 0 |

The recipient retains 1,200 CKB. [Sanitized receipts](fiber-testnet-receipts-20261210.json) contain the agreement, leg IDs, payment hashes, public node keys, exact amounts and verification times. They contain no preimages, node secrets or cookies. Each receipt proves only its own independent payment. Participant completion assertions do not prove delivery; the sequence is not atomic.

The app was restarted with the same rehearsal database. Read-only browser/API checks recovered both paid receipts and the completed state without any new payment authorization. The screenshot and responsive checks are in [the settlement study](../design/studies/currency-settlement.md).

A later [read-only readiness check](fiber-testnet-readiness-20261210.json) used `send_payment` with `dry_run: true` for 1 CKB, found a zero-fee route and read the payer channel. This did not send funds or reserve liquidity. It is separate from the two transfers above.

Do not rerun a send to reproduce these receipts. On the original machine, use the existing agreement or `npm run fiber:observe -- <payment-hash>` with its original sender/recipient RPC endpoints. A fresh checkout has neither the private nodes nor their database. Use [setup](../FIBER_SETUP.md) for a new explicitly authorized testnet rehearsal.

Actual USDT/USDC issuance, token liquidity and cross-currency Fiber transfers remain unverified. Token settlement tests and browser journeys use clearly synthetic fixtures; they are not part of this real receipt evidence.
