# I’m In If

[Watch the six-minute demo](https://im-in-if-8lka.onrender.com/demo/) · [Open Payment proofs](https://im-in-if-8lka.onrender.com/demo/#payments) · [Download the testnet records](https://im-in-if-8lka.onrender.com/demo/testnet-receipts.json)

Publish an offer for an exchange you would join if your terms can be met. The board finds combinations of offers and shows who would give what to whom. Create a room for any niche. A room organizes the board. A compatible offer from another room can complete a Fit.

**Follow one paid Fit at 00:53.** Daniel has CKB. Amara wants test cWBTC for her ticket. Tobi takes 10 CKB from Daniel and sends 0.01 test cWBTC to Amara. Fiber holds the separate 1 CKB fee until both payouts are verified and all three confirm. The handover was staged. The [three payments](docs/evidence/ticket-fit-testnet-20261218.json) used project-operated wallets on public CKB testnet.

**Try it without an account.** Open the [hosted laptop room](https://im-in-if-8lka.onrender.com/#rooms/exchange), choose **Connect final offer**, then **Review example Fit**. If you have visited before, use **Reset example** first. Look for the repair shop taking the spare dock and Jules receiving 1,200 CKB after the 1 CKB fee. This is a practice proposal. Nobody can approve it or spend funds. Real participation on the hosted pilot requires an individual invitation.

Want to pay CKB and receive a different currency? Choose a provider, enter an exact payout or a market-price minimum after fees, and approve the order. The project runs a testnet escrow service for standalone orders. Once both deposits are confirmed it pays each wallet over Fiber and checks both receipts. A currency provider can also join a room Fit, where participants authorize separate payments. [Four-step testnet walkthrough](docs/PAYMENT_E2E.md) · [Verified payment receipts](docs/evidence/held-currency-order-testnet-20261216.json)

For reviewers, start with the [evidence guide](docs/REVIEW_GUIDE.md). It separates the guest example, local barter and funded Fiber tests. Contributors follow the [documentation standard](docs/DOCUMENTATION.md) and [project quality bar](docs/QUALITY_BAR.md).

## Run locally

Install Node 24.14.0 (pinned in .nvmrc), clone the private repository and open it in VS Code. Use `npm.cmd` in PowerShell if execution policy blocks `npm.ps1`.

```sh
npm ci
npm run demo
```

Open http://127.0.0.1:4173 for the landing page. No keys are needed for the practice room or the local barter below. Actual payments require the [Fiber setup](docs/FIBER_SETUP.md), funded testnet channels and reachable receiving wallets. Try the laptop trade as a guest or choose **Make an offer** to enter what you can give and want back. **My trades** at /#me gathers your offers, relevant Fits, agreements and local drafts. **My rooms** finds rooms you created, including empty rooms. /#rooms opens searchable rooms (/#board remains an alias). New rooms, new IFs and exact Fit reviews have dedicated, shareable routes. /#design is the interactive design library; /#preview preserves the approved sample reference. Stop with Ctrl+C. During development use `npm run dev` for hot reload. SQLite creates .data/board.db automatically. Offers and agreements persist across restarts. A local HttpOnly cookie holds a revocable account session. Save a recovery key or link a signing wallet at /#account before changing browsers; [account access](docs/ACCOUNTS.md) explains recovery and session management. Use separate profiles or different browsers for independent people. Two tabs in the same profile share one identity.

## Local API credentials

Copy [.env.example](.env.example) to `.env` if the local file does not exist. Fill in `OPENAI_API_KEY` and `ANTHROPIC_API_KEY` there; keep the tracked example blank. Use a CoinGecko Demo key for `MARKET_DATA_PRIMARY_API_KEY`. CoinPaprika is the keyless secondary feed; leave `MARKET_DATA_SECONDARY_API_KEY` blank. The app uses OpenAI for structured drafting/search planning and Claude as a transport/format fallback. Both AI providers are optional; manual exchange flows work without keys. See [AI and market contracts](docs/AI_MARKET.md).

`npm run dev`, `npm run demo`, `npm run preview` and `npm run fiber:observe` load `.env` if present, using the pinned Node runtime. Existing process environment values take precedence. Restart the process after editing credentials. Missing or empty provider credentials leave the current local exchange available. Runtime overrides such as `PORT`, `IF_DATA_DIR` and `FIBER_CONFIG` are omitted so their existing defaults stay intact.

The local `.env` is ignored by Git. Keep secrets server-side and never give them a `VITE_` prefix, which exposes variables to browser code. Never put API keys in screenshots, PR descriptions or the example file.

## Try a niche nobody seeded

1. Create a room called Print studio. In your first browser publish “Ari offers press time.” Give 1 press hour and ask for 20 translated lines.
2. In a second browser publish “Bea translates.” Give 20 translated lines and ask for 2 kiln passes.
3. In a third browser publish “Chen fires ceramics.” Give 2 kiln passes and ask for 1 press hour. Use the same resource labels and units. You can put this IF in another room.
4. Select the same suggested Fit in each browser; compare participant IF IDs and any cross-room labels. Each person sees the proposed transfers before approving. To see competing Fits first, use a fourth profile to post another offer with Chen’s terms. Completing either Fit closes the shared IFs.
5. Approve the same transfers in the three participating profiles. After the agreed handovers, each person chooses **Confirm my exchange is complete**. Reopen **My trades → History** to verify completion. This exchange has no currency leg or success fee.

Every app startup ensures two default rooms: Laptop exchange and Saturday at the hall. Their stable links survive restarts without creating duplicates. Create additional rooms and post your own IFs in any room. Each default room includes labeled example participants, prepared one connection short. Link the repair shop for 1,201 CKB gross / 1 fee / 1,200 net, or the final eight admissions at the hall. Examples cannot approve or pay and cannot match real IFs. Existing user content and older hidden samples stay intact. Clear preserves your choice; Reset example restores the starting proposal.

## Supported terms

Each IF specifies up to 12 resources on either side, integer base-unit quantities (enter CKB with up to eight decimals), and an optional shared availability window. Supply is a maximum. Every requested unit must be allocated. The matcher uses resource labels normalized for case and whitespace. Give a specific event, location, asset or denomination its own label. For smaller units use names such as “USD cent” or “studio minute.” One IF per actor may participate in a particular Fit. Separate IFs are separate commitments.

The search grows a group by its unmet resource and stops that branch when it is funded. It ranks candidate Fits by fewest IFs, then ID, and deduplicates reordered members. It checks actor uniqueness, time overlap, transfer quantities and connectedness. It looks for self-contained alternatives and uses one deterministic transfer plan per group. Some feasible supersets or alternative allocations can be omitted. The engine supports a default bound of 12,000 distinct states and 24 parties per branch. Live discovery uses a smaller 3,000-state search over at most 200 resource-connected candidates, anchored to the current offer page; it returns at most 12 suggestions. Room results are server-paginated in pages of 20 and offers in pages of 24. Search covers all stored active offers, but match discovery is deliberately bounded and may omit possible Fits. Exact selected proposals are reverified independently of the discovery limit. The board reports when a bound is reached. It does not interpret free text, verify physical delivery or reserve stock across different IFs from the same person. This is a local, single-process product foundation. Public identities, stock reservations across generic/physical IFs and measured production capacity are separate work. Provider declared-capacity reservations are implemented separately below.

## Repository map

| Path | Responsibility |
| --- | --- |
| src/app | Room board, IF composer, Fit comparison and participant approvals |
| src/design | Shared components, typography, colors and controls. Preview at /#design |
| src/matching | Validated terms, allocation, candidate search and verification |
| src/server | HTTP, SQLite, local sessions and isolated example fixtures |
| src/ai | Actor-scoped AI runs, structured models, real search tools and constrained alternatives |
| src/market | Two-source reference prices and exact base-unit conversion |
| src/payments | Bound Fiber invoices, authorization, recovery, receipts and CKB wallet proofs |
| tests | Native Node tests for matching, storage and Fiber observations |
| .codex/agents | Scoped UI, matcher, Fiber and independent reviewer instructions |
| .github/workflows/check.yml | One pull-request check |
| docs/briefs (local kit only) | Original product and film handoffs including naming and visual direction |
| docs/design | Tracked visual studies and reference screens, plus an optional local cinematic archive |
| docs/SPRINT.md | Worktrees, kickoff prompt, ownership and release order |

The shared commit policy is in docs/COMMITTING.md. The approved app direction and agent component contracts are in docs/design/AI_DESIGN_LIBRARY.md. The prior landing remains archived at /#landing-archive; the new public landing at the root extends the approved compact material.

## Delivery and design exploration

Private repository: [HeySomtee/im-in-if](https://github.com/HeySomtee/im-in-if). Every feature/fix follows work branch → PR into dev → promotion PR into main, with checked merge commits. See [workflow](docs/WORKFLOW.md), [current handoff](docs/STATUS.md), [product contract](PRODUCT.md), and [design exploration](DESIGN.md).

Open [the cinematic Fits pad](http://127.0.0.1:4173/#preview) after `npm run demo`: a new IF identity assembles and lands in the header, while glass offers sit on a switchable work mat or architectural schematic. Connect the $35/$50 bid to see the proposal form, then try simulated approvals. Replay opening, Skip and reduced motion are supported. Compact typography, first-screen phone actions and aligned desktop panels are preserved. Compare [the earlier compact finish](http://127.0.0.1:4173/#preview-compact). The live app remains at `/#board`. [Current study and evidence](docs/CINEMATIC_FITS_PAD.md). The three oversized directions remain rejected and archived at `/#preview-archive/obsidian/landing`; merging a preview does not approve a production design direction.

UI delivery follows the [field-guide workflow](docs/design/UI_WORKFLOW.md): brief one screen, critique its baseline, reuse shared material, compare desktop/390px behavior, and independently review before promotion. The [supplied Thinh Dinh research guide](docs/design/references/Thinh_Dinh_Design_Field_Guide.md) is preserved with source links; its older skill snapshot and reference dependency stacks are not installed wholesale.

The hackathon closes December 18, 2026 at 23:59 UTC (December 19 at 00:59 Lagos). [Requirements and open compliance gates](docs/HACKATHON.md).

## Checks

| When | Command |
| --- | --- |
| Matching changes | npm run test:match |
| Approval or persistence changes | npm run test:store |
| Receipt observation changes | npm run test:fiber |
| Documentation links and commands | npm run docs:check |
| Setup or run-instruction changes, after build | npm run docs:smoke |
| Before merge or recording | npm run check |

The local barter walkthrough needs no Docker, wallet, external API or test framework. npm ci requires access to the dependency registry. After installation the product runs locally, including fonts.

## Fiber and wallets

For a new Fit, participants fund their own Fiber wallets. A buyer who commits 1,201 CKB sends 1,200 CKB to the seller and reserves 1 CKB for the treasury. The seller approves that net payout up front. Fiber holds the fee until the payouts have proofs and everyone confirms completion. Posting and goods-only trades are free. [Fee contract](docs/FIBER_PRODUCT_CONTRACT.md)

New admitted users get an unfunded browser-local wallet automatically. Open the header wallet menu → **In-app wallet**, then **Add funds** to review a deposit from JoyID, UTXO Global or another supported signer. Existing passphrase-protected wallets still use their original unlock. Keep both participants’ wallet tabs open during checkout. [Wallet setup](docs/WALLETS.md#fund-a-personal-payment-wallet) · [Owner E2E](docs/E2E_GUIDE.md)

Configure three distinct loopback testnet nodes using [FIBER_SETUP.md](docs/FIBER_SETUP.md). Without configuration, existing receipts remain visible and new payments are unavailable. The current implementation and real-versus-simulated evidence are recorded in [STATUS.md](docs/STATUS.md). No completed application payment should be claimed solely from passing test doubles or funded channels.

The read-only observer remains available with FIBER_SENDER_RPC and FIBER_RECEIVER_RPC:

```sh
npm run fiber:observe -- 0xYOUR_64_HEX_DIGITS
```

Cross-currency request: CKB contribution / USDT received requires a verified token and conversion provider. The adapter and provider-to-Fit path are implemented; actual USDT/USDC settlement stays unavailable in this local configuration until genuine token identities and funded routes are verified. See [asset support and integration contract](docs/ASSET_SUPPORT.md).

## Share an Opening and negotiate

Use separate browser profiles for separate participants. In a room, publish an offer and use **Add to my draft** to compare it with other people’s offers. Removing a card changes your own private draft. Choose **Share Opening**, review the selected participants, give it a title and publish. Private browser proposals never appear in the Openings directory automatically. Prepared example participants cannot be shared.

**Openings** searches and pages through explicitly shared proposals. Each shows missing resources and possible surplus; surplus is not a guaranteed payout. Open one and choose **Connect your IF** to search your own offers, or **Counteroffer** beside a participant to propose revised conditions. Review and send the alternative; the original IF remains unchanged until its owner accepts.

The owner sees the original and proposed terms together. Acceptance withdraws the original and creates a new immutable IF. The resulting Fit has a new identity and requires fresh participant approvals. No counteroffer or connection sends a payment. A stale revision is rejected: reload, compare the latest terms and submit a fresh proposal. Lost responses can be retried without creating duplicates. Each person can remove their own offer from an unagreed shared proposal. If the final contributor leaves, it closes. The creator can also close the proposal. Published offers keep their independent status. A completed agreement preserves the exact terms everyone approved.

Implementation: [negotiation service](src/server/negotiation.ts), [regression checks](tests/negotiation.test.ts), [screen contract](docs/design/studies/shared-negotiation.md).

## Ask the assistant; review the result

In **Write an IF**, open **Describe your IF**, state quantities and units on both sides, and choose **Draft with AI**. Answer any clarification by editing your description. **Use these conditions** replaces the editable form only after you choose it. Review and publish separately.

On a real shared Opening, choose **Find a way · AI**. The model plans resource searches, the app searches stored offers and verifies candidate Fits, then validates proposed give-limit changes against unchanged minimums and availability. Review a Fit or review/send a counteroffer through the existing flow. The IF owner still decides whether to accept. Results, actual search counts and model provenance survive reload; changed Opening revisions disable old result actions. No model can publish, approve or pay.

Open **Currencies** to compare CoinGecko and CoinPaprika and calculate a reference estimate. Both assets need two fresh sources within 2%; stale or disputed prices block an estimate. Provider fees are 0–5%, rounded down to the output base unit. The separate 1 CKB Fit fee is not part of this reference calculator. USDT/USDC price support does not enable a Fiber token route. [Failure recovery, limits and sources](docs/AI_MARKET.md).

## Offer several currency branches

Open **Currencies → Provider IFs → Your provider IF** to publish currencies, available amounts and a fee of 0–5%. A customer can follow the market with an optional after-fee minimum, or propose an exact amount for the provider to accept. **Your requests** keeps the quote when you leave. Reserving fixes the displayed amounts for 30 minutes. Both sides must then approve the Fit. [Full walkthrough and recovery](docs/PROVIDER_IFS.md).

Capacity is declared, not verified funds. From a held quote, choose **Prepare a currency Fit** to exchange directly or search your shared Openings. Review exact transfers, asset identities and the separate success fee, then collect each participant’s approval. Payments have their own authorizations and receipts; no atomic swap is implied. Missing assets block settlement, and the verified local configuration supports native CKB and official testnet cWBTC. The latter has no monetary value; BTC market prices are a demonstration reference only.

**Wallets → In-app wallet** shows the participant’s channels. **Network readiness** lists configured assets and historical paired-node channels. Both views allow inspection before spending. [Real authorized CKB payout and fee evidence](docs/evidence/FIBER_REHEARSAL.md) and [actual provider-driven cWBTC receipts](docs/evidence/CWBTC_REHEARSAL.md) are separate from the synthetic token regression/browser fixtures. [Demo runbook](docs/DEMO_RUNBOOK.md) records the correct integration callouts and remaining submission gates.

## Hosted release

For the owner’s consolidated test pass, follow the [simple E2E guide](docs/E2E_GUIDE.md).

Try the [hosted testnet app](https://im-in-if-8lka.onrender.com). Guests can browse; posting, AI and approvals require a private one-use participant invitation. Save a recovery method in Account access before switching browsers. The [Render deployment](docs/HOSTING.md) keeps SQLite and the three server-operated Fiber nodes on a persistent disk. [Current release evidence](docs/STATUS.md) covers migration, existing receipts, public access and redeploy continuity; installed-wallet signing and owner acceptance remain separate gates. No keys or database contents belong in Git.
