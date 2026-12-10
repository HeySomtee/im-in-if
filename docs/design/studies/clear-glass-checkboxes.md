# Clear glass checkboxes · December 10, 2026

Operate-mode refinement explicitly requested by the owner: make checkboxes across the app clear glass, with little or no frost. Preserve existing screens, layouts and native input semantics. Primary action remains the page action; the checkbox communicates a precise optional filter or explicit confirmation.

The shared rule uses an 18px transparent face, faint directional reflection, thin light edges and a crisp tick. No backdrop blur. Checked fill is 7% glacier. Focus remains distinct and forced-colors uses the native checkbox. Existing label targets remain unchanged.

Before/after rendered checks at 1366px and 390px confirm the surface changes from native opaque fill to a 7% glacier checked tint, with no blur and an 18px face. The account confirmation and Openings filter work with the Space key. Forced colors restore native appearance. After views have no axe WCAG A/AA findings, page errors or document overflow. The independent reviewer measured unchanged layouts and 44px label targets and returned **Ship for the clear-glass checkbox refinement**, no material issues.

- [Desktop confirmation](checkbox-evidence/clear-glass-checkboxes-desktop-20261210-124020-d03d02.png)
- [Phone confirmation](checkbox-evidence/clear-glass-checkboxes-phone-20261210-124020-5c73e1.png)

This was headless Edge verification, not physical-device testing. No checkbox behavior or application data contract changed.

## Zero-fill follow-up

The owner reiterated that checkboxes must not look frosted. The earlier 5.5% reflection wash and 7% checked tint are now removed entirely. Every ordinary checkbox state has a fully transparent face, with the rim and tick carrying the glass appearance. The rule is mandatory in AGENTS, DESIGN, the component contract and UI/reviewer profiles. Earlier screenshots above document the superseded tint, not this latest state. Current rendered verification is recorded with the release evidence.

Verification: all 90 tests, typecheck, build and documentation checks pass. Rendered desktop (1366px) and phone (390px) checks cover six checkbox states, keyboard Space, native forced colors and no document overflow. Independent review also exercised Account, Openings, provider creation, negotiation preview and all three archived palettes: Ship for the zero-frost scope.

- [transparent-checkboxes-desktop-20261210-190245-887948.png](checkbox-evidence/transparent-checkboxes-desktop-20261210-190245-887948.png)
- [transparent-checkboxes-phone-20261210-190247-bdcd81.png](checkbox-evidence/transparent-checkboxes-phone-20261210-190247-bdcd81.png)
