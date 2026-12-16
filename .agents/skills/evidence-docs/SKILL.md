---
name: evidence-docs
description: Write and review evidence-backed documentation for this project's feature PRs, integration guides and hackathon submission. Use when behavior, setup, contracts or release claims change.
---

# Evidence-backed product documentation

This is a project-local skill. Read `docs/DOCUMENTATION.md` for the reader map and source rationale, `docs/QUALITY_BAR.md` for the quality bar, and the actual diff. Resolve project paths from the repository root. AGENTS and each role's instructions explicitly route contributors here; do not assume a tool has auto-loaded the skill.

## Author

Read the implementation and relevant tests before drafting. Select the reader and their next task. Update the existing authoritative page, link to it from the appropriate entry point, and remove contradictory wording. A small fix usually needs a small correction, not a new guide.

Build a compact evidence inventory before writing: claim, scope/state, source, observed check and limitation. Distinguish implementation from executed verification. Read STATUS for current deployment/payment evidence and preserve unverified gates. For a new provider, consult its current primary documentation and pin the integration assumptions.

Document the consequential unhappy path: expired quote, rejected wallet prompt, missing configuration, retry after a lost reply, or no valid Fit. Include only the cases affected by the change. Preserve exact assets, integer units, net minima, the current 1 CKB success fee on new CKB payouts and the separate provider fee capped at 5%. Preserve the stored amounts on older receipts, including the legacy 10 CKB policy.

Use this prompt as a working brief, adapting it to the actual task:

> From this diff, code and observed checks, update the smallest documentation set that lets the named reader complete their task. Explain prerequisites, actions, expected result, failure/recovery and boundaries. Link material claims to their evidence. Mark planned, simulated or externally unverified behavior explicitly. Preserve why a consequential decision was made. If evidence is absent, record the gap rather than completing the story. Return changed reader paths, checks actually run and remaining uncertainty.

Run `npm run docs:check`; for setup changes also build and run `npm run docs:smoke`. Do not execute payments, deploy or contact people merely to fill an evidence gap. Existing authorization and scope still apply.

## Review

Take a separate read-only pass using the reader's entry point. An independent reviewer may be used under the existing team workflow; this skill does not require spawning one for small edits.

> Assess these docs using the actual implementation and available observations. Can a new reader find the right page, follow the instructions, recover from the likely failure and distinguish a promise from a proven result? Trace the strongest claim to its source and check for contradictions elsewhere. Report material issues with path, consequence and smallest correction. State what you could not verify. Do not improve the apparent result by inventing a benchmark, payment receipt, user quote or production guarantee.

Return the documentation impact, evidence/limitations and concrete extra-mile outcome in the PR. Mark a source as superseded when appropriate; preserve historical studies without presenting them as current verification. Do not duplicate mutable status tables across the repository.
