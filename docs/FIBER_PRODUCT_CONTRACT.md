# Fiber checkout and success fee

Joining, signing in, posting an IF and finding a Fit are free. The treasury earns **1 CKB once** when a Fit with a native CKB payout completes. Barter and token-only Fits carry zero protocol fee. A currency provider may separately charge up to 5% for exchanging currencies. Any CKB on-chain funding or channel fee belongs to that network operation.

## What everyone approves

The primary CKB recipient is the participant with the largest requested CKB minimum. Equal minima are resolved using the immutable IF ID. Before approval, the matcher checks that contributions cover this recipient’s minimum **after** the success fee. Other recipients keep their full minima.

| Jules asks to keep | Buyer must supply | Direct Fiber payout to Jules | Buyer reserves for the treasury |
| --- | --- | --- | --- |
| 1,200 CKB | 1,201 CKB | 1,200 CKB | 1 CKB |

Jules approves that split before a wallet is asked to pay. If several people fund Jules, the checkout takes fee shares from the largest contributions first. Those shares sum to 1 CKB. A new monetary agreement carries the `wallet:` version in its identity. Existing 10 CKB agreements, signed quotes and receipts retain the fee they disclosed. A new proposal requires fresh approvals under the 1 CKB policy.

## Following a payment in the wallet

A Fit or exchange opens in a centered dialog. Press Escape or use the close control to minimize it. The status at the bottom reopens the same payment. Keep the browser wallet online during settlement. Closing the dialog does not cancel the order, release funds or approve another transfer.

When a checkout finishes, dismiss its update with **Dismiss payment update**. A verified payment stays under **Payment history**. Select a row to inspect its receipt. A refund in progress stays visible until the service confirms a final outcome.

## From approval to receipt

Before the payout invoice is disclosed, its recipient chooses the issuing wallet. A signed invoice from a separately running Fiber node allows the participant to leave the app until handover. A browser-issued invoice needs its original browser node reachable during delivery. The recipient can return later to confirm physical handover. A disclosed invoice stays bound to the original payee, amount, asset and hash. Recovery after expiry still requires both participants’ checks.

1. Everyone approves the exact transfers. Each contributor uses their own funded testnet wallet. A conversion provider pays the outgoing asset from their own channels.
2. The treasury creates a Fiber hold invoice for each fee share. Each contributing payer explicitly authorizes its reserve. The service waits for the treasury node to report **Received** on every hold before presenting a payout invoice to a payer. A reserved fee is still pending.
3. Each unlocked receiving wallet creates a signed invoice with the correct network, asset, amount, payee and agreement-specific reference. Each payer authorizes a matching invoice in their wallet. The built-in wallet runs a zero-routing-fee dry run before sending. If Fiber cannot find a path, the wallet can ask the app peer for a verified final-hop channel to the invoice recipient and preview the same invoice with that hint. The hint requires a ready channel for the exact asset, enough outbound balance and a zero forwarding fee. If the result is uncertain, the wallet checks the original hash before any further action.
4. A payout proof must contain a preimage that matches the invoice’s SHA-256 hash. A hash or a screenshot alone cannot mark a payout as proven. The receiving browser wallet checks its own **Paid** invoice before the recipient confirms their exchange. Independent wallets can submit the corresponding invoice and payment proof through **Use another Fiber wallet**. Choose **Show payment invoice** to access the payment request.
5. All participants confirm that their agreed exchange is complete. The treasury then releases the secret for each held fee, and the service records completion only after the treasury reports **Paid** for every share. A restart resumes authorized collection against the original hashes.

Settling one leg leaves the other legs independent. Physical delivery requires the participants’ confirmation. During an unfinished Fit, treasury collection is blocked. Before a payout invoice has been disclosed, **Cancel checkout** can release the unused reservation. If a payout might already be in flight, keep its original hash and check its wallet or treasury record. A hold may outlast an interruption while Fiber resolves it. If a disclosed payout invoice expires, the payer and recipient can both inspect the original hash, confirm the terminal unpaid outcome and explicitly authorize replacement through **Recover an expired payment**. [Checkout service](../src/payments/personal.ts) · [Fee allocation and recovery tests](../tests/personal-checkout.test.ts) · [Fiber hold invoices](https://www.fiber.world/docs/build/hold-invoice)

## Supported assets and evidence

The release uses native test CKB and configured UDTs such as official test cWBTC. UDT identity includes the testnet network, complete type script and base-unit precision. Quotes use market references and declared inventory. Each payer needs a funded route in the exact asset being sent. A provider’s reservation becomes spent inventory once the personal checkout completes and the provider inventory is reconciled. Genuine USDT or USDC requires its own verified testnet identity and liquidity. [Asset support](ASSET_SUPPORT.md) · [Provider workflow](PROVIDER_IFS.md)

December 10’s operator-funded checkout sent gross to the recipient and used a separate recipient-authorized fee payment after completion. Those native and cross-currency receipts show both of the original node statuses. Personal checkout displays its own payout-proof and treasury-receipt evidence. See the dated runs for what actually moved, and STATUS for fresh wallet-verification results. [Native rehearsal](evidence/FIBER_REHEARSAL.md) · [Cross-currency rehearsal](evidence/CWBTC_REHEARSAL.md) · [Release status](STATUS.md)
