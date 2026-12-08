# I’m In If
Use this file when opening a fresh Codex chat. The lead owns product scope, contracts and merges. Read README.md and docs/SPRINT.md first. Historical product and film briefs live in docs/briefs. Use them for design intent. Current behavior and milestones are described in the README.

## Who owns what
| Owner | Writes | Expected handoff |
| --- | --- | --- |
| Lead, in the original VS Code chat | src/app, src/design, src/server/start.ts, documentation, scripts, CI, integration | A runnable user flow at each merge |
| Matcher worker | src/matching, src/server/store.ts, focused matcher and persistence tests | A new combination surfaced through the existing public interface |
| Fiber worker | src/payments and its tests | Pinned node version, exact RPC calls used, observed states and testnet evidence |

A worker may read any file. Propose a change to shared fields before editing another owner’s files. Use one worktree per simultaneous writer. The lead reviews and integrates each small branch. Merge an interface change before workers consume it.

## Rules for every change
- Treat an IF as a conditional offer. A Fit is a proposed combination of compatible IFs. An Opening is a remaining requirement. Publishing, approving and verifying payment are distinct events.
- Add vertical examples as data. Keep venue names, resource names and presentation text outside the matcher. Exercise changes with at least one unfamiliar niche.
- Derive every displayed Fit from stored IFs. Show its transfers and every participant’s approval. Final acceptance must survive retry, stale reads and competing Fits that share an IF.
- Change the smallest module that owns the behavior. Keep money and resource quantities in explicit whole units. Keep RPC credentials and identity tokens out of logs, Git and client bundles.
- Run the narrowest relevant test while editing. Add a test for an invariant, a new failure mode or a bug that could recur. Run npm run check before integration. Describe any manual verification, remaining limitation and command that reproduces the result.
- Share visible controls and tokens through src/design. Keep keyboard and mobile paths available. Avoid sleeps as a substitute for UI state. Document real and simulated elements before recording.
- End each handoff with changed paths, observable outcome, checks run and one remaining decision, if any. The lead keeps the next task in docs/SPRINT.md so another session can pick it up.


## Commit decisions
Read docs/COMMITTING.md before staging. Commit one actual decision or behavior at a time, with selected paths and an accurate subject. Keep reviewed design studies, including rejected ones that explain a decision. Store unsorted drafts and private handoffs in ignored folders. Follow the event’s AI instructions and describe contributions truthfully.

## Design status
The React app exercises the exchange end to end. The landing page, typography, logo, composition, and dock treatment are working studies. Somto has approved a visual direction and can keep iterating on every screen. Explore a change on one real surface, capture the difference and review it before spreading it across components.
