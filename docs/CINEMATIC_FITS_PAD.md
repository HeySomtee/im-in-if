# Cinematic Fits pad

**Current decision (December 8):** the owner approved this layout, glass, drafting surface and opening. The cut-letter logo and light treatment described below are the historical baseline; the full wordmark and verified Fit flare supersede them. See [the current refinement contract](design/studies/wordmark-fit-flare.md) and STATUS.md for verification. Retain the approved scale and materials.

The owner retained the compact scale, requested aligned panel bottoms, and explicitly asked for a cinematic opening and bid connection, engineering work-mat/architectural schematic backgrounds, a more intricate bid arrangement, stronger glass and a replacement logo. These requirements supersede the earlier optional-cinematics guidance.

## Direction contract

THESIS: a small exchange assembled on a drafting surface. Keep working density while making the independent dock bid visibly complete the proposal.

OWN-WORLD: charcoal shell, sand text/action, slate-blue glass, drafting guides, cut-corner offer slips, stepped routes, finite upper-left/lower-right reflections. An original cut-letter IF monogram replaces the two-rectangle mark.

STORY: a 2.58-second opening assembles the identity, catches light and settles into the actual header. Connecting the shop seats its offer and traces only its real connection to Maya. At zero gap, a brief camera emphasis and proposal boundary reveal a Fit ready for review. Approval and payment remain distinct.

FIRST VIEWPORT: one 52px header, 22px desktop/20px phone title, 12–13px working text. The canvas is 260px plus its 32px background-selector rail; a 300px inspector aligns with the offers panel. Phone selected terms and bid action precede the optional internally scrolling pad. The desktop page is now 947px tall; core actions, rather than the entire page, fit a 900px viewport.

FORM: seed: none (pinned). Owner: "backgrounds ... work mats and building schematic background patters"; "shape and arrangement ... complex and techy"; "cinamatic opening ... when a bid connects". This is a coded expansion of the positively received compact screen, not an approved production identity.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Motion and controls

- Opening: 1.84s, once per browser session. Opposed IF fragments meet, one seam catches light, two drafting shutters part, the full identity lands at the measured header target. The header replays the entrance and Escape dismisses it. Reduced motion presents the docked identity immediately. Resize, hidden-tab and preference changes finish cleanly. No sound, network asset or route/payment side effect.
- Bid: 700ms offer seating and 800ms dock-route trace. A completed $50 opening adds a 1200ms bounded camera emphasis, proposal outline and inspector reflection. A $35 bid connects but leaves $15; it does not show a completed boundary. Controls remain usable during motion; reduced motion shows the final state directly.
- Work mat and Schematic buttons change only the drawing surface. The four real relationships and every offer remain unchanged. Drafting guides are decorative, with no invented network data or measurements.
- Paired desktop panel tops/bottoms align in exchange, review and offers-only states. Mobile panels retain natural height; primary action ends at y=461.75px.

## Evidence and limits

Representative captures: [desktop](cinematic-evidence/desktop.png), [phone](cinematic-evidence/mobile.png), [schematic Fit](cinematic-evidence/schematic.png), [opening](cinematic-evidence/opening.png). These are original implementation screenshots containing sample data, not external artwork. The mark, patterns and motion are original vector/code work; no dependency was added. Reference ideas remain attributed in the [compact study](design/studies/compact-desk.md) and [supplied Thinh Dinh guide](design/references/Thinh_Dinh_Design_Field_Guide.md).

`npm.cmd run check` passed: typecheck, nine tests and production build. Headless Edge/Playwright exercised bids, approval invalidation/reset, keyboard focus, once-session behavior, replay, skip, Escape, focus restoration and preserved bid state. Desktop/tablet/phone initial audits had zero runtime errors and zero axe A/AA violations. Bottom-edge delta is exactly zero at 1366/1024/800px in exchange/review/offers-only; no document overflow at those widths or 390/320px. See [checks](cinematic-evidence/checks.json) and [motion/alignment record](cinematic-evidence/motion-checks.json). Phone opening/replay/skip and the narrow background selector also passed after the final rail spacing repair.

Independent static and motion reviewers returned **ship for owner review**. Static review verified true connections, panel alignment, readable glass, the replacement mark and sample-state truth. Motion review inspected normal/reduced opening and connection frames, source and recorded checks; no material motion fix remained. The recorded stills include capture overhead and do not prove target-device frame rate. No Impeccable detector ran because its runtime was unavailable. Final aesthetic approval remains with the owner.
