# I’m In If — working contract

Read [PRODUCT.md](PRODUCT.md), [docs/STATUS.md](docs/STATUS.md), and [docs/SPRINT.md](docs/SPRINT.md) first. Before UI work read [DESIGN.md](DESIGN.md) and [docs/design/UI_WORKFLOW.md](docs/design/UI_WORKFLOW.md), which integrates the owner's Thinh Dinh field guide. Read [docs/WORKFLOW.md](docs/WORKFLOW.md) before Git operations. Current user instructions supersede historical briefs.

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
- Keep matching generic and examples data-driven. Use explicit integer resource/money units. Exercise unfamiliar niches and competing Fits.
- Derive live Fits from stored IFs. Show transfers and individual approvals. Acceptance survives retries, stale reads and competing Fits sharing IFs.
- Keep keys, cookies, RPC secrets, preimages, databases and node stores out of Git, logs and client bundles. Payments use server-side adapters.
- A receipt proves its bound leg only. Never imply atomic settlement or physical fulfillment from one payment. Label simulated previews, testnet scaling and unverified payment states.

## Design gate

The owner **approved the current cinematic Fits pad design and opening on December 8**, then requested a narrow wordmark/flare refinement from their supplied `IF_preview` reference. Preserve the approved colors, compact scale, glass, drafting canvas and curtain opening. This approval covers the app preview direction; it does not select a landing page or validate live payments. See docs/design/studies/wordmark-fit-flare.md.

The owner rejected the first three directions as oversized, then called the compact desk much better but not the final direction. Preserve its density: one 52px header, 20–22px room titles, 12–13px operational text, 32–34px desktop controls and 44px mobile targets. Important terms and the primary action must appear in the first viewport. Align paired desktop panels at their top and bottom edges across selection/review states; mobile panels keep natural height. Avoid large serif statements, multiple stacked headers and workspace marketing footers. Review the current material refinement before expanding it to other screens.

The owner explicitly requires a cinematic opening and bid-to-Fit sequence, a work-mat/architectural schematic Fits pad, intricate technical offer arrangement and visible glass. These are required preview features, superseding earlier optional-cinematics guidance. See docs/CINEMATIC_FITS_PAD.md. The full stacked I’m In / italic If wordmark replaces the cut-letter monogram. Keep Replay/Skip/Escape, reduced motion, once-session entrance and truthful proposal/payment separation. Only a verified invalid-to-valid Fit transition in the same proposal may trigger the short flare; partial connections show the remaining gap. Verify normal/reduced motion with sequential frames; never infer smoothness from one screenshot.

Use small readable modern type, intentional spacing and selective glass/specular edges. Share tokens/primitives; preserve keyboard, mobile, reduced-motion, reduced-transparency and forced-colors behavior. Inspect rendered results. Reference projects supply selected ideas, not their architecture or product rules.

For each screen, state audience, task, primary action and one memorable event; inspect the baseline before changing it. Keep the laptop/dock $50 reveal as the lead scenario. Compare the same state before/after at desktop and 390px, then get an independent visual review. Moving/comparing cards never commits offers or payments. Centralize motion, keep optional cinematic media local with static/reduced-motion fallbacks, and remove copy repeating adjacent controls. Preserve essential sample/payment disclosures. Do not copy reserved-rights app code or install a reference's dependency stack wholesale.

## Hackathon

Follow docs/HACKATHON.md. Feature freeze: **11 December 2026, 23:59 Lagos**; Dec 12–14 is protected verification/demo buffer. Preserve truthful provenance, AI attribution, research evidence and incomplete-feature disclosures. Never present previews as live payments.
