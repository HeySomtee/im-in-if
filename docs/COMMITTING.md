# What belongs in Git

A judge should be able to clone the project, run it and trace a meaningful product decision back to its evidence.

| Commit | Keep in the local kit or private working folder |
| --- | --- |
| Product source, schema, lockfile, reproducible build/CI, focused tests, sample data labeled as examples | Dependencies, builds, caches, local SQLite databases, session cookies, wallet stores, private keys, environment files and Fiber node directories |
| A reproducible UI study, or a small pair of screenshots with the design question and outcome | Every render, raw recording, unlicensed reference artwork, personal browser chrome and throwaway exports |
| A short decision note in your own words, including a rejected option when its tradeoff teaches something | Chat transcripts, unedited generated prose, prompt history, private interview notes, and long working handoffs |
| A real testnet receipt summary, scoped to a single leg, once verified and reviewed for publication | Preimages, authorization headers, RPC dumps, participant identifiers and unreviewed screenshots |
| Reviewed shared agent instructions that contributors use, disclosure requested by the organizer and material attribution | Personal tool settings and session history |

## How to preserve genuine rough work

1. Choose one open question, such as whether the bottom dock stays readable across a moving card edge.
2. Try the change on a real screen. Keep the smallest useful record under docs/design/studies with a short note: question, alternatives actually tried, what you observed and current decision. “Still exploring” is a valid decision.
3. Commit the study while it is fresh. Commit a later product decision when you make it. Use Conventional Commit subjects, only when true, such as “docs(design): compare two dock rims over a card edge” and “feat(ui): keep offer amounts on opaque cards”.
4. Keep honest, useful intermediate commits when integrating a feature. Clean up fixups only while unpublished and local. Never rewrite shared history or force-push; preserve both PR merge commits. Preserve original authorship and dates. Avoid manufacturing a development timeline or claims about who wrote the code. Follow WORKFLOW.md for branch and promotion steps.

AI-assisted work is eligible under the published rules. Review and run generated code, preserve required credits, and answer any tooling or allowance question accurately. A public Git history can omit private conversations while still showing how the work was done.

## Documentation belongs with the change

Follow [DOCUMENTATION.md](DOCUMENTATION.md) and [QUALITY_BAR.md](QUALITY_BAR.md). Commit the relevant reader explanation and evidence with the behavior. Preserve limitations; a generated paragraph without source inspection or verification is not evidence. Avoid duplicating mutable status or filling documentation with unexecuted claims.

## Before each commit

Use git status --short and stage named paths or use git add -p. Inspect git diff --cached --stat and git diff --cached. Open staged images or recordings to check what is visible. An ignore rule affects new untracked files. Inspect anything already tracked separately. Use focused tests for behavior, and a visual check for a material or layout change.

[Hackathon rules and AI guidance](https://talk.nervos.org/t/show-me-the-use-case-fiber-network-product-hackathon-announcement/11371)
