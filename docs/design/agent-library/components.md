# Component contracts

Import the working system from `src/design/system.tsx`. Material values are shared with the approved reference through `src/design/system.css`; do not fork a second near-identical theme.

Keep exchange amounts, fees and review together. Use inline units for fixed currencies and selectors for genuine choices. On phones stack entry above payout, with a single focus edge per amount. Check the filled form at 390 × 844 and 1280 × 665. Include a 320px check for long decimal amounts and a listing with more than one currency.

| Component / source | Use | State and accessibility contract |
| --- | --- | --- |
| WorkspaceShell / design/system.tsx | Real app and library shell | Header, navigation, replayable identity; `product` keeps network status in the customer header and reference controls in the library. `ready` delays initial motion baseline until data arrives. `fitValid` must come from matching; `proposalKey` changes when switching proposals. |
| Action / design/system.tsx | Explicit commands | Native button with disabled and ref forwarding. Use sand `primary` to proceed and red `danger` to interrupt a trade, pause requests, revoke access or close a channel. Pair the color with a precise verb. Keep reopen, back, dismiss and ordinary transfers neutral. Allow 44 px for touch and wrap long labels inside the panel. |
| Exchange controls / app/market.css and app/providers.css | Choose a purpose, currency or price | Put sentence-length options in full-width radio rows with a visible selection mark. Size short options to the available panel width. Verify the longest token label, keyboard navigation and narrowest phone with real wording. |
| GlassPanel / design/system.tsx | Selected terms and review | Named aside, shared specular material and aligned frame. One dominant glass surface per workspace. |
| Lots + amount / design/system.tsx | Quantities | Integer quantities preserved. `usd cent` formats as dollars; canonical `ckb shannon` formats as CKB up to eight decimals. All other named units remain explicit. Never silently reinterpret other currencies. |
| ExchangeIdentity / app/ExchangeIdentity.tsx | Header and cinematic wordmark | Accessible full product name; white stack, beige apostrophe, glacier italic. Forced colors preserve visibility. |
| OpeningSequence / app/OpeningSequence.tsx | Opening and valid-Fit cue | Measured anchor, replay/skip/Escape, cancellation and reduced motion. Do not add a second timer/flash system. |
| ScrollSurface / design/ScrollSurface.tsx | Wide board or diagram | Native touch/wheel, keyboard range, proportional handle, actual visible-window readout, forced-colors fallback. Supply a unique descriptive label. |
| ExchangeCanvas / app/ExchangeCanvas.tsx | Live proposal graph | Arbitrary stored members and verified transfers. Coordinates affect presentation only. Full terms available in inspector/ledger when node labels truncate. |
| Composer / app/Composer.tsx | Publish an immutable IF | Resource/unit labels, draft quantities remain text while editing; convert and validate exact domain units at submission. Full CKB precision remains readable, including removable phone rows. Availability window, stable retry key, disabled fields while saving. `save` reports persistence success; no actor override. |
| Workspace / app/Workspace.tsx | Stored exchange flow | Room and proposal preference persist locally. API sequence guard, four-second refresh, stale/error handling, exact transfers and per-actor approval. |

The older `components.tsx` and `tokens.css` support the retained landing/archive. New product screens use the approved system above. The shared CSS imports the original approved preview styles deliberately; migrate selectors only with same-state evidence, not as incidental cleanup.

## Example

```tsx
<GlassPanel label="Review proposal">
  <Lots items={exactOutgoingLots} />
  <Action primary disabled={saving || !canApprove} onClick={approve}>
    {saving ? 'Saving approval…' : 'Approve these exact transfers'}
  </Action>
</GlassPanel>
```

The caller, not the visual component, determines ownership, validity and actual transfer quantities. Add domain verification when behavior changes; use rendered checks for low-impact visual refinements.

## Wallet and payment components

FiberWallet owns the compact Wallets popover; CkbWallet is loaded on demand and uses CCC adapters with native shared controls. FiberPayments presents persisted per-leg state, destination-aware authorization and individual receipts. Keep native CKB wallet identity separate from the server-operated local Fiber node. Show 1,210 gross / 10 fee / 1,200 net before approval, and never derive a paid badge from an approval or client timer.

## Discovery and navigation

`src/app/navigation.tsx` shares AppShell, SearchBox, Pagination, ErrorNotice and draft/API helpers. Application.tsx owns dedicated room/new IF/review routes; URL query parameters preserve search and pagination. Landing uses the same identity, control, typography and cinematic components. Never reintroduce room selection as an unbounded select or overlay creation forms on the board.

SearchBox keeps local typing separate from its last submitted URL value, debounces discovery, restores focus after Clear and follows browser back. Its wrapper owns one inset focus boundary; never restore a separate input outline. Search submit/Clear are visible 44px phone targets. Ordinary fields share the same 1px boundary, with 2px forced-colors fallback.

Selecting a room item fills the visible combobox with its full name. Preserve the person’s typed text for **Undo**, including an empty field after a quick pick. Room spelling suggestions in the AI preview identify the proposed term and offer the original wording as a one-tap alternative. Translation belongs beside the offer a viewer is reading. Show **Read in**, the source quantities and **Show original offer** in that context.

The public landing uses real room search/results and honest empty/error states. Its etched-glass identity is conceptual geometry, not a matcher result. Library and sample routes remain directly available, outside product navigation.


## Personal journey additions

- `MyExchange` / `#me`: cookie-owned IFs, bounded relevant Fits, approvals and agreements. Fit-list pagination explicitly counts searched IF anchors. Next action considers pending approvals and agreements; do not invent settlement status from either.
- `Composer`: conditions → exact review → publish, preserving draft/retry identity. No POST on the review step. Phone resource/quantity fields stack, with 44px form actions.
- `Journey`: first-IF guidance, room-link copy/fallback, owned publication notice and truthful approval/payment progress. Prefer one useful next action over repeating the same instruction across two panels.
- `Workspace`: server-verified proposal drives valid state and cinematic cue. Prepared default examples initialize once, without replacing nonempty user drafts; explicit Clear persists. Sample and real offers cannot form one Fit.

## Checkboxes

Use native `input[type="checkbox"]` and the shared `system.css` rule. The face is fully transparent in unchecked, checked, indeterminate, hover, focus and disabled states. No fill, gradient, backdrop/filter blur, shadow or frosted panel material. A thin directional rim and crisp tick provide the glass effect. Keep the label at least 44px on phones, Space-key activation and a separate focus cue. Forced-colors native rendering is the accessibility exception. Review computed background/filter values and rendered results across states; never add a local override. This owner constraint takes precedence over general glass-panel recipes.


## Text and action spacing

Shared heading/margin resets are baselines. Keep their element selectors in `:where()` so a component role can override them regardless of import order; class-only role rules must also have sufficient specificity. Do not fix a collapse by adding repeated `!important` declarations.

`app-empty` uses an 8px heading/copy gap and 16px copy/action clearance through `--ui-copy-gap` and `--ui-action-gap`. Keep actions at their natural width, copy within 65ch and long content wrappable. Exterior section padding is separate from these internal gaps. Room descriptions and inspector metadata keep their denser 5px/10px roles. Wallet actions form a spaced stack; node configuration is a separate section. Narrow provider choices reflow to two columns rather than compressing touch targets.

Before shipping changes to shared typography, inspect empty states, long provider review names, definition lists, wallet popovers and desktop/390/320 layouts. Inspect actual computed margins and rendered copies, not only CSS declarations. See [the spacing study](../studies/app-spacing.md).
