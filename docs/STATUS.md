# Current handoff — December 18, 2026

## December 18 · Revised demo

The [chaptered film](https://im-in-if-8lka.onrender.com/demo/) runs about 6:04. The [player records](../public/demo/testnet-receipts.json) separate the three-person ticket (`ticketFit`), on-chain wallet funding (`independentDeposit`) and the earlier fixed-price order (`independentEscrow`). [Find each scene and receipt](REVIEW_GUIDE.md#verify-the-payment-claims)

The [ticket checkout](evidence/ticket-fit-testnet-20261218.json) used three accounts in an isolated app and four project-operated native Fiber nodes on public CKB testnet. Daniel paid Tobi 10 CKB. Tobi paid Amara 0.01 test cWBTC. The recording resumed on the same Fit with both proofs intact. After all three confirmed the staged handover, the treasury collected the 1 CKB hold at 17:55 UTC. A read of both ends of all three channels at 18:02 UTC confirmed the balance changes. Each sender reported success and zero routing fees. Each recipient reported a paid invoice.

The separate [234 CKB wallet deposit](https://pudge.explorer.nervos.org/transaction/0x03c75f83badd864e8a74c109237891d6360b7ca32c9dac8e6979e6db0bd045fa) confirmed in block 23,426,033 after the original UTXO Global capture. The channels shown were already open.

## December 18 · Original demo release

The original 6:59 release included chapters, English captions, HD and 4K downloads and the [four escrow receipts](evidence/held-currency-order-testnet-20261216.json). Both original MP4s passed remote SHA-256 verification on the Render disk before deployment. Windows and Node 24.14.0 passed `node --test tests/demo.test.ts` for public file access, byte ranges and seeking across revisions. The [release procedure](HOSTING.md#publish-or-restore-the-product-demo) includes signed-out playback checks after each deploy.

The original cut ended the ticket at approval and the wallet capture at deposit submission. The standalone order used the integrated local service and three nodes on the public CKB testnet.

## December 16 · Submission rehearsal

The [hosted release](https://github.com/HeySomtee/im-in-if/commit/211c5bec159fdf06bde8632cbb448dc67032e6e3) and development revision `9edc293` have the same source tree. All 219 tests passed along with the type check, build, documentation checks and startup smoke test. A fresh export on Windows with Node 24.14.0 passed `npm ci`, `npm run demo`, `npm run docs:smoke` and the [barter journey](../scripts/check-trade-journey.mjs) using disposable Edge profiles. It verified two approvals, two handovers, history after refresh and rejection of a third account. npm reported 20 low-severity advisories. Vite warned about a large bundle. No funds moved during this check.

A separate signed-out check at 390 and 1366 pixels followed **Try the laptop trade → Connect final offer → Review example Fit** on Render. Both showed the practice payout of 1,201 CKB gross, 1 CKB fee and 1,200 CKB net. No wallet or invitation was required. The health endpoint and loaded application files returned HTTP 200. [Judge instructions](REVIEW_GUIDE.md) and [submission checklist](HACKATHON.md) distinguish this example from the funded order below.

## December 16 · Wallet payment activity

[Payment activity](FIBER_PRODUCT_CONTRACT.md#following-a-payment-in-the-wallet) uses one centered dialog and a persistent status control. The [isolated browser check](../scripts/check-payment-dialogs.mjs) compares Fit and currency order states at 320, 390 and 1366 pixels. It substitutes the wallet and service responses and does not verify a new Fiber transfer.

## December 16 · Interrupted market exchange

A testnet market order expired after one confirmed deposit. Fiber still reported the other invoice as received while its channel awaited on-chain settlement. No success fee was earned. The [recovery rules](PROVIDER_IFS.md) track each return separately. Local tests reproduce a late confirmation, restart, repeated checks and an unreachable channel. Verify live returns from the original payment receipts before describing the incident as resolved.

## December 16 · Exchange screen

The [exchange form](PROVIDER_IFS.md) pairs amounts with a live after-fee estimate, fees and review. Local Edge checks covered 320, 390, 768, 820, 1024, 1280 and 1366 CSS pixels with controlled prices. At 1280 × 665 and 390 × 844 the filled order and review button fit in the initial viewport. Tests cover stale prices, exact payouts, fee direction and minimum comparisons. The estimate creates no reservation. Funding and approval still happen separately.

## December 16 · Mobile controls

The [control audit](design/studies/mobile-actions.md) covers the exchange choices, currency tabs, provider controls and shared destructive actions. The payment flow, rates and wallet permissions are unchanged.

## December 16 · Paid checkout and owner corrections

A fresh fixed order ran through the authenticated checkout with three disposable QA wallets on CKB testnet. The buyer approved 2 test CKB and the provider approved 0.00000001 test cWBTC. The buyer received that cWBTC and the provider received 1 test CKB. Both endpoints confirmed each of the four transfers. Escrow recognized one 1 CKB fee after both payouts. Restarting after the first hold and again after settlement preserved the order and its original receipts. One new token channel used 370 test CKB in funding and paid 1,118 shannons in on-chain fees. [Four Fiber receipts and confirmed channel funding](evidence/held-currency-order-testnet-20261216.json)

The owner’s corrections cover [viewer translation and room item spelling](design/studies/offer-language.md), [Fit review, fee visibility, wallet history and payment sheets](design/studies/trade-wallet-corrections.md), and [room discovery and search](design/studies/app-spacing.md). The integrated check passed 197 tests. The [four-step payment guide](PAYMENT_E2E.md) starts with a cWBTC listing on desktop. The phone pays 2 CKB, desktop accepts, and both devices check their receipts.

The checkout went live in [release 123](https://github.com/HeySomtee/im-in-if/pull/123). Two fresh, invited accounts created and reopened fixed and market orders on the public site. The market order waited below the customer’s minimum. An outside account could access neither order. Both drafts were cancelled without payment, the QA listing was paused and both invitations were revoked. Sixteen guest views at 1366 and 390 pixels loaded the released assets without horizontal overflow or page errors. A fresh Desktop install passed the full suite, production build and startup smoke check.

The public peer supports CKB and test cWBTC. Existing funded channels served the owner’s earlier exchange. On December 16 the operator had no standing budget for new channel contributions. Checkout can size a request automatically and show its funding approval. New peer-funded capacity requires an operator budget. [Operator setup](HOSTING.md#provide-receiving-liquidity-for-a-participant)

## Currency orders and private price watches

The currency-only checkout accepts a fixed payout or a market order with a minimum after fees. A two-account browser run placed both kinds through the provider form, reopened each from the provider’s requests and verified that a third account could not read it. The market example waited below its floor. A private price watch held no inventory. Choosing **Complete a room Fit** kept the provider on the shared-proposal path. This check used the real application and controlled prices. Funded Fiber evidence is tracked separately. [Currency provider guide](PROVIDER_IFS.md)

## Wallet balances and the two-device exchange

On 15 December, the hosted personal checkout recorded both payout proofs for the two-device exchange and both participant confirmations. Desktop received **0.000001 test cWBTC**, phone received **1 test CKB**, and the original approved **10 test CKB** fee was paid. The hosted peer reported one ready token channel for each wallet. Desktop could then send **0.000001 cWBTC** and receive zero, and phone could send zero and receive **0.000001 cWBTC**. These are Fiber channel balances. The [larger three-person filming target](../recordings/README.md#put-the-currency-exchange-inside-the-main-fit) is a separate take.

A reload during a token-channel request can leave the browser with an empty funding flag. In Edge with the pinned Fiber WASM and a fresh native peer, both the send and receive-only cases reproduced the stuck **Opening** state. The browser and peer reconnected with no matching request at the peer. After the fix each wallet identified its unsigned request, cleared it and submitted a replacement that reached the peer. These were unfunded test identities. **Check with peer** also works during later funding stages, where clearing stays unavailable. [Wallet recovery](E2E_GUIDE.md#awaiting-peer-acceptance)

The operator found both participant nodes offline and no matching cWBTC channel on the hosted peer. The last on-chain check showed 100 test cWBTC in each wallet. The wallet now checks connectivity while visible and checks the hosted peer twice before clearing an unsigned request for the selected asset. [Recover a channel request](E2E_GUIDE.md#awaiting-peer-acceptance)

Fresh, unfunded Fiber v0.11.0-rc1 nodes reproduced the lost request with both a one-token send request and a zero-token receive-only request. After reconnecting, each client cleared its unsigned request and its replacement reached the peer. Desktop and 390px phone checks used simulated connections to verify rejoining, keyboard focus and protection for existing channels. All 152 automated tests passed. The participant wallets still need peer funding and verified exchange receipts.

The in-app wallet shows on-chain CKB and each configured token independently. The selected asset also determines its pending requests, ready capacity and channel history. A receive-only token request contributes zero local tokens, locks the required CKB reserve and requires a peer with the incoming tokens. The [two-device checklist](E2E_GUIDE.md#5-exchange-ckb-for-test-cwbtc) covers the four channel balances, the handoff at peer acceptance and both payout receipts.

The shipped balance function matched an independent sum of live CKB testnet cells for a positive cWBTC holding from the [published rehearsal funding transaction](evidence/cwbtc-receipts.json). Tests covered multiple cell pages, wrong owner or token, bad data and insufficient reserve. Ten desktop and phone UI scenarios used simulated channels to check asset switching, delayed reads, faucet visibility and receive-only confirmation. The full suite passed 150 tests for that release.

## Exchange quotes and fixed offers

The requester enters the **Amount to exchange**. For CKB input the form adds the fee to show **Total you pay**. For CKB output the minimum is checked after the fee. A market request follows fresh prices under the same ID, including while it waits for the requester’s minimum. A customer can also propose two fixed amounts. The provider must accept that offer before the customer can take a 30-minute reservation. A reserved or approved exchange keeps its exact terms. A closed quote shows **No exchange made**. The currency Fit carries the individual payment receipts.

Eight [pricing regression tests](../tests/live-quotes.test.ts) exercise changing market prices and provider fees, outages, exact customer offers, concurrent reservations and buyer/provider permissions. Thirty rendered cases at 1366px and 390px used simulated prices and request states to check the controls, deadlines and recovery. In a separate test with real local APIs and independent Edge profiles, a 390px requester offered 60 CKB total for 146 base units of test cWBTC. The desktop provider found it in their inbox and accepted. The requester reserved and released it. SQLite inventory went from 0 to 146 units reserved and back to 0. An HTTP check verified that retrying a reservation returned the same deadline and an unrelated session could not read it. These tests issued no wallet payments. [Try the currency exchange](E2E_GUIDE.md#5-exchange-ckb-for-test-cwbtc)

## Receiving while away and invoice routing

On an unresolved payout, either participant can choose **Check payout route** before sending or after a route failure. It reports the registered invoice's expiry, its signed routing capability and the hosted peer's observed connection and available receiving channel. A peer-side check cannot confirm the buyer's route or the receipt. An independent browser review at 1366, 390 and 320 px recorded 26 read-only requests with simulated peer and invoice responses. The checks sent the selected agreement, leg and hash. None released an invoice, changed a fee hold or issued a payment.

The recipient can attach a signed invoice from an independently running Fiber wallet in the agreement and leave the app. Choosing the in-app wallet keeps the receiving node in the original browser. The payer still approves each send. Mobile and desktop UI checks used simulated payments to verify leaving, returning, safe invoice replacement and completion with a different receiving wallet.

Three isolated Fiber v0.11.0-rc1 nodes on public testnet reproduced the reported hop-hint error for a previously issued invoice. A new invoice signed with routing support yielded a zero-fee, two-hop CKB estimate on the same channels. In Edge, the shipped Fiber WASM also signed and decoded a fresh invoice with the optional routing feature. A legacy signed invoice could use an explicit route on a visible direct channel, but the legacy two-hop estimate failed when the payer lacked the last edge. The rehearsal moved no funds and checked that the invoices remained open. [Native route evidence](evidence/invoice-routing-20261215.json)

## AI drafting on Make an offer

The **Draft with AI** button beside the page title opens the prompt above the manual fields. Closing it preserves the offer and the prompt. **Generate draft** prepares a preview, and **Use these conditions** copies the result into the form. Two entry routes and three viewport widths were checked in Edge. The generation/apply browser check used a model-response fixture.

## Shared item names in the offer form

The [stationery walkthrough](E2E_GUIDE.md#2-complete-the-free-stationery-trade) pairs a desktop offer written as **ntbk** with a phone user who taps the published **notebook**. The same field works when editing an AI draft. Undo restores the original wording before publication.

Each room remembers the custom names people have published there. Empty fields offer up to three recent items in one tap, with a down arrow to browse all room items or a text field to search by prefix or word. New rooms start with common suggestions. Standard items and configured currencies are also available before choosing a room. Language lookup uses the same room boundary. Existing names are assigned from their original published offers. In a two-account browser check, **Lenovo ThinkPad X1 Yoga** appeared in the publishing room on another device. A second room gained the suggestion only after its own participant published it there.

Two isolated accounts reached Review Fit using a newly published custom item and a translated item selection. Desktop and phone browser checks covered touch, keyboard selection, Undo, draft refresh and aligned quantity fields at 1366, 390 and 320 px. One live model lookup suggested **notebook** for **caiet de hârtie**. Other-language results depend on the model and available catalogue names. An empty result leaves the typed item usable.

A 26-name room exercised browsing through more than one page at all three widths. Both sides of the offer supported tap-only selection and Undo without focusing the text input. The chosen name survived a refresh.

## Owner corrections and repeatable manual E2E

The [manual E2E guide](E2E_GUIDE.md) follows a desktop buyer and phone seller through a free trade, a paid ticket and a provider currency exchange. The room now puts approval, handover and checkout beside the work mat. Finished trades leave the active inbox. Wallet views distinguish on-chain funds from directional Fiber capacity and offer recovery actions for an unavailable route.

- Two fresh browser accounts published their own notebook and pen offers. Both discovered the same Fit independently, approved it and confirmed handover. An unrelated account could not read settlement. Cold startup, replay, refresh and mobile widths of 320 and 390 pixels were exercised.
- In separate desktop/mobile browser contexts, both the paid ticket and the CKB/cWBTC exchange ran through the actual app and database with a simulated Fiber transport. Five unique sends across the two trades, two fee collections after handover, zero additional sends on double-click or receipt replay. Each participant could return from the persisted receipt to the right Fit.
- The Indonesian drafting check used the configured model and returned editable quantities of twelve cups and two hours of kiln use. The currency run requested live market prices and verified the exact quote before either participant approved. The [recording notes](../recordings/README.md#show-an-indonesian-offer-draft) describe how to film it.
- The integrated engineering check passed all 128 tests, TypeScript, documentation validation, a production build and isolated startup. The existing wallet bundle size advisory remains. A subsequent main run exposed a wall-clock race in the hosted sign-out test at a minute boundary. Its temporary server now uses a fixed wall clock; the separate request-budget test covers window rollover.
- Both customer checkouts then settled against newly funded native Fiber nodes on public CKB testnet. The ticket paid 10 CKB to the seller. The exchange paid 100 CKB to the provider and 0.00000266 test cWBTC to the requester. Each Fit collected its own 10 CKB success fee after both participants confirmed. All five sender/recipient statuses and SHA-256 proofs matched. The app reopened both receipts. These were two browser profiles driving the isolated app with native nodes executing payments. [Fresh sanitized receipts and aggregate spending](evidence/customer-checkout-20261214.json)
- [Release PR 88](https://github.com/HeySomtee/im-in-if/pull/88) deployed main `a35df48`. On the public URL, clean 1366, 390 and 320 px browser profiles exercised Home, the interactive Fit, rooms, account access and guest wallet navigation with no page errors or horizontal overflow. Both public practice rooms flashed only after the final offer and reset successfully. The deployed phone layout opened the JoyID testnet provider and offered UTXO Global. Two fresh invitation holders also completed the barter on an isolated HTTPS production build with real Secure cookies and WebSockets. The public two-person replay requires current QA invitations. Real JoyID phone approval and UTXO Global extension signing remain device checks.

## Stalled CKB channel recovery — December 14

The participant wallet checks for an unsigned CKB request and checks the hosted peer before clearing it. Desktop and 390px browser fixtures exercised keyboard recovery, a peer that already had a channel under a final ID, and a reload after clearing. These fixtures moved no funds. The buyer's channel was ready during the hosted read-only check. Recovery and funding on the seller's phone, followed by the buyer-funded ticket Fit, still need live confirmation. The initial browser fixture used the short flag name, while Fiber v0.11.0-rc1 emits a composite alias with its outbound flag. In a replay with two unfunded loopback Fiber nodes, restarting the receiving peer reproduced the orphaned request with that response. The updated guard allowed the original sender to clear it and request another channel. Neither node accepted or funded a channel, and no transactions were submitted. The guard rejects records with a remote init or funding evidence. [Wallet recovery steps](WALLETS.md#fund-a-personal-payment-wallet)

## Wallet access correction — December 13

The wallet header now shows the external wallet’s balance, shortened address and copy control; phone users find them under Wallets. An already authorized connector restores on refresh. Admitted accounts automatically receive an unfunded browser-local wallet, and existing password-protected identities remain unchanged. The [short E2E guide](E2E_GUIDE.md) now begins with UTXO connection, in-app wallet access and Add funds.

[Wallet evidence](design/studies/wallet-access.md) covers actual browser storage/cryptography, a real unfunded Fiber node, identity preservation after refresh, backup recovery and desktop/phone layouts. The external provider was injected for repeatable no-spend tests; installed-wallet signing, funded personal payouts and a new currency exchange remain separate owner checks.


## Participant-funded checkout

The preceding [Render](https://im-in-if-8lka.onrender.com/wallet) checkout deployment used [release #68](https://github.com/HeySomtee/im-in-if/pull/68), commit `48af17d60956ba49b8a61a26ffe0c933b0b8807e`. After deployment a fresh, disposable 390px Edge profile used an admitted rehearsal account to create a personal wallet, connect to the hosted Fiber peer over WSS, and lock the wallet. Health, the funding page, wallet isolation headers and configured CKB/cWBTC assets passed. Read-only agreement requests recovered all five historical paid records. This verification opened zero channels and sent zero payments. The first customer-funded payout, fee collection, currency exchange and installed-wallet funding signatures still require funded accounts. [Checkout design study](design/studies/participant-checkout.md)

The current source gives each participant a personal testnet wallet. Each payer authorizes their outgoing leg. For a 1,210 CKB gross Fit, checkout reserves 10 on Fiber and sends the primary recipient 1,200 net. Collection requires payout proofs and every participant’s confirmation. The two December 10 rehearsals below used a different, operator-funded checkout. [Payment contract](FIBER_PRODUCT_CONTRACT.md) · [Single owner pass](E2E_GUIDE.md#4-complete-a-paid-ticket-trade)

The personal split has local adapter-level regression coverage for multiple contributors, incorrect proofs, cancellation, expiry, token-only payments and a lost treasury-settlement response. In Edge, a fresh payment wallet was created, locked and unlocked. The encrypted deposit-key file recovered the same public address in a separate profile with the correct passphrase and rejected an incorrect one. This recovery test moved zero funds. A fresh funded personal-wallet testnet Fit, installed-wallet funding signatures and owner acceptance are separate evidence gates. [Checkout regressions](../tests/personal-checkout.test.ts)

Desktop (1366px) and phone (390px) browser checks covered landing, rooms, account, trades, rates, providers, currency Fits and an approved checkout. All sixteen views fit their viewport. The Impeccable pass aligned payment headings, grouped each payer’s approved total with its included fee and moved wallet actions behind the unlock step. An unfunded Edge wallet connected to an independently observed native testnet peer. CKB and exact test cWBTC channel requests reached an unfunded test peer and waited for approval. These checks moved zero funds. All 123 tests, type checking, the production build, and the isolated documentation smoke passed locally.

## Currency exchange verification and demo footage — December 12

The [video direction](../recordings/README.md#film-the-currency-exchange-in-portrait) calls for portrait phone footage from the saved quote through the treasury receipt. At 22:02 Lagos, an isolated 390 × 844 touch browser opened the provider’s shared output inventory and fulfilled quote on Render, read the gross/fee/net breakdown and expanded the three receipts from a prepared participant account. The two payouts and fee each displayed the original payment hash and Success / Paid. At 21:44 Lagos, the three hosted Fiber nodes also confirmed the five existing native and currency rehearsal receipts. These read-only checks moved zero funds. The [archived receipt walkthrough](E2E_DETAILS.md) reopens the recorded exchange.

## Participant handoff — December 12

In [the barter walkthrough](E2E_GUIDE.md#2-complete-the-free-stationery-trade), both participants can resume from the room or My trades. Published offers are checked against current terms. For a one-item near match in the same room, the offer owner can explicitly replace the offered amount and item label, then both people review the verified Fit. Open shared proposals and counteroffer responses are addressed to the relevant accounts. Old offers and pending approvals retain their original identity. General multi-person discovery remains bounded.

In an isolated two-browser run, the pre-existing two-notebook offer was revised to three, the pen owner received Review Fit over WebSocket, and both review screens changed to Trade agreement after two individual approvals. Returning to My trades in a new tab recovered the pending action. A second walkthrough used the documented form and phone navigation from a fresh room and recovered an update after an intentional disconnection. An unrelated guest received no personal item. Desktop and phone layouts were checked at 1366, 390 and 320 CSS pixels. Live updates are in-app; returning browsers reload the current SQLite state. Owner decisions and transfers on the hosted accounts are separate from this rehearsal. [Delivery implementation](../src/server/trade-inbox.ts) · [Regression cases](../tests/trade-inbox.test.ts)

## Spacing audit - December 11

The [spacing repair](design/studies/app-spacing.md) restores collapsed empty-state, room-description and inspector gaps by lowering the shared reset specificity. Empty states now separate heading/copy by 8px and copy/action by 16px; network guidance, wallet action stacks and long provider review terms also have explicit separation. Provider currency choices reflow at 320px while preserving clear checkbox faces and touch targets. The component contract records this rule for future UI work.

Local engineering evidence covers 92 route/viewport captures at 1366/768/390/320px and a separate 19-view accessibility/interaction pass, with no document overflow, automated WCAG A/AA findings or page errors in their respective checks. Long copy, narrow forms, search error/retry, keyboard focus, current-market quote review and wallet chooser/popover were exercised. Independent screenshot/diff review found two follow-up gaps; both were fixed and rechecked. `npm run check` passed all 99 tests, typecheck, documentation validation and production build. Layout scans before/after returned no findings; the actual render exposed the original bug. Sanitized evidence and representative comparisons are linked from the study. No payment was sent; installed-wallet signatures and owner acceptance remain separate gates.

## Owner test pass

The [owner guide](E2E_GUIDE.md) follows one notebook-for-pen negotiation from the first offer through both approvals. [Supporting checks](E2E_DETAILS.md) cover real wallets, AI, currencies, existing receipts and phone layout. Earlier guest-example checks still count. Owner acceptance and installed-wallet signatures remain open.

The [first-trade study](design/studies/first-trade.md) records revised landing, offer, account and room navigation. A person can begin with give/want, claim an invitation in context and find their empty room after signing back in. The room comparison is private. Shared participants control their own offers, and completed agreements are locked. Two independent local accounts exercised real user-created trades with zero payments sent. A separate reviewer completed the owner guide from scratch, including the three-notebook counteroffer, two approvals and guest read-only view. All 100 tests passed. Public guest rendering and the deployment revision are checked at release.

## Demo opening requirement

The [22-second narrated opening](../recordings/opening/opening.mp4) is ready for the editor. A notebook for a pen demonstrates a direct two-person Fit. A repair shop then unlocks a five-person laptop trade. A separate concept illustration shows approval and the two provider-mediated Fiber payments. Editable motion, clean voice and synchronized English captions are linked in the [demo runbook](DEMO_RUNBOOK.md#required-story-opening--approximately-20-seconds). The full walkthrough, genuine receipt footage, owner review and final submission video are pending. “Bridge IF” remains a proposed name.

## December 11 hosted release verification

The invited testnet app is live at [im-in-if-8lka.onrender.com](https://im-in-if-8lka.onrender.com) on the approved Render Standard + 2 GB disk. The owner applied the plan, entered the four runtime secrets and registered the deployment SSH public key. Engineering release [PR #51](https://github.com/HeySomtee/im-in-if/pull/51), main `0e48d3e3f56f1ce731b462bf1e3fb555090beba7`, passed CI and the final 99-test Linux build. [Sanitized public-release evidence](evidence/render-release-20261211.json) records the December 11 deployment and its limits.

All three existing Fiber identities were stopped on the PC, checked in Linux through a restart, stopped cleanly again and transferred through authenticated SSH. All 357 transferred files matched their hashes; SQLite quick_check and runtime ownership/private permissions passed. A separate `/var/data/live` state tree preserves the original Render bootstrap database. Render is now authoritative; old local node copies are backups and must not be started or restored over newer state.

After activation and a deliberate second Render deploy, all three expected channels are ChannelReady and all five existing native/cWBTC payout and fee receipts still report sender Success / recipient Paid with exact invoice asset/amount/recipient binding. The application retains three paid currency-Fit legs, the fulfilled reservation and once-deducted provider inventory. No payment was replayed or newly sent during migration. A consistent SQLite backup is saved privately; participant admission, account recovery, session identity and a new two-person barter agreement survived redeployment.

Public HTTPS, Secure/HttpOnly/SameSite cookies and the CSP-loaded app passed. Ten desktop/390/320 browser states have zero automated WCAG A/AA findings, document overflow or page errors. The real public flows exercised invitation entry, guest denial, room creation, independently owned IFs, matching, two approvals, retry, reload, recovery and the JoyID/UTXO Global chooser. A hosted OpenAI draft completed through deterministic validation; CoinGecko and CoinPaprika confirmed all four reference assets. Installed-wallet signing prompts are still an owner-controlled gate; a visible chooser is not that proof. See [operations and migration precautions](HOSTING.md).

An earlier Linux image passed fresh dependencies, all 95 then-current tests, typecheck/build, pinned Fiber binary startup and an isolated invitation/room/backup/restart journey. No payment was sent by this container test. [Sanitized observed result](evidence/linux-hosted-rehearsal.json). Later review fixes add strict void-RPC handling and incomplete-store rejection. The final combined Linux build passed all 99 tests and typecheck/build; the current Windows tree also passed all 99 tests, typecheck/build, 49-page documentation validation and isolated startup on December 10. Independent backend and 1366/390/320 UI reviews returned Ship for the prepared code, with no claim of public deployment. [UI evidence](design/studies/hosted-participation.md).

## Verified provider cross-currency settlement

The authorized cWBTC rehearsal completed: 321 test-token base units, 110 test CKB gross and a separate 10 test CKB fee all have sender Success / recipient Paid. The quote reservation became fulfilled; repeated inventory reconciliation deducts once. The original native rehearsal was rechecked without replay. See [exact evidence and limitations](evidence/CWBTC_REHEARSAL.md). The test token uses a labeled BTC price reference and has no monetary value. Stablecoin routes remain unverified.

## Current implementation

The owner approved the current design for actual implementation. The default route is the new public landing. `/#rooms` (also `/#board`) searches stored rooms, with server-side pagination; each room has searchable offers, Suggested Fits and Agreements sections. Creation and exact Fit review use separate routes. `/#design` is the interactive shared component library. `/#preview` preserves the approved sample; the unselected prior landing is archived at `/#landing-archive`.

The live flow creates rooms, publishes immutable offers, links/unlinks a bounded proposal, explains missing units, finds cross-room Fits, withdraws owned IFs and records unanimous agreements. Proposal drafts and creation drafts survive refresh. Search, filters and result pages live in the URL and work with browser back. App startup ensures Laptop exchange and Saturday at the hall as default rooms, using stable IDs without duplicates. The two defaults now include labeled prepared examples one contribution short; legacy samples remain hidden and real content stays intact. Example matching is isolated from real IFs, and sample approvals/payments are denied. Existing empty drafts receive the starting proposal once; explicit Clear and nonempty drafts persist. Each approval belongs to the browser's HttpOnly session; samples are labeled and cannot be impersonated. Committing a Fit invalidates alternatives sharing its IFs. The completed inspector preserves exact saved transfers and leads into per-leg Fiber payment and separate completion confirmations.

Shared glass, compact type, white/sand/glacier wordmark, schematic canvas, custom scroll rail and cinematic opening are reused. Only a verified invalid-to-valid draft transition produces the short flare. Initial loading, switching Fits and approvals do not. Thinh's source guide remains intact; [AI design library](design/AI_DESIGN_LIBRARY.md) and component contracts are linked from AGENTS and the UI agent profile. Its companion ZIP/catalog were not available locally.

The landing was revised after the owner rejected its first composition as basic and preview-like. Working room discovery now leads the page beside the full identity on layered glass; customer chrome uses network status and keeps implementation details in explicit disclosures. Shared fields use a single thin focus edge. Search preserves typing across debounced URL changes and restores focus after Clear. Fractional CKB drafts remain text until submission; supported amounts remain fully readable on phones. See [landing presence](design/studies/landing-presence.md). Owner taste feedback on this revision remains open.

The personal journey now has `/#me` for owned IFs, relevant Fits, saved approvals, agreements and local drafts. Dedicated IF creation includes exact review/edit before publication; success leads to discovery/sharing. Empty rooms explain the first action with measured spacing. Next actions follow actual approvals and agreements. See [personal exchange](design/studies/personal-exchange.md).

## Clear glass checkbox refinement

The owner requested almost transparent checkboxes with little or no frost. All native checkboxes now share an 18px fully transparent surface, crisp tick and thin focus cue; no fill, gradient or blur in any state. Archived approval indicators follow the same material. The requirement is mandatory in AGENTS, DESIGN, component contracts and UI/reviewer profiles. Desktop/390px comparison, keyboard and forced-colors checks pass, with unchanged layout. Independent verdict: Ship for this refinement. [Evidence](design/studies/clear-glass-checkboxes.md).

## Account access

Local account sessions, recovery keys, wallet link/sign-in and replacement are implemented. Existing cookie identities retain their IFs; recovered accounts retain approvals, providers and paired nodes. Browser drafts are isolated by account. Session revocation and explicit expired-session restart prevent stale tabs from changing the active account. Wallet ownership proofs remain separate from account signatures and payment authorization. [Account guide](ACCOUNTS.md).

Focused account tests pass with real ephemeral CKB signatures, key rotation, session expiry/revocation, wallet replacement and interrupted verification. The full 75-test suite, typecheck, build and isolated documentation startup pass. Seven desktop/390/320 rendered states have zero axe WCAG A/AA findings or document overflow. Two-browser E2E verifies recovery, retained IFs, revocation, stale requests without replacement cookies, account-isolated drafts, sign out/restore and keyboard controls. Independent review returned Ship for local account access after closing cookie races, wallet replacement, spacing and chooser focus/contrast findings. The owner explicitly authorized the existing 1,210 testnet CKB payout and later 10 testnet CKB fee on December 10; both authorized transfers are now verified in [the receipt evidence](evidence/FIBER_REHEARSAL.md). The later Render approval replaces this earlier local-only hosting choice.

## Shared negotiation

Openings and Counteroffers now use SQLite state and dedicated routes: `/#openings`, an individual Opening, connect-own-IF search, sharing and counteroffer review. Only explicitly shared proposals enter discovery. Owner acceptance publishes an immutable replacement and withdraws the old IF; prior Fit approvals cannot carry over. Version checks prevent overwriting newer proposals, and retry keys recover lost replies. Samples remain excluded. Phone navigation uses a compact native disclosure with 44px links and Escape support.

Local verification on December 10: six new negotiation regression cases pass. The isolated two-browser journey covers sharing, searchable contribution, counteroffer review, owner-only acceptance, persisted reload, zero inherited approvals, search/focus recovery, failed-read Retry and the real invalid-to-valid flare. Fifteen desktop/tablet/phone views at 1366/768/390/320 report zero document/header overflow, no page errors and no axe WCAG A/AA violations after correcting the first narrow-header failure. The full local check suite (51 tests), typecheck, build, documentation checks and isolated startup pass. The independent review required five fixes: owner action discovery, full availability comparisons, expired proposal capabilities, cross-room review links and readable narrow search. The independent focused verdict scores all five resolved: Ship for the reviewed shared-negotiation scope. No application payment was sent.

## AI and market assistance

Live optional AI now drafts editable IFs and researches shared Openings through real database queries and the deterministic matcher. Proposed counteroffers preserve minimums, resource identities and availability; only owner acceptance changes an IF. Actor-scoped runs survive reload, retries preserve request IDs, interrupted runs recover as explicit errors, and changed or withdrawn participants invalidate old results. The user-facing summary comes from verification rather than model prose. OpenAI gpt-6.2-sol is primary, with Claude Haiku 5.5 transport/format fallback; refusals are not bypassed.

The currency desk compares CoinGecko Demo with keyless CoinPaprika for CKB/USDT/USDC. Two fresh agreeing sources are required for an integer reference estimate; the independent provider fee is capped at 5% even at tiny precision. Estimates do not reserve funds or enable token payments. The 10 CKB Fit success fee remains separate. [Behavior, privacy and recovery](AI_MARKET.md).

December 10 evidence: live synthetic AI draft, three-person stored-offer Fit, constrained counteroffer and direct Claude structured output passed. Live prices from both sources passed. The browser journey exercised editable handoff, counteroffer send/owner acceptance, stale actions, lost-response Retry, disabled duplicate request, reload, changed estimate inputs, fee rejection, keyboard access and simulated cache expiry. Fourteen desktop/tablet/phone views pass overflow and axe A/AA checks; the small-phone glass text was separately inspected in a scrolled viewport. Full checks pass with 64 tests, plus isolated documentation startup. [Design study and evidence](design/studies/ai-market-assistance.md). Independent finish review: Ship for this AI/reference-price scope, with no material defects remaining after the recorded corrections. Actual asset routes, production identity and Fiber receipts remain separate gates.

## Multi-branch provider IFs

The original December 10 release introduced provider discovery, branch quoting, reservation review and private request history. Each browser identity had one provider IF with up to four accepted and four output currencies. Branches releasing the same asset shared one capacity pool. The original quotes expired with their market snapshot. The December 15 update above supersedes that expiry for new requests and preserves earlier records.

December 10 evidence: six provider regressions and the full 70-test suite pass, with typecheck/build/docs checks. The three-browser journey used live prices with synthetic counterparties and exercised publication, search, currency changes, exact review, competing branches, lost/late responses, cancellation failure/retry, reload, provider release, pause and capacity-edit rejection. Twenty-two responsive views at 1366 and 390/320×844 pass accessibility/overflow checks; native keyboard controls reach and activate the explicit reserve action. Independent read-only verdict: Ship for this provider-planning scope, no material defects remaining. [Provider contract](PROVIDER_IFS.md) and [study/evidence](design/studies/provider-ifs.md).

Capacity is declared, not proof of funds or channel liquidity. The later exact-asset settlement slice below adds a separate review/approval path for configured assets. The subsequent official testnet cWBTC rehearsal now verifies a token route; genuine USDT/USDC routes remain unverified. The reference calculator remains separate and does not reserve anything.

## Negotiation feature preview

`/#preview-negotiation` adds an isolated, interactive concept for Counteroffers, a currency provider and payment readiness. Sample terms recalculate local alternatives through the existing matcher; constraints protect Jules's net minimum and include the 10 CKB fee. A fictional DEMO USD quote illustrates provider inventory, spread, gross/net and expiry. Route checks, held commitments, cancellations and releases are explicitly simulated. No LLM, live quote provider, wallet action, Fiber RPC or persistence is connected to this route. Production matching/payment behavior is unchanged.

The demo workflow now requires explicit Fiber capability callouts whenever a demonstrated feature uses Fiber, while identifying simulations and future integration. The cheeky provider narration is retained in [the preview study](design/studies/negotiation-preview.md).

## Documentation and quality workflow

The owner requires a project-wide extra-mile standard. QUALITY_BAR.md defines ten review lenses with scope and deadline discipline. DOCUMENTATION.md adapts public Google, AWS, SpaceX, Diátaxis and architecture-decision guidance into reader paths and evidence rules; the local evidence-docs skill supplies author/reviewer prompts. REVIEW_GUIDE.md maps all nine judging areas to code, checks and explicit limits. PR fields and CI check documentation impact, local links and npm command references. These mechanisms do not prove claims true or complete the submission gates. The isolated documentation smoke check covers local boot/read behavior only. The later clean-checkout/full-journey rehearsal below now passes; the later Render approval replaces the earlier local-only choice.

## Local credential setup

A blank `.env.example` now reserves OpenAI, Anthropic and two market-data API keys; the local `.env` remains ignored. App launch commands and the read-only Fiber observer load an optional `.env` through Node. Existing runtime defaults and Fiber configuration are unchanged. The AI and reference-price adapters are now connected; see [their contracts](AI_MARKET.md). Separate December 9 connectivity checks passed for OpenAI gpt-6.2-sol, Claude Haiku 5.5, authenticated CoinGecko Demo prices and keyless CoinPaprika prices for CKB/USDT/USDC. These were tiny model requests and read-only prices, not application AI or exchange integration. Secrets remain local.

## Verification

- Environment setup, December 9: the example parses as four empty fields; native optional loading succeeds with both present and absent files; Git ignores the local `.env`. All 45 tests, typecheck, build, documentation checks and isolated startup pass. No live credentials were validated and no API or payment calls were made.

- Documentation workflow, December 9: required reader paths, local links and npm references pass; all **45 tests**, typecheck and build pass. The isolated smoke check verified startup, HTML and both default rooms, then removed its temporary database. Skill frontmatter validation passed. These runs used the existing local dependency installation, not a fresh checkout. Final release rehearsal remains open.

- Negotiation preview: 41 tests/typecheck/build pass; 1366/768/390/320 layouts have no document overflow; ten initial axe scans and one correction scan have zero violations. No API calls or page errors. The independent reviewer scored all five corrections resolved and returned **Ship as the explicitly simulated local preview**.

- Prior app verification on Node 24.14.0: `npm.cmd run check` passed typecheck, **41 tests** and production build before the documentation checks were added. Fee tests cover 1,210 gross / 10 fee / 1,200 net, precision/caps, deterministic primary recipient, old votes and legacy fee-free agreements.
- Default-room verification covers fresh/repeated initialization, legacy migration, preserved custom room content, prepared proposal gaps, full Fits, sample approval rejection and isolation from real matches. Laptop: 60 CKB final contribution gives 1,210 gross / 10 fee / 1,200 net. Hall: eight final admissions, no CKB fee.
- Payment service tests use an explicit fake adapter. They cover lost invoice/send responses, restart, concurrent retries, contradictory evidence, zero routing fees, persisted node bindings, nonqueued polling and receipts surviving unavailable configuration. They do not prove a real Fiber transfer.
- Real local UI flow passes publication, pre-approval gross/fee/net review, independent approvals and fee-locked unpaid plans. Desktop and 390px wallet/payment states have zero axe A/AA violations and no page errors. No payments were sent.
- CCC's UTXO Global adapter was exercised against a **simulated browser provider** with a real ephemeral, unfunded CKB signing key. Rejected signing, account replacement while signing, discarded stale signatures, server proof verification and disconnect revocation passed. Actual JoyID passkeys and installed wallet extensions still need owner-controlled testing.
- The prior payment reviewer returned **Ship for code and dry UI**. The independent navigation reviewer scored all four requested corrections resolved and returned **Ship** for that verdict pass (phone publish visibility, retry recovery, precise search fields and empty-page counts). The Impeccable launcher was unavailable; no detector run is claimed.
- Wallet adapters load on demand (about 263 kB gzip); the build reports that optional chunk over its size advisory. Dependency audit: no high/moderate/critical findings; 20 low-severity transitive findings remain through the elliptic/JoyID/CKB utility chain. See WALLETS.md.

- Navigation verification: isolated fixtures with 500 rooms and 500 offers; 20/24 rendered rows per page; search reaches records beyond the first page; browser back/deep links; room/IF drafts survive reload; lost room and IF replies retry without duplicates; failed reads recover. Eight desktop/390px axe WCAG A/AA audits report zero violations, with no page errors. The real local app database remains separate from these fixtures.
- Landing/input verification: five desktop/390px axe A/AA audits report zero violations and no page errors. Real search typing, Clear/focus, browser back, invalid native form blocking, failed-room-read retry, production empty state and keyboard/forced-colors focus pass. A typed 0.00000001 CKB draft survives reload and publishes as one shannon in an isolated database. Full large CKB/whole quantities and 44px search/remove targets were measured. Independent finish review returned **Ship** after correcting quantity clipping and narrow search controls.
- Motion verification: Replay/Skip/Escape; partial connections never flare; a valid connection flares once; changing search, reloading a saved proposal and opening an existing Fit do not flare; reduced motion suppresses the cinematic. Exact transfers precede phone approval.

- Personal journey verification: isolated two-browser publication, review/edit, personal Fit, waiting approval, agreement and settlement view. Four viewport widths (1366, 768, 390, 320) have no page overflow. Ten axe A/AA scans plus a final form scan show zero violations. Keyboard/search/retry and normal/reduced motion pass. Reviewer scored all eight material fixes and the form-fold regression resolved. No payments were sent; screenshots use test participants.

## Fiber and wallet slice

The December 10 paired-node implementation used this policy: **10 CKB per successfully completed Fit with a native CKB payout**, paid by the primary recipient from gross. Jules needs 1,210 gross for 1,200 net. Posting, unsettled Fits and no-CKB exchanges carry no fee. All payouts and every participant's completion confirmation must precede the separately authorized fee payment. The app does not enforce an atomic deduction or independently prove physical handover.

The in-app invoice, authorization, saved-hash recovery and receipt path is implemented against pinned Fiber v0.11.0-rc1. The owner-authorized 1,210 native testnet CKB payout and later 10 CKB fee both succeeded on December 10. Sender Success, recipient Paid and zero routing fee agree on both bound hashes. Two synthetic-obligation completion confirmations preceded the fee. The same receipts remained complete after app restart and read-only browser verification. [Sanitized evidence](evidence/FIBER_REHEARSAL.md). These two sends are complete; do not repeat them.

## Exact-asset settlement and completion

Held provider quotes can become direct currency Fits or complete a searchable existing Opening. Every participant reviews exact transfer terms and asset identities and approves independently. Approval checks every monetary route, revalidates after awaits and commits immutable IFs. Capacity cannot expire or be released while approved payments may be in flight; reconciliation deducts released provider inventory exactly once after verified payouts.

The adapter binds testnet UDT scripts and precision into invoices and persisted receipts. Normalized reserved names and historical configured aliases cannot masquerade as barter resources. CKB input includes the extra 10 CKB needed to preserve the provider’s net; CKB output preserves the provider fee and checks the recipient’s minimum after both fees. Missing assets and routes block the corresponding actions. This code path has deterministic fixtures and the later [actual cWBTC provider rehearsal](evidence/CWBTC_REHEARSAL.md). Bare CWBTC and normalized/full-width aliases cannot bypass token payment requirements even on a fresh unconfigured installation.

`/#network` shows exact configured assets and the current account’s paired channels. Actual read-only native CKB dry-run/channel inspection passed. Payment routes are checked again before sending and never described as reserved liquidity. Never-sent expired invoices can be explicitly renewed after both nodes verify their unsent status; old hashes persist, including recovery after a lost creation reply. Previously sent or uncertain expired invoices are not automatically replaced. Barter agreements finish through participant completion without money or fee.

Independent backend review returned **Ship for the local backend scope** after 25 focused payment/asset tests passed. It closed normalized aliases, third-asset routes, asynchronous stale terms, provider/protocol fee accounting, actionable route errors and lost-response/expiry recovery. Full local checks pass: **90 tests**, typecheck, build, 45-page documentation validation and isolated startup. The corrected 22-view browser run has zero axe A/AA findings, overflow or page errors and exercises lost replies, persistent errors, keyboard jumps and archived asset metadata. Independent UI review also returned **Ship** after verifying 320/390/1366 layouts, 44px phone actions and stale-modal safeguards with zero payment requests. Release checks are recorded in [the settlement study](design/studies/currency-settlement.md). No genuine USDT/USDC transfer, atomicity, external wallet funding or production custody claim follows from these tests.


At the original paired-node rehearsal, Wallets opened a shared-style CCC chooser with JoyID and UTXO Global first, followed by available compatible wallets. Address/balance and optional server-verified ownership proof are implemented. The wallet does not control or fund the separately paired server-operated Fiber node. Native-wallet external channel funding, production identity/custody remain open; local account recovery is implemented.

Read [Fiber product contract](FIBER_PRODUCT_CONTRACT.md), [setup](FIBER_SETUP.md), [wallet support](WALLETS.md) and [payment/wallet study](design/studies/fiber-wallets.md). Private node data, codes, cookies and test databases remain ignored.

## Clean-checkout release rehearsal

Candidate `7490bac81db249a63908fc6597fcd2c83d7d6e3c` was checked out into a new detached worktree on Node 24.14.0. A fresh `npm ci`, all 90 tests, typecheck, production build, documentation checks and isolated startup passed. No `.env`, node store or database was copied into that checkout. The known optional wallet chunk size advisory and 20 low-severity dependency findings remain; no high/moderate/critical dependency finding was reported.

Four independent browser contexts created an unfamiliar Community projection night room and four IFs through the UI. Three participants exchanged a projector loan, catering trays and venue hours, approved the exact Fit and confirmed completion. The competing fourth Fit became unavailable. No monetary leg or protocol fee was created. The completed agreement survived a process restart and read-only lookup. [Sanitized rehearsal record](evidence/fresh-release-20261210.json). Real native CKB receipt restart evidence is recorded separately above; no additional transfers were made.

## Local workspace

The complete kit moved to `C:\Users\HP\Desktop\Im_In_If_Kit`; the main repository is `C:\Users\HP\Desktop\Im_In_If_Kit\im-in-if`. The guide and all four auxiliary worktrees were retained, including their uncommitted reference work. All 3,300 original files were checked at the destination; the 2,925 files remaining after the Windows partial move were additionally verified by SHA-256. Git worktree paths were repaired and all prior HEADs/statuses matched. The old Downloads workspace contains no files; its empty folder is held open by the active session. Open the Desktop repository for subsequent work.

## Temporary CI runner

The owner exhausted hosted Actions usage and authorized a temporary repository-scoped runner on this PC. Actual policy/check jobs passed for PRs 47–49, including clean dependency installation and documentation smoke checks. The runner registration and IF_CI_RUNNER variable must be removed when this release session finishes. This restores real checks without fabricated statuses or bypassing failures.

## Remote enforcement limitation

GitHub returned HTTP 403 when enabling dev branch protection: this private repository requires GitHub Pro (or public visibility) for that feature. No protection was enabled on dev/main. The repository remains private as requested. Merge commits are enabled; squash/rebase merges disabled; branches retained. CI and agent policy enforce our process operationally, but GitHub does not prevent an owner from bypassing it. Reattempt protection for both branches if the account gains support; do not change visibility or purchase a plan without the owner’s instruction.

## Next gates

1. External integration: the authorized native and official testnet cWBTC rehearsals are complete; preserve their receipt hashes and do not replay them. Genuine USDT/USDC routes remain outside the verified asset set.
2. Owner checks: exercise installed JoyID and UTXO Global prompts. Browser-provider simulations and ephemeral signature tests do not verify an installed wallet. Use the separate personal wallet funding transaction, then check fresh user-funded receipts under the approved split.
3. Registration was confirmed by the organizer and the solo entrant reports submitting Quest 2. No external feedback has been reported. Confirm private judge access, record and test an externally accessible full journey, then submit all four Quest 3 answers on CKBoost. [Demo runbook](DEMO_RUNBOOK.md) identifies each real Fiber integration and labels token simulations.

Official close is Dec 18 at 23:59 UTC, which is Dec 19 at 00:59 in Lagos.
