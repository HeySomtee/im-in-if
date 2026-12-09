# Documentation that a reader can verify

Documentation ships in the same PR as the behavior it explains. The goal is to let a user succeed, an engineer reproduce, and a judge verify. The feature author owns its reader-facing explanation; the lead owns navigation and release consistency; the reviewer challenges claims. Read [the project skill](../.agents/skills/evidence-docs/SKILL.md) for the author/reviewer prompts.

## Reader paths

Use the existing documents before adding another. Choose one primary reader and task per page.

| Reader need | Entry point | Standard |
| --- | --- | --- |
| Try the product | [README tutorial](../README.md) | Prerequisites, exact actions, expected result, isolation/cleanup and visible limits |
| Assess the submission | [Reviewer guide](REVIEW_GUIDE.md) | Rubric-to-evidence map, working versus simulated status, reproducible checks |
| Complete a specific operation | [Fiber setup](FIBER_SETUP.md), [wallet support](WALLETS.md) | Inputs, permissions, expected states, failure diagnosis and recovery |
| Look up a contract | [Product](../PRODUCT.md), [payment contract](FIBER_PRODUCT_CONTRACT.md), [asset support](ASSET_SUPPORT.md) | Exact units, identities, defaults, states, errors and constraints |
| Understand a decision | [Design](../DESIGN.md), focused decision notes when needed | Context, alternatives, choice, consequences and what would change it |
| Continue delivery | [STATUS](STATUS.md), [sprint](SPRINT.md) | Actual results, unresolved gates and next action |

Keep tutorials, task instructions, reference and explanation distinguishable. Link between them. Avoid duplicating mutable facts such as test counts or deployment status; STATUS owns those observations. Historical studies retain their dates and are not evidence of current behavior unless rechecked.

## Evidence rules

For every material feature claim, expose the behavior, its scope and a route to inspect it. Use precise labels: **implemented**, **locally verified**, **simulated**, **planned**, or **external verification pending**. A test file demonstrates intended coverage; only a recorded successful run demonstrates that it passed. Record revision, command, environment/network, date, result and limitations for release evidence. Identify prior evidence as prior evidence.

- Trace a significant claim through contract, implementation, verification and a limitation. Link exact files or stable headings. For a release packet, pin the reviewed revision after merging; do not invent a self-referential commit hash in its own commit.
- Fiber evidence binds a receipt to the exact leg, network, asset and amount. A passing fake adapter, funded channel or animation cannot prove an application transfer, cross-asset atomicity or physical delivery.
- AI evidence records the model/provider version, evaluation cases, verified outputs and failure behavior. Do not present the current deterministic negotiation preview as an LLM integration.
- Price evidence records source, exact asset mapping, timestamp, expiry and disagreement handling. Test-token reference prices do not establish real redemption value.
- User research records consented observations and separates them from hypotheses. Do not invent quotations, demand, adoption or benchmarks.
- Put failure and recovery beside the happy path. State what a command mutates; use isolated data and read-only checks by default. Never turn a documentation check into a payment authorization.
- Preserve source attribution. Write original explanations from code and observed results. Do not copy proprietary manuals, claim access to private company prompts, or assert endorsement.

## Delivery gates

1. Before implementation, name the reader, changed promise and evidence that would establish it.
2. During implementation, update the relevant contract/tutorial and record significant tradeoffs. A short ADR needs date/status, context, decision, alternatives, consequences and revisit trigger; create one only for a consequential choice.
3. Before PR, run `npm run docs:check` and relevant behavior checks. For setup changes, run `npm run docs:smoke` after building. It starts an isolated local app, checks the landing and rooms API, then stops it; it sends no payments. This checks boot/read behavior, not a complete browser journey or a fresh dependency installation.
4. Include `Documentation:` with changed reader paths and verification, and `Extra mile:` with the concrete additional value. If behavior did not change, state why the existing docs remain accurate in STATUS or another relevant maintained page.
5. In review, follow a material claim back to source and inspect the stated limitation. Verify the instructions from the reader's starting point. Fix contradictory or unsupported claims before merging.
6. Before submission, follow [REVIEW_GUIDE.md](REVIEW_GUIDE.md) at the final revision, reproduce from a fresh checkout, test hosted links and judge access, and reconcile README, video, submission and actual capabilities.

`npm run docs:check` validates required reader paths, tracked local Markdown link targets and named npm commands. Vendored reference material is excluded. It does not fetch external websites, validate heading fragments or prove prose correct. CI also compares the PR against its base: changes to behavior, tests, dependencies or delivery tooling require a maintained documentation change. Archived reference files alone do not satisfy that check. PR policy requires the two explicit evidence lines. Branch protection availability remains documented in STATUS; passing these checks is mandatory in our workflow even where GitHub cannot enforce it.

## Public practices adapted

Sources reviewed December 9, 2026. These are selected public practices, not claims about private company processes. The prompts in our skill are our own adaptation.

| Source | Practice used here |
| --- | --- |
| [Google documentation guidance](https://google.github.io/styleguide/docguide/best_practices.html) | Keep useful documentation concise, maintained with the code, and linked rather than duplicated. |
| [Daniele Procida's Diátaxis](https://diataxis.fr/) | Organize by the reader's learning, task, lookup and understanding needs. |
| [AWS operational readiness guidance](https://docs.aws.amazon.com/wellarchitected/latest/operational-readiness-reviews/gaining-adoption.html) | Review operational risks during development; tailor questions to the workload and keep the mechanism small. |
| [SpaceX public Falcon payload guide](https://www.spacex.com/assets/media/falcon-users-guide-2025-05-09.pdf) | Take inspiration from explicit interface boundaries, operating constraints, verification and revision history. We adapt that discipline to software; we do not reproduce the manual. |
| [Michael Nygard on architecture decisions](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions) | Preserve the reason and consequences behind significant decisions in short versioned records. |

This standard deliberately concentrates on reader success and inspectable evidence. More pages or a prestigious source name do not establish documentation quality.
