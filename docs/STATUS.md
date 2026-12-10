# Current handoff — December 10, 2026

## Current implementation

The owner approved the current design for actual implementation. The default route is the new public landing. `/#rooms` (also `/#board`) searches stored rooms, with server-side pagination; each room has searchable offers, Suggested Fits and Agreements sections. Creation and exact Fit review use separate routes. `/#design` is the interactive shared component library. `/#preview` preserves the approved sample; the unselected prior landing is archived at `/#landing-archive`.

The live flow creates rooms, publishes immutable offers, links/unlinks a bounded proposal, explains missing units, finds cross-room Fits, withdraws owned IFs and records unanimous agreements. Proposal drafts and creation drafts survive refresh. Search, filters and result pages live in the URL and work with browser back. App startup ensures Laptop exchange and Saturday at the hall as default rooms, using stable IDs without duplicates. The two defaults now include labeled prepared examples one contribution short; legacy samples remain hidden and real content stays intact. Example matching is isolated from real IFs, and sample approvals/payments are denied. Existing empty drafts receive the starting proposal once; explicit Clear and nonempty drafts persist. Each approval belongs to the browser's HttpOnly session; samples are labeled and cannot be impersonated. Committing a Fit invalidates alternatives sharing its IFs. The completed inspector preserves exact saved transfers and leads into per-leg Fiber payment and separate completion confirmations.

Shared glass, compact type, white/sand/glacier wordmark, schematic canvas, custom scroll rail and cinematic opening are reused. Only a verified invalid-to-valid draft transition produces the short flare. Initial loading, switching Fits and approvals do not. Thinh's source guide remains intact; [AI design library](design/AI_DESIGN_LIBRARY.md) and component contracts are linked from AGENTS and the UI agent profile. Its companion ZIP/catalog were not available locally.

The landing was revised after the owner rejected its first composition as basic and preview-like. Working room discovery now leads the page beside the full identity on layered glass; customer chrome uses network status and keeps implementation details in explicit disclosures. Shared fields use a single thin focus edge. Search preserves typing across debounced URL changes and restores focus after Clear. Fractional CKB drafts remain text until submission; supported amounts remain fully readable on phones. See [landing presence](design/studies/landing-presence.md). Owner taste feedback on this revision remains open.

The personal journey now has `/#me` for owned IFs, relevant Fits, saved approvals, agreements and local drafts. Dedicated IF creation includes exact review/edit before publication; success leads to discovery/sharing. Empty rooms explain the first action with measured spacing. Next actions follow actual approvals and agreements. See [personal exchange](design/studies/personal-exchange.md).

## Clear glass checkbox refinement

The owner requested almost transparent checkboxes with little or no frost. All native checkboxes now share an 18px clear surface, crisp tick and thin focus cue; no blur. Desktop/390px comparison, keyboard and forced-colors checks pass, with unchanged layout. Independent verdict: Ship for this refinement. [Evidence](design/studies/clear-glass-checkboxes.md).

## Account access

Local account sessions, recovery keys, wallet link/sign-in and replacement are implemented. Existing cookie identities retain their IFs; recovered accounts retain approvals, providers and paired nodes. Browser drafts are isolated by account. Session revocation and explicit expired-session restart prevent stale tabs from changing the active account. Wallet ownership proofs remain separate from account signatures and payment authorization. [Account guide](ACCOUNTS.md).

Focused account tests pass with real ephemeral CKB signatures, key rotation, session expiry/revocation, wallet replacement and interrupted verification. The full 75-test suite, typecheck, build and isolated documentation startup pass. Seven desktop/390/320 rendered states have zero axe WCAG A/AA findings or document overflow. Two-browser E2E verifies recovery, retained IFs, revocation, stale requests without replacement cookies, account-isolated drafts, sign out/restore and keyboard controls. Independent review returned Ship for local account access after closing cookie races, wallet replacement, spacing and chooser focus/contrast findings. The owner explicitly authorized the existing 1,210 testnet CKB payout and later 10 testnet CKB fee on December 10; execution remains pending. Hosting stays local at the owner's request.

## Shared negotiation

Openings and Counteroffers now use SQLite state and dedicated routes: `/#openings`, an individual Opening, connect-own-IF search, sharing and counteroffer review. Only explicitly shared proposals enter discovery. Owner acceptance publishes an immutable replacement and withdraws the old IF; prior Fit approvals cannot carry over. Version checks prevent overwriting newer proposals, and retry keys recover lost replies. Samples remain excluded. Phone navigation uses a compact native disclosure with 44px links and Escape support.

Local verification on December 10: six new negotiation regression cases pass. The isolated two-browser journey covers sharing, searchable contribution, counteroffer review, owner-only acceptance, persisted reload, zero inherited approvals, search/focus recovery, failed-read Retry and the real invalid-to-valid flare. Fifteen desktop/tablet/phone views at 1366/768/390/320 report zero document/header overflow, no page errors and no axe WCAG A/AA violations after correcting the first narrow-header failure. The full local check suite (51 tests), typecheck, build, documentation checks and isolated startup pass. The independent review required five fixes: owner action discovery, full availability comparisons, expired proposal capabilities, cross-room review links and readable narrow search. The independent focused verdict scores all five resolved: Ship for the reviewed shared-negotiation scope. No application payment was sent.

## AI and market assistance

Live optional AI now drafts editable IFs and researches shared Openings through real database queries and the deterministic matcher. Proposed counteroffers preserve minimums, resource identities and availability; only owner acceptance changes an IF. Actor-scoped runs survive reload, retries preserve request IDs, interrupted runs recover as explicit errors, and changed or withdrawn participants invalidate old results. The user-facing summary comes from verification rather than model prose. OpenAI gpt-6.2-sol is primary, with Claude Haiku 5.5 transport/format fallback; refusals are not bypassed.

The currency desk compares CoinGecko Demo with keyless CoinPaprika for CKB/USDT/USDC. Two fresh agreeing sources are required for an integer reference estimate; the independent provider fee is capped at 5% even at tiny precision. Estimates do not reserve funds or enable token payments. The 10 CKB Fit success fee remains separate. [Behavior, privacy and recovery](AI_MARKET.md).

December 10 evidence: live synthetic AI draft, three-person stored-offer Fit, constrained counteroffer and direct Claude structured output passed. Live prices from both sources passed. The browser journey exercised editable handoff, counteroffer send/owner acceptance, stale actions, lost-response Retry, disabled duplicate request, reload, changed estimate inputs, fee rejection, keyboard access and simulated cache expiry. Fourteen desktop/tablet/phone views pass overflow and axe A/AA checks; the small-phone glass text was separately inspected in a scrolled viewport. Full checks pass with 64 tests, plus isolated documentation startup. [Design study and evidence](design/studies/ai-market-assistance.md). Independent finish review: Ship for this AI/reference-price scope, with no material defects remaining after the recorded corrections. Actual asset routes, production identity and Fiber receipts remain separate gates.

## Multi-branch provider IFs

Provider discovery, dedicated creation/review, branch quoting, exact reservation review and private request history are implemented. Each browser identity has one provider IF with up to three accepted and three output currencies. Branches releasing the same asset share one declared capacity pool. Market reference rates and a transparent 0–5% provider fee determine net output; a stated recipient minimum is checked after that fee. A quote is immutable and expires with its source snapshot. Reserving is explicit, atomic at the local database level and retry-safe. Either side may release; restart preserves holds and expiry restores capacity. Pause stops new reservations; edits cannot remove reserved inventory. None of these actions sends money or collects the 10 CKB Fit fee.

December 10 evidence: six provider regressions and the full 70-test suite pass, with typecheck/build/docs checks. The three-browser journey used live prices with synthetic counterparties and exercised publication, search, currency changes, exact review, competing branches, lost/late responses, cancellation failure/retry, reload, provider release, pause and capacity-edit rejection. Twenty-two responsive views at 1366 and 390/320×844 pass accessibility/overflow checks; native keyboard controls reach and activate the explicit reserve action. Independent read-only verdict: Ship for this provider-planning scope, no material defects remaining. [Provider contract](PROVIDER_IFS.md) and [study/evidence](design/studies/provider-ifs.md).

Capacity is declared, not proof of funds or channel liquidity. Provider reservations do not enter payable Fits while exact token assets/routes and both payment legs remain unverified. Current settlement still supports native CKB only. The reference calculator remains separate and does not reserve anything.

## Negotiation feature preview

`/#preview-negotiation` adds an isolated, interactive concept for Counteroffers, a currency provider and payment readiness. Sample terms recalculate local alternatives through the existing matcher; constraints protect Jules's net minimum and include the 10 CKB fee. A fictional DEMO USD quote illustrates provider inventory, spread, gross/net and expiry. Route checks, held commitments, cancellations and releases are explicitly simulated. No LLM, live quote provider, wallet action, Fiber RPC or persistence is connected to this route. Production matching/payment behavior is unchanged.

The demo workflow now requires explicit Fiber capability callouts whenever a demonstrated feature uses Fiber, while identifying simulations and future integration. The cheeky provider narration is retained in [the preview study](design/studies/negotiation-preview.md).

## Documentation and quality workflow

The owner requires a project-wide extra-mile standard. QUALITY_BAR.md defines ten review lenses with scope and deadline discipline. DOCUMENTATION.md adapts public Google, AWS, SpaceX, Diátaxis and architecture-decision guidance into reader paths and evidence rules; the local evidence-docs skill supplies author/reviewer prompts. REVIEW_GUIDE.md maps all nine judging areas to code, checks and explicit limits. PR fields and CI check documentation impact, local links and npm command references. These mechanisms do not prove claims true or complete the submission gates. The isolated documentation smoke check covers local boot/read behavior only; a fresh-checkout, full-journey and hosted release rehearsal remains required.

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

The fee is confirmed: **10 CKB per successfully completed Fit with a native CKB payout**, paid by the primary recipient from gross. Jules needs 1,210 gross for 1,200 net. Posting, unsettled Fits and no-CKB exchanges carry no fee. All payouts and every participant's completion confirmation must precede the separately authorized fee payment. The app does not enforce an atomic deduction or independently prove physical handover.

The in-app invoice, authorization, saved-hash recovery and receipt path is implemented against pinned Fiber v0.11.0-rc1. Three actual native testnet nodes are funded and their two channels are ChannelReady. An application payout/fee has **not** been sent or verified. Automatic approval review blocked the proposed 1,210 CKB payout plus 10 CKB fee rehearsal because explicit transfer authorization was missing; the owner explicitly authorized these two testnet transfers on December 10; resume the existing rehearsal. Do not bypass that gate or invent receipts.

Wallets opens a shared-style CCC chooser with JoyID and UTXO Global first, followed by available compatible wallets. Address/balance and optional server-verified ownership proof are implemented. The wallet does not control or fund the separately paired server-operated Fiber node. Native-wallet external channel funding, production identity/custody remain open; local account recovery is implemented.

Read [Fiber product contract](FIBER_PRODUCT_CONTRACT.md), [setup](FIBER_SETUP.md), [wallet support](WALLETS.md) and [payment/wallet study](design/studies/fiber-wallets.md). Private node data, codes, cookies and test databases remain ignored.

## Local workspace

The complete kit moved to `C:\Users\HP\Desktop\Im_In_If_Kit`; the main repository is `C:\Users\HP\Desktop\Im_In_If_Kit\im-in-if`. The guide and all four auxiliary worktrees were retained, including their uncommitted reference work. All 3,300 original files were checked at the destination; the 2,925 files remaining after the Windows partial move were additionally verified by SHA-256. Git worktree paths were repaired and all prior HEADs/statuses matched. The old Downloads workspace contains no files; its empty folder is held open by the active session. Open the Desktop repository for subsequent work.

## Remote enforcement limitation

GitHub returned HTTP 403 when enabling dev branch protection: this private repository requires GitHub Pro (or public visibility) for that feature. No protection was enabled on dev/main. The repository remains private as requested. Merge commits are enabled; squash/rebase merges disabled; branches retained. CI and agent policy enforce our process operationally, but GitHub does not prevent an owner from bypassing it. Reattempt protection for both branches if the account gains support; do not change visibility or purchase a plan without the owner’s instruction.

## Next gates

0. Verify exact token identities, provider liquidity and both Fiber asset legs before enabling cross-currency fulfillment. AI-assisted drafting/negotiation, two-source reference prices and multi-branch provider planning/reservations are implemented. CKB contribution / USDT received remains gated on the actual token and route evidence. See [asset support](ASSET_SUPPORT.md); the current adapter is CKB-only and is not an automatic swap service.

1. Run the two explicitly authorized testnet payments and record sanitized Fit-bound sender/recipient receipt evidence. Resume the existing rehearsal rather than creating duplicate transfers.
2. Test JoyID and UTXO Global with actual owner-controlled wallets. Decide the production wallet-to-Fiber custody/funding architecture before claiming self-custody.
3. Close hosting, identity/invite, research, recording, registration/quest and judge-access gaps; collect feedback on the new landing without reopening the approved app direction.

Freeze Dec 11 23:59 Lagos; buffer Dec 12-14; official close Dec 19 00:59 Lagos.
