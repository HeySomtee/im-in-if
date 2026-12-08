# Searchable rooms, creation flows and landing

## Direction contract

THESIS: Let people find or create their own exchange without predefined scenarios or stacked forms. Operate mode for room discovery and creation; Persuade for the public landing.

OWN-WORLD: Preserve approved charcoal, sand, glacier, compact DM Sans, white/sand/italic wordmark, selective glass and etched board. Keep the cinematic opening replayable and avoid additional decorative motion.

STORY: Landing explains conditional exchange and leads to searchable rooms or a new room. A room owns its searchable offers. Creating a room or an IF gets a dedicated route with its own primary action, cancellation and draft recovery. A Fit has a direct review/settlement route.

FIRST VIEWPORT: Landing uses a restrained 36px statement and an original condition-writing specimen; room directory uses a 22px title, prominent search, a dense list and pagination. Creation uses one bounded form with contextual summary. Phone keeps one task visible and 44px controls.

FORM: seed: none (pinned). The owner asks for "a search" instead of a long dropdown, creation flows instead of stacking forms, and "also the landing page". Implement within the already approved visual direction and code-first preference. No new visual-world exploration.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Baseline and acceptance

The live page has seeded laptop/concert rooms, a native room select and inline creation forms. Opening New room after Write an IF shows both forms over the board. Hundreds of entries would make the select and unbounded payload unwieldy.

User clarified that 500 means hundreds of rooms/offers to browse, not 500 participants in one reservation. Verify server-side search/pagination with at least 500 rooms and 500 offers, bounded rendered rows and payload, deep links/back navigation, draft restoration, retry-safe creation, true empty/error states and preservation of existing user data. Samples belong in the explicit preview only. Preserve generic cross-room matching, exact proposal review and the existing 24-party/search limits without claiming infinite match capacity.

## Implementation and evidence

The root route now explains conditional exchange and Fiber, and leads to `/#rooms` or `/#rooms/new`. Room and IF creation each own a page and recover local drafts. `/#rooms/:id` separates Offers, Suggested Fits and Agreements; `/#rooms/:id/fit/:id` retains the exact proposal/agreement and its payment controls. The room dropdown and inline creation forms were removed.

SQLite queries page rooms (20) and offers (24), search stored text and count results. Resource indexing expands a bounded candidate pool (200) for cross-room discovery (3,000 states, at most 12 suggestions, 24 participants); exact proposals and approvals are verified independently. This is not an exhaustive market search or a claim of production capacity. Legacy sample records are hidden, never deleted; new databases are empty.

`npm.cmd run check`: 34 tests, type checking and production build. New tests cover 500 rooms/500 offers, page uniqueness, literal search, cross-room exact proposals, agreement history, idempotent creation and sample migration without deleting user data. Headless Edge exercised complete creation/approval, search/back/deep links, draft reloads, network retry recovery and two distinct browser identities. Eight desktop/390px axe WCAG A/AA runs had zero violations and no page errors. Opening Replay/Skip/Escape and reduced motion pass; only actual partial-to-valid connection flares, while search/reload/existing Fit navigation do not. No payment was authorized or sent in this slice.

Representative captures: [landing desktop](../evidence/searchable-exchanges/landing-desktop.png), [landing phone](../evidence/searchable-exchanges/landing-phone.png), [created room](../evidence/searchable-exchanges/created-room-desktop.png), [phone Fit review](../evidence/searchable-exchanges/fit-review-phone.png). Browser content is isolated verification data created by the test flow, not activity in the user database. Images are screenshots of original application code, not generated artwork. Bulk captures and tooling stay ignored.

The existing token/material system was preserved; this is an ordinary extension rather than a replacement world. The Impeccable launcher was unavailable (previously disclosed); no detector run is claimed. Independent review returned **fix** for four factual issues: phone submit visibility, retry recovery wording, JSON-key search matches and empty-page counts. One correction batch resolved all four; the reviewer returned **ship** for the scored findings. Production identity/wallet/payment limits remain unchanged.

The corrected [phone IF composer](../evidence/searchable-exchanges/write-if-phone.png) keeps the base Publish IF control fully inside 390×844 (bottom826.7px, height44px). Targeted retry/search/empty-page recovery checks and a ninth axe audit passed after the review fixes.
