# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Product purpose

I’m In If lets people publish conditional offers and discover combinations satisfying everyone’s terms. A participant completes someone else’s exchange for their own independent reason. In the lead story, a repair shop buying a spare dock closes a $50 shortfall in a laptop exchange.

## Users and positioning

The proposed first audience is independent repair/refurbishment shops and trade-in customers. This is a pilot hypothesis from the supplied brief, not completed customer validation. The generic engine supports other resources/rooms. Distinction: mixed goods-and-cash terms, multi-party Fits, and each participant reviewing the proposed transfers.

## Capabilities and constraints

React/TypeScript + Vite, one Node server and SQLite. The local product creates rooms/IFs, finds Fits across rooms, records approvals, and invalidates competing Fits after acceptance. Browser-cookie identities are local demonstration identities. Matching is bounded; it does not interpret free text or prove physical delivery. Keep the existing modular structure.

Fiber currently observes two RPC endpoints. It does not initiate payments or attach receipts to agreements. Fiber is the required exchange-completion path, not an optional integration. Priority: recipient invoice, explicitly authorized testnet payment, recovery and a persisted Fit-bound receipt inside the agreement UI. Posting IFs is free; a disclosed success fee is payable over Fiber after unanimous agreement. Rate and payer allocation remain open. See docs/FIBER_PRODUCT_CONTRACT.md. Sequential payments are not atomic settlement.

## Vocabulary and workflow

Room → publish IF → inspect Fit/transfers → each participant approves → authorize individual payment → verify receipt → confirm physical handoff separately. An Opening denotes an unmet condition; do not imply the current matcher already computes every shortfall.

## Evidence and provenance

Owner confirmed on December 8 that this kit was started specifically for this hackathon on/after December 4. The initial Git commit preserves supplied work; its date is not the authorship date of every line. Reference apps supply patterns only. No customer interviews, live Fiber transfer, verified receipt or pilot revenue is evidenced in the kit. Sample actors and preview scenarios must be labeled.

## Principles and open decisions

Show each person’s terms and benefit before approval. Preserve generic matching and independent contributions. Distinguish approval, payment and fulfillment. State simulated, local, testnet and incomplete behavior truthfully.

The owner approved the compact cinematic Fits pad direction on December 8, and authorized its use in the actual app. The live interface now uses stored offers, verified draft proposals, exact transfer review and persisted per-actor approvals. Landing direction, pilot partner, validation results, fees, hosting and production identity remain open. Visual approval does not validate demand.
