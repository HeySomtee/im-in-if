# A few days to ship

Keep one long-lived VS Code lead chat and two temporary implementation chats. Close each worker when its slice lands. The lead handles design, GitHub Actions and integration. A specialist can review a diff in a fresh read-only pass near release.

## Set up in an empty working folder

Extract the kit and commit it as the baseline. If this is already a repository, keep its history and start from its current clean baseline. From the project root:

```sh
git init -b main
git add .gitignore .nvmrc .github .codex/agents AGENTS.md README.md index.html package.json package-lock.json tsconfig.json src tests docs/SPRINT.md docs/COMMITTING.md docs/design/studies docs/design/thread-check-1024.jpg docs/design/thread-check-390.jpg
git diff --cached --stat
git commit -m "Start local conditional exchange"
git worktree add ../if-matcher -b feat/matcher
git worktree add ../if-fiber -b feat/fiber
```

Open the original folder and each sibling worktree in separate VS Code windows. Run npm ci once in each worktree that executes code. Give a worker only its current task, contract and acceptance condition. Agents started by the lead must be assigned distinct worktree paths if they edit simultaneously. Never assume that starting a chat automatically isolates files. Once a worker commits, the lead reviews the branch diff, merges it, runs the project check and updates the active task.

## First session

| Time | Lead | Matcher | Fiber |
| --- | --- | --- | --- |
| First 30 minutes | Run the board, agree on the receipt fields and sketch the “approved → payment pending” UI | Run matcher and store tests, document current size limit | Start two pinned local testnet nodes with funded route, check connectivity |
| First working slice | Build the receipt panel against the agreed fields, with an explicit unavailable state | Validate an unseen user-created niche plus two competing Fits | Demonstrate one invoice and the sender/receiver lifecycle. Capture timings, failure states and exact commands without secrets |
| Integration | Connect the two worktrees and run the fresh-checkout demo | Return a small diff and evidence | Bind one real payment to a unanimously approved Fit |
| Last session | Record from a clean checkout, update the README and verify captions | Review alternative Fits, deadlines and retries | Review receipt evidence and recovery on restart |

Highest priority remaining task is the live Fiber leg. While the worker proves that path, continue user-facing work. Keep speculative changes behind it. Before expanding the matcher, measure candidate counts and elapsed time for the real demo.

## Paste into the lead chat

> Read AGENTS.md, README.md and this sprint sheet. Run the product. Own the board, design system, CI and integration. Coordinate two scoped worktrees for matching and Fiber. Preserve arbitrary resource names and multi-room compatibility. First integrate a user-approved testnet payment with an independently checkable receipt. Keep agreement and payment states distinct. Prove it on an exchange created from blank forms. Report what ran, what remains and how I can reproduce it. Keep the walkthrough runnable with npm ci and npm run demo.

## Tests worth the time

Write a test when it would catch a user-visible regression that another layer would miss. Use one table or loop for variations of the same rule. Centralize invariants in fast domain tests. Exercise retries and stale decisions with real SQLite. Run the narrow command during development, and run the whole check at merge. A typography edit needs a visual check at desktop and phone size. It rarely needs a snapshot test. A change to settlement needs duplicate, failure and restart coverage. Keep live node verification out of routine PR checks.

## Recording gate

- From a clean extraction or checkout, install, start, publish three brand-new IFs and approve a Fit in separate browser profiles.
- Verify a competing Fit sharing a committed IF disappears. Refresh after acceptance. The agreement persists.
- For the Fiber segment, inspect both nodes and record the amount, asset, network and link to the approved leg. If unavailable, label that segment as incomplete.
- Use the supplied original design study for cinematic timing and logo variations. The runnable board currently implements shared components, the charcoal/sand palette and the collapsing dock. Port selected motion into the product before recording it as an integrated feature.


## Landing page and Phase 2

The first screen at / is the current pitch draft. The December 5 organizer update identifies target users, problem, business viability, market research, user validation, go-to-market and Fiber use. The landing page covers these through the laptop example, the repair-shop pilot, adjacent market evidence, the proposed completion fee and the testnet milestone. Exact CKBoost prompt wording was unavailable in this revision. Add interviews, pilot outcomes and measured willingness to pay as evidence arrives. A design approval or a sample trade does not count as customer validation.

As of December 7 the published announcement specifies a working product video with Fiber functionality and gives no video duration. The 1m40s cut is an editorial target. Check the final quest when it opens for any upload constraints. [Organizer update and deliverables](https://talk.nervos.org/t/show-me-the-use-case-fiber-network-product-hackathon-announcement/11371)
