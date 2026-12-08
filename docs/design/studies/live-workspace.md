# Live exchange workspace

## Brief

Person: a participant arranging a conditional exchange with independent people. Task: publish an IF, connect compatible stored offers, review exact transfers and approve only their own terms. Primary action: publish initially; approve the verified transfer proposal during review. Memorable event: an independent contribution closes the remaining opening and the real matcher permits review.

The owner approved the current compact cinematic design for actual implementation on December 8. The preserved reference remains at `/#preview`; `/#board` and the default route now use stored data. `/#design` is the interactive component library. The old landing remains an archive at `/#landing-archive`, not a selected marketing direction.

## Implementation

Shared shell, actions, glass and quantity formatting live in `src/design/system`. The live graph consumes stored members and exact verified transfer legs. Work mat and schematic geometry remain available. Desktop ledger scrolls within the aligned panel; phone prioritizes terms and actions, with the graph optional.

Rooms, immutable offers, withdrawals, votes and agreements persist in SQLite. Room/proposal preferences survive refresh in local storage. Every participant approves using their own HttpOnly session; seeded sample participants cannot be impersonated. Explicit proposals are reverified by the server, including cross-room membership. The client’s aggregate deficits explain missing units but do not certify a Fit.

Initial data and switching Fits establish a motion baseline. Manual connections in the same draft can trigger the existing short cue only when the shared verifier returns a valid Fit. Completed agreements render saved members/transfers without a new validity flash. Payment and physical handover remain unverified.

## Review findings addressed

- Confirmed publish retry after expiry checked expiry before the idempotency key. Existing identical requests now return the original IF; new expired requests and changed payloads still fail.
- The first live render was too tall. The desktop ledger now scrolls within a bounded region while paired panels stay aligned.
- Preserve selected room and proposal on refresh; a different matching alternative must not silently replace reviewed terms.
- Final approval shows Agreement recorded rather than treating committed members as missing.
- Bound automatic publish-to-proposal inclusion at 24 members. Disable proposal selection while a mutation is pending.
- Restore quiet architectural walls and door arcs in Schematic mode.

## Evidence

Verification results and representative named captures are recorded here before integration. Bulk browser runs and temporary independent-session databases remain ignored under scratch. The test users are synthetic scenarios, not customer research. No live Fiber transfer or payment receipt is claimed.


Final checks: `npm.cmd run check` passed typecheck, 13 domain/policy tests and production build. The three-session browser run passed create/publish/connect, exact transfer allocation, real Fit flare, independent approvals, refresh persistence, unanimous agreement, competing-Fit invalidation and withdrawal. Desktop/phone/composer axe checks reported zero A/AA violations; no page errors. Keyboard horizontal scrolling, reduced motion, focus restoration and network failure/recovery passed. Desktop paired panels measured identical top/bottom edges; 390px had no document overflow. Independent reviewer: Ship.

- [live-workspace-desktop-20261208-113008-0d2778.png](live-evidence/live-workspace-desktop-20261208-113008-0d2778.png)
- [live-workspace-phone-20261208-113008-dcbb21.png](live-evidence/live-workspace-phone-20261208-113008-dcbb21.png)
- [live-agreement-complete-20261208-113008-fabdde.png](live-evidence/live-agreement-complete-20261208-113008-fabdde.png)
