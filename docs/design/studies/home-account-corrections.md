# Home and account corrections — December 14

Scope: owner corrections 5, home redesign in 8, and account settings in 13. These are Operate surfaces for a first-time trader and a returning participant. The approved charcoal, sand, glacier, compact type and glass remain the shared material.

## Direction contract

THESIS: Make the exchange understandable by changing a visible connection; make account access manageable one task at a time.

OWN-WORLD: The existing 52px shell surrounds a precise three-person trade diagram on a glass work mat. Account settings use a quiet section rail and a focused working panel. Controls remain native and explicit.

STORY: Say what you offer, see why an independent third person can help, then start your own offer or open a real room. In Account, protect access before signing out or switching identities.

FIRST VIEWPORT: Home pairs a short explanation and Make an offer with an interactive, clearly labeled example. The missing participant is an explicit button. Account shows access status, Recovery, Wallet sign-in and Browsers navigation, with one relevant action panel. Phone content keeps its natural height and 44px controls.

FORM: seed: none (pinned), “interactive refined compact home for real first-time trader (visual connection), grouped working account settings with safe recovery.” The requested composition is code-led.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.

## Truth and safety

The Home illustration uses synthetic goods/service offers and the shared verifier. Its button changes local illustration state only, never a stored offer, approval or payment. Room discovery reads the real API. Account actions use existing ownership, revision, key and session APIs. Recovery material is transient and must not appear in screenshots, logs, URLs or local draft storage. A recovery key restores the account, not a browser-local payment wallet; that wallet requires its own backup.

The Indonesian AI demonstration has its own [recording protocol](../../../recordings/README.md#show-an-indonesian-offer-draft). It demonstrates language understanding through editable structured terms, not translated app navigation. Paid model verification and recording remain explicit evidence gates.

## Verification

Baseline inspected in an isolated local build: Home's decorative stacked logo did not show an exchange changing, and Account's nested disclosures gave current-account recovery and account switching equal emphasis. The replacement Home shows a two-person gap and the third offer completing the shared verifier's Fit. Account separates Recovery, Wallet sign-in, Browsers and Switch account; secret handling and destructive session changes receive protected focus.

December 14 local verification used the production build, an isolated database and Edge through the disclosed headless Playwright fallback. Provider API keys were empty. No production service, funded wallet or paid model was used.

- Eighteen rendered views cover Home disconnected/connected and all four Account sections at 1366×900, 390×844 and 320×844. All had zero axe WCAG A/AA violations, horizontal document overflow and page errors. Three additional recovery-dialog views had zero axe violations and overflow. Recovery material was masked before those captures.
- Home's Make an offer begins at y381 desktop, y265 at 390px and y307 at 320px; mobile actions are 44px high. The illustrative Fit is verified locally and its arrows follow the three explicit resource transfers. A demonstrated narrow wire gap and shared button cascade conflict were corrected and recaptured.
- Actual local UI/API flow passes generation/cancellation without saving, explicit activation, removal of the key from the DOM and absence from local storage, invalid-key feedback, restoration into a second browser, other-browser revocation, and confirmed sign-out. Escape returns focus to the initiating control. Tab does not reach background controls while the native dialog is open.
- Checkboxes retain transparent backgrounds with no filter or shadow and a 44px label target. Account recovery text explicitly excludes browser-local payment-wallet recovery. No wallet signature was requested in this pass; deterministic account tests cover proof modes, ownership and replay rejection.
- `npm run typecheck`, `npm run build`, `npm run docs:check`, and the 13 account/assistance tests pass. The existing large-wallet-bundle build advisory remains.

Bulk evidence and repeatable local scripts remain under ignored `scratch/surface-evidence` and `scratch/check-*.mjs`. `visual-results.json`, `dialog-results.json` and `account-behavior.json` contain the measured results without recovery values. The lead owns integrated E2E, representative evidence selection and the independent finish verdict. The independent surface pass used no provider calls. The separate integrated run exercised a live Indonesian draft; see the [handoff evidence](../../STATUS.md).
