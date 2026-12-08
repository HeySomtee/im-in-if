# Fiber is the exchange completion path

Owner decision, December 8: posting an IF is free. The product earns a success fee for an agreed Fit, paid over Fiber. A suggested match, a connection on the pad or posting an offer never charges a fee.

Implementation interpretation: all participants must approve the exact terms before a fee becomes payable. Show payer, recipient, asset, amount and protocol/routing fees before authorization. Persist one fee obligation per agreed Fit; retries and page refreshes must not create new charges. Fee rate and payer allocation remain undecided and must not be invented or silently enabled.

Fiber is the payment network; the fee is denominated in a supported asset such as CKB. Routing fees paid to forwarding nodes are separate from this app's protocol fee. [Fiber overview](https://www.fiber.world/docs) · [Routing](https://www.fiber.world/docs/concept/routing/multi-hop).

## Required core flow

1. Publish IFs for free and verify a candidate Fit from stored terms.
2. Disclose exact item/cash transfers and the proposed success fee before approval.
3. Record every participant's approval against those immutable terms.
4. Produce a per-leg payment plan inside the agreement, with a clearly labeled testnet conversion where applicable.
5. The recipient creates a bound Fiber invoice; the payer explicitly authorizes its exact asset, amount, recipient and routing-fee allowance.
6. Persist attempt/hash before sending. Recover the existing attempt on timeout/restart before considering a retry.
7. Only matching sender Success plus recipient Paid and verified invoice terms establish a receipt. Keep pending, failure and unknown outcomes visible.
8. Show aggregate confirmed legs and the protocol-fee receipt. A single successful leg cannot claim the whole exchange settled; pickup remains separate.

The lead demonstration is a repair shop paying Maya for the spare dock that closes the exchange's opening. The supplied brief's test convention is $100 story value = 1 test CKB; $50 becomes 0.5 test CKB. This is a demo scale, never an exchange rate. The user must see both units.

## Current boundary

The live UI/approval slice records agreements; it still collects no payments or fees. `src/payments/observe.ts` is a read-only observer. The next implementation must move invoice, authorization, recovery and receipt state into the main agreement flow. An observer CLI or decorative Fiber badge does not satisfy the product/hackathon goal.

Use separate local/team-hosted testnet nodes, pin the running version and keep keys/RPC credentials server-side. Public/mainnet value, account recovery, custody policy and fee economics are outside the current local demonstration.
