# Interactive direction studio

Status: **rejected by the owner for design and oversized scale** on December 8, 2026. Retained as historical evidence only. The active replacement is documented in compact-desk.md. The original technical review below did not establish visual approval.

Open `/#preview-archive/obsidian/landing` after `npm run demo` (PowerShell: `npm.cmd run demo`) to inspect the rejected alternatives. The historical studio compares three directions on landing, exchange and Fit review. Changing direction retains sample state; Reset demo returns to the $50 opening.

| Direction | Composition and materials | Tradeoff to evaluate |
| --- | --- | --- |
| Obsidian Exchange | Charcoal `#1e1e1c`, sand, blue action `#285ee6` with darker hover `#2456d4` for readable white labels. The reference electric blue `#2f6bff` stays in the studio swatch. A broad exchange map; compact workspace rail; translucent selected terms. | Closest to the requested luxury/terminal blend. Does the restrained schematic feel sufficiently distinctive? |
| Petrol Observatory | Petrol `#0c2529`, mineral `#dbefe9`, mint `#a0e6d7`. Landing mechanism beside the proposition; participant rail around a dotted diagram. | Strongest technical direction. Does its denser diagram still explain the trade quickly? |
| Ivory Instrument | Warm paper `#ece6d9`, ink `#292820`, bronze. Editorial Spectral headline; paper terms; dark review surface. | Most pronounced luxury/editorial alternative. Does it retain enough technical character? |

## Product truth and boundaries

This is **Sam’s sample proposal**, separate from the working application at `/#board`. The studio makes no API calls, stores no approvals, initiates no payments, and does not run the matcher. The $50 opening and $35/$50 controls illustrate the supplied laptop story. Live seeds include other possible buyers; a missing shop bid invalidates this sample proposal, not every Fit in the room.

Sam contributes $450, Maya $300, Ari $400, and the shop $50: $1,200 in net contributions toward Jules’s asking price. The cash transfer ledger is $450 Sam→Maya, $50 shop→Maya, $800 Maya→Ari, $1,200 Ari→Jules. Summing those transfers would double-count reused proceeds.

With the shop disconnected the opening is $50. A connected $35 bid leaves $15. A connected $50 bid makes the illustrative terms ready for review. Any term change clears all preview approvals. Approval is disabled while a shortfall remains. Five preview approvals explicitly say no agreement is recorded; Fiber remains unverified with no transaction sent.

## Specular material

The shared `src/design/specular.css` primitive adapts the user's Chessdict border-only masked reflection. The primary action and review panel use a 1px rim with a left-to-right upper reflection and right-to-left lower reflection. Fixed 18px fades terminate before the opposing rounded cap. Secondary inspection uses a 28px fade and lower intensity. The interior stays clear of the highlight. No rotating gradient, continuous shimmer, pointer tracking, or animated blur.

Glass is progressive enhancement with solid fallbacks. Reduced motion, reduced transparency, stronger contrast, forced colours, and independent keyboard focus are supported. The compact 390px composition uses the same Sam–Maya–Ari–Jules chain vertically, with the shop branching only from Maya. Meaningful labels are at least 12px; mobile review terms become 14px participant blocks.

## Review scenarios

1. Compare all three directions on Landing, Exchange, and Fit review at desktop and 390px.
2. Connect $50: opening closes. Select $35: $15 opening returns. Disconnect: $50 opening returns.
3. Select every participant and inspect their give/get terms.
4. In Fit review, connect $50, toggle every preview approval, and check the explicit unverified payment state.
5. Change a bid: approvals clear. Reset restores the disconnected $50 proposal.
6. Navigate all controls by keyboard, open material notes, and follow Working app to verify the original exchange remains available.

## Verified evidence — December 8

UI revision ad0a0c7 passed independent visual review: **ship for comparison**. All six listed repairs were resolved: real diagram relationships at both breakpoints, responsive heading whitespace, inspector status/action spacing, readable operational type, inactive bid/dock disclosure, and blue action contrast. This does not select or approve a production direction.

The original electric blue is an inspiration swatch; action blue is #285ee6 (hover #2456d4) for white-text contrast. Labels are at least 12px; mobile terms use 14px participant blocks. The phone graph keeps the Sam–Maya–Ari–Jules chain and a separate Maya–shop connection.

- Typecheck, nine domain/policy tests and production build passed.
- All nine direction/screen combinations captured at 1440×1000 and 390×844: no page-width overflow or browser runtime errors. [Capture results](preview-evidence/capture-results.json).
- Six further captures covered connected $35, connected $50 and five simulated approvals at both sizes; the independent reviewer inspected all 24 images.
- Interaction checks passed: bid gaps, participant inspection, disabled/complete approvals, theme state retention, invalidation after term changes, reset, material notes, keyboard focus ring and navigation to the original working board.
- Axe WCAG 2 A/AA and 2.1 AA checks reported zero violations on all nine mobile routes. [Report](preview-evidence/accessibility.json). This is automated evidence, not comprehensive accessibility certification.
- Connected browser and Impeccable runtime were unavailable. Local headless Edge/Playwright supplied captures and interaction checks; no Impeccable detector ran. Bulk captures/testing packages remain in ignored local scratch space.

Representative captures: [Obsidian landing](preview-evidence/obsidian-landing-desktop.png), [Petrol landing](preview-evidence/petrol-landing-desktop.png), [Ivory landing](preview-evidence/ivory-landing-desktop.png), [Obsidian board](preview-evidence/obsidian-board-desktop.png), [Petrol phone board](preview-evidence/petrol-board-mobile.png), [simulated approval review on phone](preview-evidence/state-approved-review-mobile.png).

Next decision: choose, combine or reject the directions, then port the selected system into the real app using the field-guide UI workflow. The current sample state remains isolated from persistence and Fiber.
