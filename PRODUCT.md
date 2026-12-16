# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product purpose

I’m In If lets people publish conditional offers and discover combinations satisfying everyone’s terms. A participant completes someone else’s exchange for their own independent reason. In the lead story, a repair shop buying a spare dock closes a $50 shortfall in a laptop exchange.

## Users and positioning

The proposed first audience is independent repair/refurbishment shops and trade-in customers. This is a pilot hypothesis from the supplied brief, not completed customer validation. The generic engine supports other resources/rooms. Distinction: mixed goods-and-cash terms, multi-party Fits, and each participant reviewing the proposed transfers.

## Capabilities and constraints

React/TypeScript + Vite, one Node server and SQLite. The local product starts with Laptop exchange and Saturday at the hall as default rooms with labeled example participants one connection short of a Fit. Examples cannot approve, pay or match real offers. Your exchange collects the current browser’s own IFs, compatible Fits, agreements and local drafts. Publication includes an exact-terms review and a useful next step. It creates additional rooms/IFs through dedicated pages, searches and paginates stored rooms/offers, finds Fits across rooms, records approvals, and invalidates competing Fits after acceptance. Revocable cookie sessions identify local accounts; saved recovery keys or separately linked signing wallets restore the same account across browsers. Browser drafts remain account-scoped on the device. Matching is bounded; the verifier does not interpret free text or prove physical delivery. Optional AI extracts editable drafts, plans real stored-offer searches and proposes give-limit changes. Deterministic checks preserve minimums and availability; people review every publication, counteroffer and approval. Keep the existing modular structure.

Fiber settles the monetary legs of a Fit from participant-funded channels. Each payer authorizes an exact-asset invoice. Posting is free. A primary CKB recipient who requires 1,200 CKB net approves 1,201 CKB gross. The buyer reserves 1 CKB at checkout and pays 1,200 CKB directly to the recipient. The treasury collects only after all payout proofs and completion confirmations. Each transfer settles independently. [Payment contract](docs/FIBER_PRODUCT_CONTRACT.md)

CCC connects available testnet signers, including JoyID and UTXO Global, for account proof and explicitly reviewed CKB deposits into a participant’s payment wallet. The personal Fiber node runs in the browser. A hosted peer supplies connectivity and the treasury handles its fee invoices. Historical operator-funded rehearsals retain their original receipts. See current wallet verification in [STATUS](docs/STATUS.md).

The currency desk cross-checks CoinGecko and CoinPaprika. Providers share one pool per currency across their offers and can charge up to 5%. In a standalone testnet exchange, the customer approves a fixed payout or sets the least they will receive after fees. Hosted escrow holds the customer’s payment while the provider considers the order. When the provider accepts a market order, the app checks both feeds again. If the net falls below the floor, the order waits within its funding window. After the provider funds the agreed amount, the service pays each wallet, verifies both receipts and records the earned fee. A wallet can reopen its order to receive an outstanding payout or refund. [Payment walkthrough](docs/PAYMENT_E2E.md)

An exchange can also supply a missing currency in a room Fit. The quoted amounts are reserved for 30 minutes of review. Each participant approves the Fit and its monetary legs are authorized and verified separately. Native CKB and official testnet cWBTC have verified payment paths. Genuine USDT/USDC channels and transfers still need external verification.

## Proposed Premium service for merchants

A repair shop closes at six. At eight, a customer pays for a refurbished laptop they agreed to buy. With the proposed subscription, the shop could put its phone away, receive the payment through a hosted Fiber wallet and see the receipt the next morning. Currency providers who accept several assets could opt in too. The receiving node would stay online and would need inbound channel capacity in the exact asset owed.

The subscription would pay for operating the wallet, monitoring capacity and recovery support. Posting an IF stays free. The 1 CKB success fee applies under the usual Fit rules. Subscription pricing and customer demand are open questions. Ask pilot merchants when they last missed a payment while away, then invite them to try an after-hours payout and measure whether they would pay to keep the service.

Today a seller can attach an invoice from a Fiber wallet they already operate independently. App-managed receiving and subscription billing are roadmap items. Before a paid pilot, decide who controls the receiving keys, who funds incoming capacity, and how a merchant withdraws or exits. If the operator can spend a merchant’s funds, the service takes custody. The acceptance test is a verified payment to the merchant while their phone is off, followed by access to the funds when they return. That flow could later serve other merchant apps as a separate receiving product.

## Premium AI translation

A buyer can read a published IF in their language before approving it. The product offers this as a Premium entitlement alongside the proposed merchant receiving service. The hackathon pilot includes translations for admitted testers at no charge. Existing subscriptions and model calls are separate from the success fee on a settled Fit.

Pricing and willingness to pay still need validation. Ask pilot shops how often language differences slow a trade, then measure repeat translations and model cost per translated offer before pricing a monthly allowance. The app enforces operator-granted access in Premium mode. Subscription billing is a future integration. [Access, data and limits](docs/AI_MARKET.md#viewer-translations)

## Vocabulary and workflow

Room → publish IF → inspect Fit/transfers → each participant approves → authorize individual payment → verify receipt → confirm physical handoff separately. An Opening is an explicitly shared proposal whose unmet conditions are computed from its selected IFs. Aggregate balance alone does not certify a Fit. Counteroffers preserve the original IF until its owner accepts a replacement; changed terms require new approvals.

## Evidence and provenance

Owner confirmed on December 8 that this kit was started specifically for this hackathon on/after December 4. The initial Git commit preserves supplied work; its date is not the authorship date of every line. Reference apps supply patterns only. The authorized native-CKB payout and fee have verified application receipts; see [evidence](docs/evidence/FIBER_REHEARSAL.md). The official testnet cWBTC transfer is also [verified](docs/evidence/CWBTC_REHEARSAL.md). No customer interviews, genuine USDT/USDC transfer or pilot revenue is evidenced. Sample actors and preview scenarios must be labeled.

## Principles and open decisions

Show each person’s terms and benefit before approval. Preserve generic matching and independent contributions. Distinguish approval, payment and fulfillment. State simulated, local, testnet and incomplete behavior truthfully.

The owner approved the compact cinematic Fits pad direction on December 8, and authorized its use in the actual app. The live interface now uses stored offers, verified draft proposals, exact transfer review and persisted per-actor approvals. The public landing extends the approved material; feedback on its composition remains open. Pilot partner and validation results remain open. The approved Render Standard + 2 GB [deployment](docs/HOSTING.md) is live; STATUS records its migration, receipt and public-flow checks. Installed-wallet prompts and owner acceptance remain pending. Visual approval does not validate demand.
