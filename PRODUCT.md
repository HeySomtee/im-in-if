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

Fiber settles the monetary legs of a Fit from participant-funded channels. Each payer authorizes an exact-asset invoice. Posting is free. A primary CKB recipient who requires 1,200 CKB net approves 1,210 CKB gross. The buyer reserves 10 CKB at checkout and pays 1,200 CKB directly to the recipient. The treasury collects only after all payout proofs and completion confirmations. Each transfer settles independently. [Payment contract](docs/FIBER_PRODUCT_CONTRACT.md)

CCC connects available testnet signers, including JoyID and UTXO Global, for account proof and explicitly reviewed CKB deposits into a participant’s payment wallet. The personal Fiber node runs in the browser. A hosted peer supplies connectivity and the treasury handles its fee invoices. Historical operator-funded rehearsals retain their original receipts. See current wallet verification in [STATUS](docs/STATUS.md).

The currency desk cross-checks CoinGecko and CoinPaprika and computes base-unit reference conversions with a provider fee capped at 5%. These prices do not identify executable Fiber token assets or reserve liquidity. Native CKB and official testnet cWBTC are verified testnet payment paths; provider IFs now publish multiple currency branches with one shared output pool per asset per person, immutable quotes and expiring reservations. Held quotes can become direct or multi-person exact-asset Fits with new individual approvals and separately authorized payments. Each payer checks their route in their own wallet. Inventory remains committed during uncertain outcomes and reconciles on completion. Genuine USDT/USDC channels and transfers remain an external verification gate; synthetic fixtures prove the code path only.

## Vocabulary and workflow

Room → publish IF → inspect Fit/transfers → each participant approves → authorize individual payment → verify receipt → confirm physical handoff separately. An Opening is an explicitly shared proposal whose unmet conditions are computed from its selected IFs. Aggregate balance alone does not certify a Fit. Counteroffers preserve the original IF until its owner accepts a replacement; changed terms require new approvals.

## Evidence and provenance

Owner confirmed on December 8 that this kit was started specifically for this hackathon on/after December 4. The initial Git commit preserves supplied work; its date is not the authorship date of every line. Reference apps supply patterns only. The authorized native-CKB payout and fee have verified application receipts; see [evidence](docs/evidence/FIBER_REHEARSAL.md). The official testnet cWBTC transfer is also [verified](docs/evidence/CWBTC_REHEARSAL.md). No customer interviews, genuine USDT/USDC transfer or pilot revenue is evidenced. Sample actors and preview scenarios must be labeled.

## Principles and open decisions

Show each person’s terms and benefit before approval. Preserve generic matching and independent contributions. Distinguish approval, payment and fulfillment. State simulated, local, testnet and incomplete behavior truthfully.

The owner approved the compact cinematic Fits pad direction on December 8, and authorized its use in the actual app. The live interface now uses stored offers, verified draft proposals, exact transfer review and persisted per-actor approvals. The public landing extends the approved material; feedback on its composition remains open. Pilot partner and validation results remain open. The approved Render Standard + 2 GB [deployment](docs/HOSTING.md) is live; STATUS records its migration, receipt and public-flow checks. Installed-wallet prompts and owner acceptance remain pending. Visual approval does not validate demand.
