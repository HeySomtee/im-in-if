# Compact exchange desk — replacement study

The owner rejected all three first-round directions on December 8: the designs felt oversized. Their visual-review result established technical usability only; it did not validate taste. This new study replaces the default preview. The original studies remain archived as rejected alternatives.

## Screen brief

- Audience: a trade-in participant or repair shop reviewing a small proposed exchange.
- Task: understand the offers, inspect one's terms, and see what the shop's bid changes.
- Primary action: connect/disconnect the illustrative dock bid; review simulated approvals separately.
- Memory: one fine interrupted connection closes when a useful independent offer arrives.
- Truth: $50 missing, $35 leaves $15, $50 closes the sample gap. No real agreement or payment occurs here.
- Mode: Operate. Compact 12–13px working text, 20–22px title, 32–34px desktop controls with 44px mobile targets. Comfortable size comes from composition and hierarchy, not globally scaling the page.

## Direction contract

THESIS: an exchange desk with a clear set of terms and one missing link. Replace the oversized marketing composition with a working surface.

OWN-WORLD: neutral graphite, warm sand ink, cool connection accent, inset data rows, smoked-glass inspector and a one-pixel directional rim. Modern sans typography; no display-serif statements.

STORY: inspect five independent offers, select a person, change the shop bid, and see the remaining amount and connection update together. Review means proposed terms and simulated approvals, never settlement.

FIRST VIEWPORT: one 52px header, a compact room heading, a short relationship view and offer ledger beside a 300px inspector. At 1366×900, the important terms and action fit in view. On 390px phones, the selected offer and bid controls precede the ledger; the relationship view is optional.

SIGNATURE: the dock bridge has an actual gap when disconnected and a single short reflected highlight when connected. Reduced motion leaves its final state immediately visible. No rotating borders or ambient animation.

CONSTRAINTS: keyboard focus stays independent of the rim, amounts use tabular numerals, no false graph edges, no workflow side effect from selection/navigation. No new dependency or copied reference code.

## Actual reference study

The pinned source and Rulebook's real canvas screenshot were inspected for this revision. These are proportional references, not imported implementation:

- [Rulebook editor layout](https://github.com/zaikaman/Rulebook/blob/b9e1ffd8ea70c92748ee607077afc338dc74bfd1/frontend/src/styles/app.css#L2825-L2873): 100dvh shell, 22px title, 12px gaps and bounded inspector.
- [Rulebook node styles](https://github.com/zaikaman/Rulebook/blob/b9e1ffd8ea70c92748ee607077afc338dc74bfd1/frontend/src/styles/workflows.css#L96-L185): compact nodes, 15px titles, 13px details, 12px categories. Selected paths are distinguished without lighting up the entire board.
- [Rulebook rendered canvas](https://github.com/zaikaman/Rulebook/blob/b9e1ffd8ea70c92748ee607077afc338dc74bfd1/docs/demo/stills/income-sweep-canvas.webp): working data and canvas dominate, rather than marketing whitespace.
- [ClashX navigation](https://github.com/zaikaman/ClashX/blob/6840f0620536fb37dc951a31477fb7055c62d833/apps/web/src/app/page.tsx#L99-L151): selective translucent chrome, narrow gradient rim and compact controls. Its 48/72px marketing hero is deliberately not adopted because the owner's scale preference takes precedence.
- [Zest's actual prompt](https://github.com/zaikaman/Zest/blob/94eda08185846e5595b9914c34a9285314bf8715/src/prompts/hackathonFrontend.ts): controlled density, precise hierarchy and one memorable behavior.

Owner response: "Much much much better but still not the killer." Density remains the foundation. The [cinematic Fits pad](../../CINEMATIC_FITS_PAD.md) adds the explicitly requested opening, connection choreography, patterned canvas, technical bid arrangement, glass and replacement mark, plus aligned panel bottoms. The earlier finish remains at `/#preview-compact`, including that alignment repair. Final aesthetic approval is pending.

## Evidence and bounded review

Compared against the rejected [first-round study](preview-studio.md). Its three stacked headers consumed roughly 224px on desktop before the workspace. The replacement has one 52px header. On phones, the selected offer precedes the optional diagram instead of making the primary action wait below it.

Representative rendered evidence: [desktop, initial offer](compact-evidence/desktop.png), [phone, initial offer](compact-evidence/mobile.png), [tablet, five simulated approvals](compact-evidence/tablet-review.png). These contain sample data only. [Recorded geometry and accessibility results](compact-evidence/checks.json) accompany the captures.

| Viewport | Header | Room title | Primary bid action bottom | Page width overflow |
| --- | --- | --- | --- | --- |
| 1366 × 900 | 52px | 22px | 501px | None |
| 1024 × 900 | 52px | 22px | 501px | None |
| 390 × 844 | 52px | 20px | 462px | None |

Validation on December 8: `npm.cmd run check` passed (typecheck, nine tests, production build). Local headless Edge/Playwright exercised the disconnected bid, $35/$50 changes, five simulated approvals, invalidation after term changes, reset, keyboard focus, archive navigation and access to the working app. Mobile participant selection scrolls and focuses the inspector; measured participant buttons are 44px high and Reset is 44×44px. All three initial viewports had zero runtime errors and zero axe WCAG A/AA violations. Six initial/review captures were inspected; the three representative images above are retained.

An independent reviewer initially requested repairs for the tablet shop label and mobile touch targets, and noted the mobile selection scroll friction. All were repaired. The bounded re-review verdict was **ship for owner review**, based on source, refreshed captures and recorded QA; the reviewer did not independently rerun the browser script. No Impeccable detector ran because its runtime was unavailable. Technical review does not constitute aesthetic approval.
