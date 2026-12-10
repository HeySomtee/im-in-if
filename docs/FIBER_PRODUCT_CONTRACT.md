# Fiber settlement and fee contract

Owner-confirmed policy, 8 December 2026:

- Posting IFs is free.
- One flat **10 CKB** protocol fee applies to a successfully completed Fit with a native CKB payout. Unsettled Fits and exchanges without a CKB payout carry no fee.
- The primary CKB recipient pays from their gross payout. Jules is that recipient in the laptop story; the repair shop contributes to completing the Fit.
- Before approval, display gross payout, 10 CKB fee and net payout. A minimum of **1,200 CKB net requires 1,210 CKB gross**. The matcher reserves the fee and checks the original minimum against net.
- For generic multi-recipient Fits, primary means the largest requested CKB minimum, with immutable IF ID breaking ties. Secondary recipients retain their full minima. This deterministic selection is disclosed through the named fee quote.

CKB is the asset; Fiber is the payment network. Routing fees are separate. This demo permits **zero routing fee** ; the verified rehearsal uses direct channels. It never silently converts USD or another resource into CKB. Enter `CKB` with at most eight decimals; storage uses integer `ckb shannon`. The original USD preview remains illustrative and incurs no protocol fee.

## Approval, payouts and completion

1. Verify a proposal using immutable stored IFs, reserve 10 CKB in the primary recipient's gross requirement, and show the quote before each participant approves.
2. Record unanimous approval. The `ckb10:` Fit identity versions fee-bearing terms; old pending approvals cannot approve the new quote. Previously recorded agreements are preserved without retroactive fees.
3. Derive each configured exact-asset leg from the persisted transfer plan. The recipient prepares an invoice. The payer explicitly authorizes its exact amount, recipient IF/node, payment hash and routing allowance.
4. Save the hash and secret preimage before invoice creation, and save the send attempt before RPC. Recover using the same hash after lost responses or restart. An uncertain result blocks another send. Only a definitively failed attempt with an open invoice may retry that invoice.
5. Mark a receipt paid only when the pinned sender reports Success and the recipient reports Paid for the bound invoice and a zero routing fee. Persist node keys, network/version, statuses and verification time. Never expose preimages or node credentials.
6. Once all monetary payouts are verified, each participant confirms that the synthetic/demo exchange or real agreed obligations have completed. These confirmations are assertions, not independent proof of delivery.
7. Only then may the primary recipient prepare and explicitly authorize the separate 10 CKB treasury invoice. No fee is taken merely for posting, finding, connecting or approving a Fit.

Payout and fee are sequential independent payments. The recipient initially receives gross and sends the fee afterward; there is no automatic deduction, escrow or atomic swap. A recipient could decline that later authorization. The app must not claim trustless enforcement or atomic physical fulfillment.

## Wallets and custody boundary

The CKB wallet chooser uses CCC adapters for JoyID, UTXO Global, REI, OKX, UniSat, Xverse and compatible EVM wallets. Availability depends on browser providers and wallet network support. Connections expose a testnet address and on-chain balance; optional, nonce-bound ownership proofs are verified on the server. A wallet ownership proof does not authorize a transfer. Account link/sign-in uses a distinct challenge and confirmation; see [account access](ACCOUNTS.md).

Fiber currently uses separately paired, server-operated local testnet nodes. Connecting a CKB wallet does not fund a channel or turn those nodes into a self-custodial wallet. External wallet channel funding/signing is not implemented. Do not present wallet connection as a completed Fiber payment.

## RPC and evidence

Pinned node: Fiber v0.11.0-rc1. The installed real nodes settle native CKB and the official testnet cWBTC identity. The latter now has actual provider-driven two-asset receipt evidence, alongside synthetic failure/recovery fixtures. The server accepts loopback RPC, checks node identity/chain/version, and rejects duplicate node identities/endpoints. Paid receipts remain visible without live configuration. Observational polling does not queue behind already-running work.

See [local setup](FIBER_SETUP.md), [wallet support](WALLETS.md) and [current status](STATUS.md). Source: [pinned RPC](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc1/crates/fiber-lib/src/rpc/README.md), [Fiber overview](https://www.fiber.world/docs).

## Requested cross-asset Fits

The owner wants CKB contributions with USDT received by the IF creator. This is recorded in [asset support](ASSET_SUPPORT.md). It requires a verified asset and conversion provider; the exact-asset/provider settlement path is implemented, but this local deployment has no verified USDT/USDC issuance or funded token route. Preserve exact per-asset minima and existing fee policy. No app balance or automatic currency conversion is implied.

## Assets, routes and recovery

An operator-configured token binds its CKB testnet network, complete type script and integer precision. Canonical resources are derived from that identity, not the display symbol. Reserved symbols—including configured aliases—cannot enter the database as ordinary barter resources. Every monetary leg in a multi-person provider Fit is checked, including assets outside the quoted pair.

Provider currency-Fit approvals check every monetary route with Fiber dry-run. Ordinary Fit approval commits terms without checking routes. Every live payment checks its own route within the zero-fee allowance immediately before sending. A successful dry-run reserves nothing. Channel balances are informative; they do not prove a future payment will succeed. `/#network` shows configured assets and only the current participant’s paired channels.

The recipient may explicitly renew an expired invoice **only** after both bound nodes establish that it was never sent. Previous hashes remain in history; duplicate renewals recover the same replacement. Lost invoice-creation replies can recover the expired original before renewal. Any prior send, pending or uncertain outcome blocks replacement. Previously sent terminal-failed invoices that subsequently expire still need operator diagnosis; they are not automatically replaced.

No-money barter agreements finish through each participant’s completion confirmation and carry no protocol fee. Unsupported monetary obligations block completion rather than being treated as barter.

Actual evidence: [authorized native-CKB rehearsal](evidence/FIBER_REHEARSAL.md) and [provider cWBTC rehearsal](evidence/CWBTC_REHEARSAL.md). Code/test evidence: [exact-asset regressions](../tests/asset-settlement.test.ts).
