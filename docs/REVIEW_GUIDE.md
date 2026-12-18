# Reviewer entry point

Open the [chaptered demo](https://im-in-if-8lka.onrender.com/demo/) without signing in. Jump to **05:08** for the UTXO Global signing flow and existing channels, then **05:51** for the separate testnet exchange. Select **Payment proofs** to inspect the two deposits and two payouts. The explorer link shows the channel funding transaction. The four payments happened off-chain.

The opening illustrates the laptop trade. The ticket reaches agreement on camera. The 234 CKB deposit is still awaiting confirmation in that shot. The [four receipts](https://im-in-if-8lka.onrender.com/demo/testnet-receipts.json) document a different, completed fixed order.

I’m In If connects conditional offers into compatible exchanges. This guide is a route into the implementation and evidence, not a claim that every submission gate is complete. [STATUS](STATUS.md) owns current verification results and blockers; [hackathon requirements](HACKATHON.md) owns submission requirements.

## Try the hosted example in a minute

1. Open [I’m In If](https://im-in-if-8lka.onrender.com) and choose **Try the laptop trade**, or go straight to [Laptop exchange](https://im-in-if-8lka.onrender.com/#rooms/exchange). No wallet or invitation is needed.
2. Look for **51 CKB** still needed. If a prior draft is visible, choose **Reset example**.
3. Choose **Connect final offer** and then **Review example Fit**. The repair shop takes the USB-C dock. Jules can receive 1,200 CKB after the 1 CKB fee from 1,201 CKB total.
4. Stop at **Practice trade**. The matcher checked the five example offers. Approvals and payments are disabled for them. For a trade you can actually complete, use the [local walkthrough](../README.md#try-a-niche-nobody-seeded). The hosted pilot requires a separate invitation for each real participant.

## Verify the payment claims

For the currency exchange, start with the [four-step desktop and phone walkthrough](PAYMENT_E2E.md). The [funded testnet record](evidence/held-currency-order-testnet-20261216.json) shows two customer/provider deposits, two verified payouts, and the one fee that escrow earned after settlement. The paid run used a fixed price. The recorded exchange used an authenticated local server and three project-operated Fiber nodes on public CKB testnet. Trace the 2 CKB deposit and the 0.00000001 test cWBTC deposit to two payouts. The provider received 1 CKB and the customer received the tokens. Escrow earned the remaining 1 CKB after verifying both payouts. The fee is a ledger entry. The four hashes cover two deposits and two payouts.

Room Fits use a different flow. A CKB payer reserves the fee with a Fiber hold invoice, pays the approved net amount and waits for all confirmations before collection. A separate browser run checked a market order waiting below its customer’s minimum. The fixed-order evidence does not verify a market fill, a three-person room payment or an installed mobile wallet. [Verification details](STATUS.md)

## Reproduce the local foundation

Follow [README](../README.md) for Node, installation and the three-person print-studio exchange. Use separate browser profiles for separate people. The two prepared rooms contain isolated examples that cannot approve or pay. The negotiation preview is an explicitly simulated concept, with no LLM or live conversion service connected.

```sh
npm ci
npm run check
npm run docs:smoke
npm run demo
```

The check suite verifies local behavior with test doubles where stated. The smoke command starts a separate app with a temporary database and unavailable Fiber configuration, reads its landing and rooms API, stops the process and removes its temporary directory. The final command opens the normal local app workflow; stop with Ctrl+C. Actual installed-wallet and genuine stablecoin-route verification remains a separate gate; official testnet cWBTC now has real receipt evidence.

## Inspect the judging evidence

The judging areas below paraphrase the [official rubric](https://talk.nervos.org/t/show-me-the-use-case-fiber-network-product-hackathon-announcement/11371). Evidence links are entry points, not awarded scores.

| Area | Inspect | Boundary or next proof |
| --- | --- | --- |
| Completeness | [Local journey](../README.md), [store checks](../tests/store.test.ts), [personal flow](design/studies/personal-exchange.md) | Shared Openings, Counteroffers and verified AI assistance are persistent. Reference prices and provider capacity reservations are live/persistent; exact-asset settlement has deterministic failure tests and actual [testnet cWBTC provider receipts](evidence/CWBTC_REHEARSAL.md). Genuine stablecoin routes remain unverified. |
| Journey quality | [Design contracts](../DESIGN.md), [navigation study](design/studies/searchable-exchanges.md) | Historical screen evidence must be refreshed when affected UI changes. |
| Fiber/CKB relevance | [Payment contract](FIBER_PRODUCT_CONTRACT.md), [personal checkout](../src/payments/personal.ts), [owner walkthrough](E2E_GUIDE.md#4-complete-a-paid-ticket-trade) | The [CKB](evidence/FIBER_REHEARSAL.md) and [cWBTC](evidence/CWBTC_REHEARSAL.md) receipts document the earlier operator-funded testnet rehearsals. The owner walkthrough requires separate funded participants. A new run needs its own proof. |
| Technical soundness | [Matcher](../src/matching/search.ts), [personal checkout, proof and fee recovery tests](../tests/personal-checkout.test.ts) | Bounded search can omit Fits; sequential transfers are not an atomic swap. |
| Ease of use | [Personal journey](design/studies/personal-exchange.md), [input audit](design/studies/landing-presence.md) | Automated accessibility results do not replace task-based user observation. |
| Market viability | [Proposed Premium service for merchants](../PRODUCT.md#proposed-premium-service-for-merchants), [submission requirements](HACKATHON.md) | Test whether shops would subscribe for after-hours receiving. Pricing and demand still need a merchant pilot. |
| Documentation | [Reader map and standard](DOCUMENTATION.md), [checks](../scripts/check-docs.ts) | Link existence cannot prove an explanation accurate; reproduce and challenge it. |
| Practical utility | [Unseeded exchange tutorial](../README.md), [matching tests](../tests/matching.test.ts) | User acceptance and physical fulfillment are separate from mathematical compatibility. |
| Future potential | [Next work](STATUS.md), [asset contract](ASSET_SUPPORT.md) | Roadmap statements are plans, not shipped integrations. |

## Account access path

Follow [account access](ACCOUNTS.md) to save a recovery method and return from another browser. The [personal checkout](E2E_GUIDE.md#4-complete-a-paid-ticket-trade) gives each participant a separate funded Fiber wallet. Keep its browser profile and passphrase. The archived December 10 receipts came from operator-funded testnet wallets. [Wallet setup](WALLETS.md) · [Release evidence](STATUS.md)

## AI and market path

Open a published offer from a second account and choose **Translate offer**. **Show original offer** keeps the source available for comparison. The [AI access guide](AI_MARKET.md#viewer-translations) explains the included pilot, Premium entitlement and usage caps.

Try [assisted drafting and negotiation](AI_MARKET.md), then inspect [model orchestration](../src/ai/service.ts), [two-source price policy](../src/market/prices.ts) and their failure/precision tests. AI operates through real database search and deterministic matching, with explicit review before mutation. Inspect [provider IFs](PROVIDER_IFS.md) and [capacity/restart tests](../tests/providers.test.ts) for multi-branch reservation accounting. Live market prices and declared capacity do not prove funded Fiber token routes.

## Challenge the important claims

- **A complete Fit:** inspect the [matching verifier](../src/matching/search.ts) and [tests](../tests/matching.test.ts). Discovery is bounded; a selected proposal is checked independently. A visual connection alone proves nothing.
- **1,201 gross / 1 fee / 1,200 net:** inspect the [fee policy](../src/matching/fee.ts) and [boundary tests](../tests/fees.test.ts). In new checkout the buyer reserves the fee, pays the net and the treasury collects after completion. The archived rehearsal used a later seller-sent payment. [Personal checkout regressions](../tests/personal-checkout.test.ts).
- **Recoverable payments:** inspect [service tests](../tests/fiber-service.test.ts) for lost responses, restarts and duplicate attempts. These use fake adapters. Real testnet receipts must identify their exact leg and both sides' evidence.
- **Wallet compatibility:** inspect [wallet support](WALLETS.md) and [ownership proof tests](../tests/wallet-proofs.test.ts). A simulated provider does not verify an installed extension or a JoyID passkey session.
- **AI and conversion:** inspect [the preview study](design/studies/negotiation-preview.md) and [asset support](ASSET_SUPPORT.md). Provider branches, live pricing, LLM tools and cross-asset settlement are not established by the preview.

- **Counteroffer safety:** inspect [negotiation](../src/server/negotiation.ts) and [regressions](../tests/negotiation.test.ts). Acceptance belongs to the IF owner, creates a new immutable IF and does not carry approvals across terms. Revision conflicts, expiry, restart and a competing agreement are tested.

## Submission rehearsal

At the release revision, clone into a new directory, install the pinned runtime/dependencies, run the documented commands, and complete an unfamiliar exchange. Record the revision and actual outcomes. The hosted guest path was checked on desktop and phone widths. See [release checks](STATUS.md) and [hosting](HOSTING.md). Recheck hosted UI, private judge access, recordings and the declared working/simulated boundaries. Use the [sanitized native testnet evidence](evidence/FIBER_REHEARSAL.md); additional payments require their own authorization. Never publish keys, cookies, preimages or unreviewed RPC dumps.

The video should identify the Fiber capability at each real integration and state when a sequence is local or simulated. Keep the demo, submission answers, README and STATUS consistent. The [delivery window](SPRINT.md) protects time for this rehearsal.
