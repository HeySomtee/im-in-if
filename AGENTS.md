# I’m In If — working contract

Read [PRODUCT.md](PRODUCT.md), [docs/STATUS.md](docs/STATUS.md), and [docs/SPRINT.md](docs/SPRINT.md) first. Before UI work read [DESIGN.md](DESIGN.md) and [docs/design/UI_WORKFLOW.md](docs/design/UI_WORKFLOW.md), which integrates the owner's Thinh Dinh field guide. Read [docs/WORKFLOW.md](docs/WORKFLOW.md) before Git operations. Current user instructions supersede historical briefs.

## Quality and documentation

The owner requires us to go the extra mile on every slice. Apply [docs/QUALITY_BAR.md](docs/QUALITY_BAR.md): examine ten quality lenses, address material gaps and deliver the most valuable overlooked improvement within scope. Preserve the feature freeze and existing authorization boundaries.

Documentation is part of completion. Read [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md) and the project [evidence-docs skill](.agents/skills/evidence-docs/SKILL.md) when behavior, setup, contracts or release claims change. Update reader-facing docs with code; keep current evidence in STATUS. Run `npm run docs:check`; setup changes also need the documented isolated smoke check. Each PR includes `Documentation:` and `Extra mile:` with specific results and limitations. Review the strongest claim against implementation and observed evidence. [docs/REVIEW_GUIDE.md](docs/REVIEW_GUIDE.md) is the judge's navigation path.

## Delivery

- Every feature/fix starts from current `dev` on `feat/<task>` or `fix/<task>`. Use `chore/`, `docs/`, `test/`, `refactor/`, `perf/`, `build/`, or `ci/` for corresponding work.
- Commit selected paths, push, open a PR into `dev`, review diff/checks, then merge. Promote tested `dev` through a separate PR into `main`. Both use merge commits. Never push work directly to main/dev, force-push, or manufacture history. The supplied-kit bootstrap is the sole initial exception.
- The user authorized the private repository and this PR/merge workflow. Continue routine checks and merges without repeatedly asking permission. Never bypass failing checks. Document unavailable remote enforcement honestly.
- One worktree per simultaneous writer. Assign task, paths, contract, acceptance criteria and reviewer. Workers may read all files; coordinate changes across ownership boundaries first. Lead owns integration/GitHub mutations.
- Run relevant tests while implementing; `npm run check` before integration. UI changes need rendered desktop/mobile and keyboard checks, not implementation-mirroring tests. Payment changes need retry, failure and restart coverage.
- Handoff: branch/commit, changed paths, observable result, commands actually run, screenshots where relevant, real versus simulated behavior, remaining blocker. Update STATUS.md when a slice lands.

## Ownership

| Role | Responsibility |
| --- | --- |
| Lead | Scope, API contracts, src/server/start.ts, integration, docs, scripts, CI, releases |
| UI | src/app, src/design, visual studies; agree server contract before consumption |
| Matcher | src/matching, src/server/store.ts, matching/store tests |
| Fiber | src/payments, payment tests, sanitized testnet evidence |
| Reviewer | Read-only diff, contract, accessibility, failure-state and evidence review |

## Invariants

- An IF is a conditional offer; a Fit is a compatible combination; an Opening is an unmet condition. Proposal, approval, payment and physical fulfillment are distinct states.
- A room draft is private to its account and browser. Label its controls “Add to my draft” and “Remove from my draft”. On a published shared proposal, each participant can remove only their own offer until agreement. Enforce this in the server. The creator can close the unagreed proposal. Keep saved transfers read-only. Test with independently created offers and separate accounts.
- After people have posted their offers, deliver proposals, counteroffers and Fits in their own My trades and room. Use authenticated WebSocket refresh plus a persistent account-specific read path on return. Verify two independent sessions, one disconnected/reconnected browser and an unrelated account. Never require someone to relay the result URL. E2E steps name the actual rendered controls and show where a returning tester resumes.
- For a first visit, show the next action in ordinary trade language. Let people say what they can give and what they want before room choice. Preserve their draft through the next step, distinguish invitation from sign-in, and provide a path back to a created room even when it contains no open offers.
- Keep matching generic and examples data-driven. Use explicit integer resource/money units. Exercise unfamiliar niches and competing Fits.
- Derive live Fits from stored IFs. Show transfers and individual approvals. Acceptance survives retries, stale reads and competing Fits sharing IFs.
- Keep keys, cookies, RPC secrets, preimages, databases and node stores out of Git, logs and client bundles. Payments use server-side adapters.
- Posting IFs is free. Fiber payments and the agreed-Fit success fee are core product behavior; read docs/FIBER_PRODUCT_CONTRACT.md before payment work. The owner confirmed 1 CKB per new successful Fit with a CKB payout, paid by the primary CKB recipient from gross; matcher minima apply to net. No fee on discovery, posting, unsettled Fits or non-CKB trades. New checkouts reserve the fee from the contributor’s approved gross, pay the recipient net directly, and collect the held fee after completion. Use participant funds for each personal payout and label archived operator-funded receipts.
- A receipt proves its bound leg only. Never imply atomic settlement or physical fulfillment from one payment. Label simulated previews, testnet scaling and unverified payment states.
- Standalone currency orders use hosted testnet escrow. Bind both approvals to the exact assets, amounts and wallets. For market orders, recheck two fresh prices and the customer’s after-fee minimum when the provider accepts. Verify both payouts before recognizing the fee. Try usable routes before offering a separately priced channel setup. Preserve each funding limit and the original receipt on retries.

## Approved design and AI library

The owner approved the compact cinematic direction for the actual app on December 8 and authorized implementation using its design principles and AI design library. Use [docs/design/AI_DESIGN_LIBRARY.md](docs/design/AI_DESIGN_LIBRARY.md) and [component contracts](docs/design/agent-library/components.md) before each UI slice. Reuse the real components at `/#design`; room discovery is `/#rooms` (`/#board` is an alias). The original preview remains a labeled reference. The default route is the landing implemented in the approved material; owner feedback on that new composition remains open. Approval of design never implies payment verification.

The owner rejected the first three directions as oversized, then called the compact desk much better but not the final direction. Preserve its density: one 52px header, 20–22px room titles, 12–13px operational text, 32–34px desktop controls and 44px mobile targets. Important terms and the primary action must appear in the first viewport. Align paired desktop panels at their top and bottom edges across selection/review states; mobile panels keep natural height. Avoid large serif statements, multiple stacked headers and workspace marketing footers. Extend the approved material to new app screens with the same density and review requirements.

The owner explicitly requires a cinematic opening and bid-to-Fit sequence, a work-mat/architectural schematic Fits pad, intricate technical offer arrangement and visible glass. These are required shared product features, superseding earlier optional-cinematics guidance. See docs/CINEMATIC_FITS_PAD.md. The full stacked I’m In / italic If wordmark replaces the cut-letter monogram. Keep Replay and keyboard Escape, reduced motion, once-session entrance and truthful proposal/payment separation. Only a verified invalid-to-valid Fit transition in the same proposal may trigger the short flare; partial connections show the remaining gap. Verify normal/reduced motion with sequential frames; never infer smoothness from one screenshot.

Use small readable modern type, intentional spacing and selective glass/specular edges. Share tokens/primitives; preserve keyboard, mobile, reduced-motion, reduced-transparency and forced-colors behavior. Inspect rendered results. Reference projects supply selected ideas, not their architecture or product rules.

For each screen, state audience, task, primary action and one memorable event; inspect the baseline before changing it. Keep the original laptop/dock $50 reveal in the historical preview. The owner now requests prepared default rooms one connection short: Laptop exchange uses up to 60 CKB from the repair shop to fund a 1 CKB fee and 1,200 net; Saturday at the hall needs eight final admissions. Label prepared participants as examples, isolate their matching from real offers, and deny example approvals/payments. Initialize idempotently without replacing user content. Compare the same state before/after at desktop and 390px, then get an independent visual review. Moving/comparing cards never commits offers or payments. Centralize motion, keep optional cinematic media local with static/reduced-motion fallbacks, and remove copy repeating adjacent controls. Preserve essential sample/payment disclosures. Do not copy reserved-rights app code or install a reference's dependency stack wholesale.

## Wallet access and onboarding

Keep wallet status compact: on-chain balance, shortened address and copy in the desktop header, inside Wallets on phones. Restore an authorized connection after refresh without prompting to reconnect or sign. New admitted users get an unfunded in-app wallet automatically; never ask them to create it manually. Preserve existing encrypted wallets and explicit funding/payment approval. E2E instructions must name the actual buttons and the navigation path, starting with wallet connection and funding.

## Checkbox material — mandatory

The owner requires **clear, unfrosted glass checkboxes everywhere**. Use the shared native checkbox rule in `src/design/system.css`: fully transparent face in unchecked, checked, indeterminate, hover, focus and disabled states. No opaque or translucent fill, no gradient wash, no backdrop/filter blur and no shadow haze. Glass comes from the thin directional rim and crisp tick; never reuse panel glass on a checkbox. Preserve keyboard focus, 44px phone label targets and native forced-colors accessibility fallback. No per-screen override may reintroduce frost. Review actual computed styles and rendered states on desktop and phone before shipping any checkbox change. Use current-build images for completion evidence; identify historical captures explicitly and do not present them as the current implementation.

## Shared screenshots

Preserve each original. Before sharing any image, make a separate copy named `<description>-YYYYMMDD-HHMMSS-<random6><original-extension>` using a descriptive lowercase kebab name, Africa/Lagos time, and a fresh six-character lowercase hexadecimal suffix. Check collisions. Link directly to the copy by its filename, even when also displaying it inline.

## Hackathon

Follow docs/HACKATHON.md. Feature freeze: **11 December 2026, 23:59 Lagos**; Dec 12–14 is protected verification/demo buffer. Preserve truthful provenance, AI attribution, research evidence and incomplete-feature disclosures. Never present previews as live payments.

## Demo story — mandatory

Follow [docs/DEMO_RUNBOOK.md](docs/DEMO_RUNBOOK.md). The owner requires approximately 20 seconds of simple, polished animated explanation before app footage: both a direct two-person goods trade and a larger blocked trade unlocked by a fifth independent offer. Show the same matching rule in both. Follow with approval and separately labeled Fiber payments through a currency provider into the supported preferred token. Introduce “IF” and “Fit” at the events that give them meaning; never lead with a glossary. Preserve the distinction between compatibility, authorization and separate payments. The opening is labeled concept illustration; real receipt proof comes from the app. Film the live Currencies walkthrough in portrait phone view from provider quote through the treasury receipt. Follow the [video directory’s capture direction](recordings/README.md#film-the-currency-exchange-in-portrait). “Bridge IF” is the proposed name for a provider offer with multiple currency routes, pending naming review. No video completion or universal token/atomic-swap claim without evidence.

## Live state ownership

The verified testnet Fiber identities now run on Render. Follow [HOSTING](docs/HOSTING.md) before release operations. Local `.fiber` and migration directories are preserved backups, not runnable peers; never start them alongside Render or restore stale state over newer channel updates. Use the existing receipt hashes for read-only checks, not repeated payouts.
