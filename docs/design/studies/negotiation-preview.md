# Negotiation feature preview

Route: `/#preview-negotiation`. Operate mode. Requested interactive exploration, not production integration.
Audience: a participant closing an almost-compatible laptop exchange. Primary action: inspect a computed counteroffer and stage its exact changes. Memory: a currency mismatch can be filled by another participant's IF.

## Direction contract
THESIS: make the remaining condition and the smallest changes visible together, with a precise ledger and a shared glass inspector.
OWN-WORLD: preserve approved charcoal/slate, sand, glacier, compact DM Sans, white/sand/glacier identity, thin focus edges and schematic mat.
STORY: change sample terms, compare solver-checked alternatives, stage one, explore a provider quote and rehearse payment readiness. Examples, quotes, AI interpretation and network outcomes are explicitly simulated. No wallet or payment calls.
FIRST VIEWPORT: one 52px header; compact title and three task tabs; left condition and comparison ledger, right glass terms inspector. At 390px, controls and the first recommendation come before optional diagram/detail content. Main action remains in the initial viewport.
FORM: extension of the approved workspace; seed: none (pinned). Owner: “Do a preview of these new features in the way you has reccomended them”.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Behavior and boundaries
- Pure local preview model, isolated from stored IFs, approvals, wallets and Fiber APIs.
- CKB candidates are verified through the existing matcher, with 10 CKB fee and recipient minima applied to net.
- Quote rate and token are illustrative; DEMO USD is a fictional token, not USDT. No asserted availability or market price. Provider gets a CKB payout, so its explicit quote includes its own 10 CKB success fee.
- Payment preflight/hold/release/cancel are local state demonstrations. No atomic cross-asset settlement claim; a receipt would prove only one leg.
- Natural-language interpretation is not wired to an LLM. User-adjustable structured terms drive real local candidate calculations.

## Demo narration to retain
“One person has CKB. Another wants a different currency. A third says, ‘I’m in—if I earn the spread.’ Fiber connects the payments. We gave the currency mismatch a seat at the table.”
Use only alongside behavior actually implemented at recording time. Label illustrative tokens and simulated flows.


## Verification evidence
- Pure local arithmetic and candidate constraints: three added tests (41 repository tests total).
- Browser interaction report: `scratch/visual-check/negotiation-interaction-report.json`; counteroffer changes, explicit minimum relaxation, invalid amount drafts, insufficient inventory, expiry/refresh, route failure/retry, hold/cancel/release and search-empty recovery.
- Ten axe WCAG A/AA scans: no violations. No page errors and no `/api/` requests. Thin single-edge field focus, keyboard and forced colors checked.
- Normal motion: invalid initial proposal has no flare, staging a verified Fit produces one cue, replay opens and Escape skips. Reduced motion checked in the main interaction pass.
- Captures at 1366, 768, 390 and 320 pixels show no document overflow. Phone actions moved into the first viewport; representative captures and independent review follow below.
- Impeccable context/detector unavailable because the installed launcher had no permitted engine cache. Existing project context and permitted Playwright rendered checks were used; no detector run is claimed.
- Design system extended through existing WorkspaceShell, Action, GlassPanel, ExchangeCanvas and ScrollSurface. DESIGN.md remains unchanged; these preview components do not establish a new visual system.

## Fiber references
- [Payment dry-run and tracking](https://www.fiber.world/docs/api-reference/payments/payment)
- [Hold invoices and their trust model](https://www.fiber.world/docs/concept/payments/hold-invoice)
- [Supported assets and network overview](https://www.fiber.world/docs)
These sources inform the proposal. They do not prove this preview called a node.


## Preview component contract
`NegotiationPreview.tsx`, `negotiation-preview.css`, and `negotiation-preview-model.ts` compose existing shared primitives exclusively for `/#preview-negotiation`. Counteroffer rows show locally matcher-verified alternatives. The currency inspector itemizes fictional DEMO USD principal, spread, recipient success fee, inventory and expiry; its quote arithmetic is not a verified cross-asset Fit. Payment readiness rehearses preflight, holds, cancellations and releases with local state and timers. Staging neither publishes terms nor records approval. Preserve sample disclosures, distinct held/settled labels and first-viewport phone actions.

The independent documenter compared the source with the incumbent system and found no material visual-system drift. DESIGN.md and its sidecar are preserved. This was a source comparison, not a rendered review.


## Representative captures
These are browser-rendered screenshots of the local sample preview, not generated artwork.
- [negotiation-counteroffers-1366-20261209-062403-b9bb70.png](negotiation-evidence/negotiation-counteroffers-1366-20261209-062403-b9bb70.png)
- [negotiation-currency-1366-20261209-062403-aedda7.png](negotiation-evidence/negotiation-currency-1366-20261209-062403-aedda7.png)
- [negotiation-payment-390-20261209-062403-52762d.png](negotiation-evidence/negotiation-payment-390-20261209-062403-52762d.png)


## Independent finish review
Initial read-only review requested five corrections: quote-specific verification wording, 320px stepper collision, nearby mobile continuation after staging, non-live countdown, and preserving held commitments on quote expiry. The bounded verdict pass scored all five resolved and returned **Ship as an explicitly simulated local preview**. No live Fiber integration or screen-reader announcement behavior was independently exercised by the reviewer.

Final checks: `npm.cmd run check` passed typecheck, 41 tests and build. The known optional wallet chunk-size advisory remains. Targeted correction browser checks and one additional axe scan passed; holds survive expiration, refresh requires cancellation and the mobile next action is y625 with 44px height. The production server at port 4173 serves the preview and the Back to app link works.
