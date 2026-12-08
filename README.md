# I’m In If

Publish an offer for an exchange you would join if your terms can be met. The board finds combinations of offers and shows who would give what to whom. Create a room for any niche. A room organizes the board. A compatible offer from another room can complete a Fit.

## Run locally

Install Node 24.22.3, extract the folder and open it in VS Code. The following commands work in PowerShell, macOS and Linux.

```sh
npm ci
npm run demo
```

Open http://127.0.0.1:4173 for the landing page. Choose “Open the exchange” or visit /#board directly. Stop with Ctrl+C. During development use `npm run dev` for hot reload. SQLite creates .data/board.db automatically. Offers and agreements persist across restarts. A local HttpOnly cookie identifies each browser profile. Use separate profiles or different browsers for independent people. Two tabs in the same profile share one identity.

## Try a niche nobody seeded

1. Create a room called Print studio. In your first browser publish “Ari offers press time.” Give 1 press hour and ask for 20 translated lines.
2. In a second browser publish “Bea translates.” Give 20 translated lines and ask for 2 kiln passes.
3. In a third browser publish “Chen fires ceramics.” Give 2 kiln passes and ask for 1 press hour. Use the same resource labels and units. You can put this IF in another room.
4. Open the Fit in each browser. Each person sees the proposed transfers before approving. To see competing Fits first, use a fourth profile to post another offer with Chen’s terms. Completing either Fit closes the shared IFs.
5. Approve in the three participating profiles. Refresh to see the recorded agreement. The browser checks for changes every four seconds. The UI labels payment unverified.

The laptop and concert rooms are seeded once as examples. Sample actors cannot approve. New rooms and offers use the same engine and persist. For the concert with 32 of 40 seats spoken for, one IF can supply five admission credits and request five seats. Another can take three. The number of distinct fans is immaterial.

## Supported terms

Each IF specifies up to 12 resources on either side, integer quantities, and an optional shared availability window. Supply is a maximum. Every requested unit must be allocated. The matcher uses resource labels normalized for case and whitespace. Give a specific event, location, asset or denomination its own label. For smaller units use names such as “USD cent” or “studio minute.” One IF per actor may participate in a particular Fit. Separate IFs are separate commitments.

The search grows a group by its unmet resource and stops that branch when it is funded. It ranks candidate Fits by fewest IFs, then ID, and deduplicates reordered members. It checks actor uniqueness, time overlap, transfer quantities and connectedness. It looks for self-contained alternatives and uses one deterministic transfer plan per group. Some feasible supersets or alternative allocations can be omitted. Search is bounded to 12,000 distinct states and 24 parties per branch. The board reports when a bound is reached. It does not interpret free text, verify physical delivery or reserve stock across different IFs from the same person. This is a local, single-process product foundation. Public identities, inventory reservations and measured production capacity are separate work.

## Repository map

| Path | Responsibility |
| --- | --- |
| src/app | Room board, IF composer, Fit comparison and participant approvals |
| src/design | Shared components, typography, colors and controls. Preview at /#design |
| src/matching | Validated terms, allocation, candidate search and verification |
| src/server | HTTP, SQLite, local sessions and isolated example fixtures |
| src/payments | Read-only Fiber RPC observer and CLI |
| tests | Native Node tests for matching, storage and Fiber observations |
| .codex/agents | Scoped instructions for the two worker chats |
| .github/workflows/check.yml | One pull-request check |
| docs/briefs (local kit only) | Original product and film handoffs including naming and visual direction |
| docs/design | Tracked visual studies and reference screens, plus an optional local cinematic archive |
| docs/SPRINT.md | Worktrees, kickoff prompt, ownership and release order |

The shared commit policy is in docs/COMMITTING.md. The current interface is a working draft. The landing page presents the proposed first audience, pilot and revenue model alongside what can be tried today.

## Checks

| When | Command |
| --- | --- |
| Matching changes | npm run test:match |
| Approval or persistence changes | npm run test:store |
| Receipt observation changes | npm run test:fiber |
| Before merge or recording | npm run check |

No Docker, wallet, remote service or test framework is required to exercise the local exchange. npm ci requires access to the dependency registry. After installation the product runs locally, including fonts.

## Fiber status

The local board records unanimous agreement. The optional CLI queries a sender and receiver by payment hash and reports their respective statuses. It does not initiate, authorize or settle payments and does not attach receipts to the board. No real transaction was performed to produce this kit. For a funded local testnet set FIBER_SENDER_RPC and FIBER_RECEIVER_RPC to the local endpoints of the respective nodes, then run:

```sh
npm run fiber:observe -- 0xYOUR_64_HEX_DIGITS
```

The CLI supports unauthenticated loopback RPC. Configure authenticated remote nodes separately. Before treating a receipt as evidence for a specific leg, bind the invoice to that approved leg, verify network, asset, amount and recipient, and persist the result exactly once. Never claim multi-leg atomic settlement from a successful single payment. [Pinned Fiber RPC reference](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc1/crates/fiber-lib/src/rpc/README.md)

