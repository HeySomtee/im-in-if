# Go the extra mile

Owner directive, December 9, 2026: examine the work ten steps further. Apply this to product, engineering, design, documentation and submission. A feature is complete when it works for its reader or user, its important failure modes are handled, and its claims are supported.

For every slice, consider these ten lenses. Pursue the material gaps; a small correction does not require ten new artifacts.

1. **Purpose:** name the person, problem and observable outcome. Check that the feature removes a real obstacle.
2. **Complete journey:** follow entry, first use, success and the next action. Include empty and waiting states.
3. **Correctness:** challenge assumptions with an unfamiliar example and the relevant invariants.
4. **Failure:** exercise the most consequential timeout, denial, stale state or conflict; show how the user recovers.
5. **State and ownership:** consider refresh, retries, concurrent participants, permissions and persistence.
6. **Money and trust:** trace exact assets, units, fees, authorization and evidence boundaries when applicable.
7. **Craft and access:** inspect hierarchy, spacing, focus, keyboard, phone layout and motion with the approved design workflow.
8. **Operability:** explain configuration, diagnosis, recovery and resource limits that an operator actually needs.
9. **Evidence and understanding:** let a newcomer reproduce the result and inspect the claim through linked code, checks and limitations.
10. **Distinctive value:** identify the highest-value overlooked improvement within the task. Deliver it and show its effect; if none is justified, explain that judgment briefly in the PR.

## Completion rule

Include a concrete `Extra mile:` line in each PR: the overlooked risk or opportunity, the action taken, and how its effect was checked. A release promotion may summarize its constituent PRs. Cosmetic volume, arbitrary abstraction, invented complexity, more providers without a purpose and unmeasured performance claims do not satisfy this rule.

Keep the existing scope, authorization and [feature freeze](SPRINT.md). Improve depth before adding breadth. Record larger opportunities with a reason and next step in [STATUS.md](STATUS.md); do not silently expand the task or trade away the verification buffer. Passing automation is evidence, not a substitute for reviewing the actual result.

Documentation follows [DOCUMENTATION.md](DOCUMENTATION.md). Design keeps its existing [workflow](design/UI_WORKFLOW.md). Payments keep their [product contract](FIBER_PRODUCT_CONTRACT.md).
