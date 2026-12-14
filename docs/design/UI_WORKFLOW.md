# UI delivery workflow

Adopted December 8, 2026 from the owner-supplied [Thinh Dinh design field guide](references/Thinh_Dinh_Design_Field_Guide.md). This is the project's operating procedure for UI work. PRODUCT.md owns product truth; DESIGN.md owns direction and materials; this file owns how a screen is briefed, implemented, reviewed and handed off. Latest user instructions take precedence. The app direction is approved for live implementation; use [AI_DESIGN_LIBRARY.md](AI_DESIGN_LIBRARY.md) and [the shared component contracts](agent-library/components.md).

The source guide is preserved as supplied, including its exact-commit research links. Its companion ZIP, IF-UI-BRIEF.md, AGENTS.merge.md and catalog were not present in this workspace. This procedure is an adaptation, not a claim that those assets were imported or every source was independently re-audited.

## 1. Brief one screen

Before a UI slice, put a compact brief in its design study or task handoff:

```text
Screen / route and mode: landing persuades; app helps someone act
Person and situation:
Task and primary action:
What the eye should land on first:
One thing to remember after leaving:
Real state/scenario and immutable product facts:
Material/type/motion primitives to reuse:
Phone, keyboard and reduced-motion alternatives:
Acceptance evidence and owned paths:
```

For the current laptop story, the memorable event is a repair shop independently buying Maya's spare dock and closing the $50 opening. Show $50 missing → $35 bid leaves $15 → $50 bid makes a proposal reviewable. Approval and payment remain separate. The guide's five-of-eight-seats example is a secondary generic-matcher exercise, not a replacement product or an authorization to expand scope.

For a refinement, inspect the current rendered screen first and name the biggest hierarchy or task-clarity problem. For a new screen, use the selected visual direction and an explicit composition brief. Build coded alternatives when the user asks for exploration; do not silently promote one into the live product.

## 2. Compose one memorable event

Use ClashX as a reference for an opening, Rulebook for board interaction and shared components, and Zest for audience/direction/memory questions. Study the source links in the guide only when they answer the current design question. They are references, not dependencies or permission to copy app-specific code.

The board must communicate actual relationships: Sam↔Maya, Maya↔Ari, Ari↔Jules, Maya↔shop in this story. Responsive layout must preserve counterpart identity and the connected/disconnected state. Decorative connectors cannot invent transfers.

If cards become draggable, keep wires attached; supply tap-to-place/selection and keyboard alternatives. Moving, focusing or comparing a card must never submit an offer, approve terms or authorize payment. Comparing Fits should make the change in each person's terms explicit.

## 3. Build from shared material

Use src/design for shared type, control, glass and specular-edge primitives. Follow DESIGN.md's rim placement/intensity rules. Keep the board and dense amounts quiet. If the dock collapses to Home-only, expanded and compact states must share material, type, focus and touch behavior.

The owner now explicitly requires cinematic opening and bid connection; earlier optional wording is superseded. The opening assembles the replacement IF mark, catches one blue-white glint and settles into the actual header. Run once per session with Replay, keyboard Escape and reduced motion. Keep opening timing in OpeningSequence.tsx and connection timing in fits-pad.css; do not scatter extra motion across controls. Capture sequential normal/reduced frames and review interruption and replay. The completed proposal boundary appears only when the shared verifier confirms a valid Fit; zero aggregate gap alone is insufficient. It never signifies approval or payment.

If a cinematic background is justified, use a licensed local WebM/MP4 with a still poster and pause it out of view. Provide a reduced-motion/static path. Keep interactive logo replay independent. Core tasks must work when media cannot play. Do not add React Flow, Framer Motion, Unicorn Studio or Remotion merely because a reference used them; add a dependency only for an identified behavior that needs it.

Write for the person using the screen. Remove captions that explain an obvious control or repeat an adjacent label. Keep copy that discloses sample data, unavailable functionality, payment consequences or an actual unmet condition. Preview-only explanation belongs in the studio/material notes, not the eventual customer flow.

## 4. Verify the same screen before and after

Capture the same scenario at laptop/desktop and 390px phone widths. Exercise the changed state, not only a resting screenshot. Check the deployed control labels, meaningful text size, contrast, focus, touch targets, overflow and connector endpoints. For this studio, include disconnected, $35 connected, $50 connected and simulated approval states.

The owner rejected the first round's scale. App reviews must now measure cumulative chrome height and the primary action's position, not merely check that no content overflows. Start with one 52px header and a 20–22px title. Keep 12–13px working text distinct from 14px prose and 44px mobile touch targets. At 1366×900 the compact desk should fit; at 390px the selected offer and bid controls must be in the first screen. A technically accessible page can still fail the owner's taste and density brief.

Retain the compact scale while meeting the owner's added work-mat/schematic and complex technical arrangement request. The cinematic pad makes the full desktop page 947px tall; primary actions still fit the first 900px. Measure paired panel tops/bottoms in exchange/review/offers-only at desktop and narrow tablet widths. Mobile panels keep natural height. Read docs/CINEMATIC_FITS_PAD.md for the current contract, original asset provenance and reviewed motion.

Use Impeccable for every product UI correction, including wallet and checkout forms. If it is unavailable, use Thinh’s field guide and an independent rendered design review as the equivalent. Compare the same task at desktop and phone widths, follow the keyboard path, and verify the hierarchy, spacing, focus treatment, and next action. This session has version 4.13.0 and a user-selected code-first workflow; do not overwrite it with the guide's older 4.1.1 snapshot. If a runtime/browser helper is unavailable, disclose that and use permitted rendered evidence; never claim a detector ran when it did not.

Fix the largest demonstrated issue in a bounded pass; compare again. A different agent reviews the screenshots and diff. Separate factual/accessibility defects from taste. Do not turn every review into a redesign or accept a working build as visual approval.

## 5. Handoff and merge

The UI PR links its brief, baseline/after evidence, changes to shared primitives, interaction checks, source/asset attribution, and known limits. Include readable evidence for meaningful states. Commit a small representative set of screenshots and a study note; keep bulk captures, tools and recordings ignored. Follow docs/WORKFLOW.md for work branch → dev PR → main promotion and checked-head merge commits.

Reviewer questions:

- Does the first view explain the task and put attention on the intended event?
- Can a person tell what changes between Fits, what is merely proposed, and what they are authorizing?
- Do desktop and phone preserve the same relationships and usable actions?
- Are type, glass, rims and motion shared and restrained?
- Is every retained caption useful; are sample/testnet/incomplete disclosures still explicit?
- Are reference ideas attributed, assets licensed, and actual behavior supported by evidence?

## 6. Direct the demo from real behavior

Storyboard short shots with action, narration, start state, end state and the evidence each proves. A possible opening puts IF on the spoken word "if", then cuts to an actual offer. Let the last independent IF complete a Fit before introducing the next concept. Show proposal → participant approval → individually authorized Fiber leg → verified receipt separately. The actual transaction and its limitations take priority over cinematic polish. A local loop, render or simulated approval cannot stand in for live Fiber evidence.


### Fiber callouts in the demo video
Owner instruction, December 9: whenever a demonstrated feature integrates Fiber, explicitly name that integration in the narration or a concise on-screen callout. Tie the primitive to the visible benefit: invoice/payment tracking for a bound payout, multi-hop routing for reaching a recipient, dry-run for route/fee preflight, hold invoices for conditional payment release, supported UDT channels for token legs. Mention only primitives actually exercised by that feature. Identify preview simulations and proposed integrations clearly; never narrate a local animation as a network result. A token provider's exchange quote is application logic, while each supported-asset payment leg uses Fiber. Keep the cheeky liquidity-provider line in the negotiation study for the later storyboard.
