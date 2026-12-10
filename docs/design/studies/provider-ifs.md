# Provider IFs and shared capacity

Screen / route: `/#providers` is searchable discovery; an individual provider has a quote/review screen; `/#providers/mine` edits one shared inventory pool per person; `/#providers/requests` revisits reservations. This extends the approved operate-mode currency desk.

Person and task: an exchanger offers several input/output currency branches at market reference rates and a visible capped fee. A participant chooses a branch, checks the amount after fee against their minimum, and reserves declared capacity. Primary action is review then reserve; publishing provider terms has its own dedicated screen. The eye lands on currency choices and the exact net output. Memory: several possible branches draw from the same output capacity, so choosing one visibly reduces what others can reserve.

Immutable facts: this is persisted planning inventory and real market-price arithmetic, not a funded channel balance or executable token payment. A reference symbol is not an authenticated Fiber asset. A reservation never publishes a generic IF, records Fit approval or sends money. Until both assets/routes and failure recovery are verified, token settlement remains unavailable. The separate 10 CKB Fit fee must not be silently included in or charged by reference quotes.

Reuse shared header, search/pagination, glass inspector, compact typography, finite currency controls and thin focus edges. Phone primary actions precede optional ledgers; keyboard and expiry/error recovery work without motion. Use no new logo, animation or chart decoration. Acceptance: shared-inventory races, stale terms, ownership, expiry/restart/idempotency, fee/minimum arithmetic, search pagination, real UI creation/review/reservation/release and independent desktop/phone review.

## Executed verification — December 10

The isolated three-browser journey uses real market references and synthetic provider/requester terms. A provider is created through exact review with three accepted currencies and two output pools. A CKB→USDT reservation reduces the same pool needed by a competing USDC→USDT quote. The requester reloads the saved state; the provider releases it; capacity returns exactly. Pause preserves existing terms, and editing below reserved capacity is rejected. Browser-clock expiry disables actions; real server expiry/restart is covered by deterministic tests.

The browser also delays a lost reservation reply until after polling confirms success. The late network error is cleared against that specific successful action. A separately injected cancellation failure remains visible through polling, and retry succeeds. Native radio arrow keys, confirmation Space, Tab/Enter on Reserve and phone navigation Escape were exercised. Implicit output changes clear the old currency minimum; providers see requester-facing amounts without requester-only fresh-quote actions.

Twenty-two headless Edge views at 1366px desktop and 390/320px phones report no page errors, document/header overflow or axe WCAG A/AA violations. Final phone height is 844px. Primary button bottoms: creation 825/843px, branch quote 805/823px, explicit reservation 681/741px at 390/320 respectively, with 44px controls. An earlier pass found the creation/quote actions too low; scoped spacing and clearer field copy resolved it without hiding financial/planning disclosures.

Seventy repository tests, typecheck, production build and documentation checks pass. The independent reviewer reran 11 provider/market tests and docs:check, inspected final captures and returned **Ship for the reviewed provider-planning scope; no material defects remain**. This is a separate read-only review using supplied headless interaction evidence, not physical-device testing. Impeccable's detector remained unavailable. Real funds, authenticated token issuances, Fiber routes and payments were not verified by these checks.

Representative final evidence:
- [provider-branches-desktop-20261210-115148-f43172.png](provider-evidence/provider-branches-desktop-20261210-115148-f43172.png)
- [provider-creation-phone-20261210-115148-41c28a.png](provider-evidence/provider-creation-phone-20261210-115148-41c28a.png)
- [provider-quote-confirmation-phone-20261210-115148-13fcf9.png](provider-evidence/provider-quote-confirmation-phone-20261210-115148-13fcf9.png)
