# AI design library

This is the project’s implementation reference for AI agents and human contributors. The owner approved the cinematic, compact design for the actual app on 8 December 2026. Extend it as the product grows; do not restart visual exploration by default.

The interactive catalog is `/#design`. Its specimens import the same components as the landing, room directory and room workspace. [DESIGN.md](../../DESIGN.md) owns visual decisions; [UI_WORKFLOW.md](UI_WORKFLOW.md) owns delivery; [component contracts](agent-library/components.md) identify reusable code. [The live workspace study](studies/live-workspace.md) records the first production-facing slice.

## Read before building

1. Read PRODUCT.md, STATUS.md and the current task. Identify the real actor, source of truth and state transition.
2. Read DESIGN.md and the component contracts. Inspect the existing screen at desktop and 390px.
3. Write a short screen brief: person, task, primary action, first focal point, memorable event, source state and acceptance evidence.
4. Compose existing primitives. Add a variant only if the task requires one. Put reusable material in `src/design`; keep matching/payment logic out of visual components.
5. Exercise real loading, empty, invalid, pending, success and failure states. Check keyboard, touch, reduced motion, contrast and document overflow.
6. Obtain an independent screenshot/diff review, record evidence, then use feature → dev PR → main PR. Never use a successful build as visual approval.

## Fixed design decisions

| Concern | Contract |
| --- | --- |
| Composition | One 52px header. Compact desk with aligned desktop panels. Phone puts inspected terms/action first. |
| Type | DM Sans 400/500/600. Room titles 20–22px; working text 12–13px. Spectral italic reserved for the If identity. |
| Color | Charcoal #101416, translucent slate, sand #d6c6a9, glacier #9ed8ec. I’m In letters #ffffff; apostrophe sand; If glacier. |
| Controls | 34px desktop, 44px phone targets. Fields have one inset 1px focus edge (2px in forced colors); composite search suppresses its inner outline. Full amounts stay readable. Honest disabled/pending states. |
| Glass | Inspector over patterned backing; selective cut-corner nodes. No blur on every row. Opaque/high-contrast fallback. |
| Rim | One upper-left highlight fading before midpoint, quiet lower-right return. Pointer-transparent border, never an input blocker. |
| Canvas | Work-mat grid and schematic walls/door arcs; staggered nodes, ports and stepped routes. Every edge derives from an actual transfer. |
| Scrolling | Native page/panel graphite rails; proportional etched horizontal board navigator. Never hijack vertical wheel motion. |
| Motion | Shared OpeningSequence; once per session, replayable, Skip/Escape. Short flare only on a verified invalid→valid proposal. No flash for selecting existing Fits, initial load, approval or payment. |
| Truth | Sample fixtures, proposed terms, participant approvals, payments and physical handover remain distinguishable. |

## State contracts for agents

- Server SQLite owns offers, votes and agreements. The browser’s proposal IDs are an exploration preference, not authority.
- Offer terms are immutable. Withdraw and publish a new IF to change terms. Never mutate IDs behind an existing vote.
- `give` is a cap; `need` is a minimum. Approval must display `fit.transfers`, including exact amounts and counterparts.
- A partial proposal may show aggregate resource deficits; zero deficit alone does not prove a Fit. Use the shared verifier for actors, windows, participation and connectedness.
- Changing rooms or selecting another Fit establishes a new motion baseline. Polling an unchanged valid Fit must not replay a flare.
- A completed agreement retains its members/transfer record. Do not describe committed IFs as lost on the success path.
- Room/offer choice uses server search and pagination, never a collection-sized native select. Creation routes own one form each and persist drafts; idempotency keys survive retries.
- Unknown/loading proposal state does not reset the last known motion baseline. Only verified state can trigger a Fit flare.
- Respect the 24-participant proposal limit, stale snapshots and ownership checks. Two tabs in one browser share a local identity; separate contexts/profiles represent different people.

## Applying Thinh’s guide

The owner-supplied [Thinh Dinh field guide](references/Thinh_Dinh_Design_Field_Guide.md) supplies audience/task/memory briefs, shared components, central motion, responsive evidence and independent critique. Rulebook informs reusable components and phone interaction; ClashX informs entrance choreography; Zest informs the memorable-event brief; Chessdict informs glistening geometry. This code is an original interpretation.

The guide’s companion ZIP, catalog, IF-UI-BRIEF.md and AGENTS.merge.md were not found locally. Do not claim they were installed. The active Impeccable skill is available globally; do not replace it with the guide’s older snapshot. Reference app code and dependency stacks are not imported. Consult pinned references only for a concrete question and respect their licenses.

## Agent handoff template

```text
Screen/task:
Source of truth and user-authorized action:
Existing primitives reused / new variant and why:
Desktop + 390px evidence and named file links:
Keyboard, reduced motion, failure and success checks:
Independent review / unresolved issues:
Checks actually run:
Real behavior versus sample/unavailable behavior:
Branch, commit, dev PR, main promotion:
```

For every shared image keep the original and create a separately named copy: `<description>-YYYYMMDD-HHMMSS-<random6><original-extension>`, Africa/Lagos timestamp, fresh six-character lowercase hex suffix, collision-safe. Link directly to that copy using its filename.
