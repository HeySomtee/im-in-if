# Repository workflow

Repository: https://github.com/HeySomtee/im-in-if (private). main is release; dev is integration. Every feature/fix/documentation change follows:

```text
current dev → feat/task or fix/task → PR into dev → merge commit
tested dev → release PR into main → merge commit
```

Use chore/, docs/, test/, refactor/, perf/, build/ or ci/ where appropriate. PR titles and ordinary commits use `type: concrete outcome` (optional scope). Promotions use `chore(release): ...`. Retain branches. Do not squash dev-to-main; preserve ancestry across promotions.

1. Fetch and fast-forward dev; create the work branch. Each simultaneous writer gets a separate worktree inside an authorized workspace.
2. Agree paths/contracts/acceptance. Commit named paths after reviewing the staged diff; see COMMITTING.md.
3. Apply [QUALITY_BAR.md](QUALITY_BAR.md) and [DOCUMENTATION.md](DOCUMENTATION.md). Update affected reader paths in the same PR; include concrete `Documentation:` and `Extra mile:` lines. Run relevant tests and `npm run check`. For UI, follow [design/UI_WORKFLOW.md](design/UI_WORKFLOW.md): screen brief, baseline critique, shared primitives, matching before/after desktop and 390px states, controls and independent visual review. Record evidence/limitations.
4. Push and PR into dev. Read the actual diff; verify check/policy on the latest head and merge result. Solo delivery still gets a deliberate read-only review; do not self-approve a GitHub review or bypass checks.
5. Merge commit with checked head SHA. Validate integrated dev; PR dev into main. Review complete release diff and checks; merge at expected SHA.
6. Fetch both branches; leave clean checkout and update STATUS.md with the next slice. No force pushes, branch deletion or blanket staging.

## Enforcement

CI validates same-repository branches, allowed head/base and conventional PR titles. Check runs type checking, domain/policy tests and production build. Use pull_request, read-only permissions and event JSON; never interpolate untrusted event text into shell code.

Attempt remote branch protection requiring check/policy and blocking deletion/force pushes. Some GitHub plans lack protection for private repos. STATUS.md records actual availability; CI/prose alone is not server-side protection.

## Environment and bootstrap

Node is pinned in .nvmrc. PowerShell can use npm.cmd when npm.ps1 is blocked; do not alter execution policy. For sandbox Git ownership warnings, use `git -c safe.directory=<exact checkout> ...`, never wildcard trust.

The supplied kit was committed once to seed empty main/dev. All subsequent setup/previews/fixes/releases go through PRs. Preserve true authorship/dates; never reconstruct a fictional history.

## Temporary local CI

The owner authorized a temporary repository-scoped Windows runner after exhausting hosted Actions usage. Both workflows retain their actual checks and select runner labels from the `IF_CI_RUNNER` repository variable; without it they use `ubuntu-latest`. The temporary label set is `["self-hosted","Windows","X64","im-in-if-release"]`. Bash is supplied by Git for Windows; put `C:\Program Files\Git\bin` first in the runner process PATH before `run.cmd`. Windows system Bash is a WSL launcher and cannot execute the runner’s Windows script paths. Node remains pinned by `.nvmrc`. Fork PRs cannot execute these jobs, and checkout does not persist its token.

Run only reviewed same-repository code on this machine. Do not install the runner as a permanent service, include application credentials in its working checkout, or publish runner diagnostics. The registration and credentials stay in ignored private storage. Remove the runner registration and clear `IF_CI_RUNNER` when release work finishes. This is real CI execution, not a manually fabricated check status. Hosted Linux verification can resume when account usage is available; Windows checks do not establish Linux deployment success.
