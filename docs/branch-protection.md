# Branch Protection

## Goal

Every change reaches `dev` through a reviewed pull request with passing checks. Only `dev` is released to `main`, and only repository admins merge into `main`. Merging into `dev` deploys staging and merging into `main` deploys production (see [Deployment](deployment.md)), so these rules also decide what can be deployed.

The repository is public. Pull requests from forks run CI without deployment secrets.

## Rulesets

The rules are GitHub rulesets. The JSON in [.github/rulesets](../.github/rulesets) can be applied with `gh api -X POST repos/delan75/TriumphChi-Foundation/rulesets --input <file>`, or imported in **Settings → Rules → Rulesets**.

### `main`

`protect-main` (already active) applies to the default branch:

- Only bypass actors (admins) can update `main`, create it, or delete it.
- Force pushes are blocked.
- CodeQL results must have no high or critical security alerts and no errors.
- Copilot code review runs on every push.

`main-release-gates` ([main-release-gates.json](../.github/rulesets/main-release-gates.json)) adds:

- A pull request with one approval. Stale approvals are dismissed and conversations must be resolved.
- Required checks: `release-source`, `backend-tests`, `Frontend Tests`, `Analyze (actions)`, `Analyze (javascript-typescript)`.

`release-source` fails unless the pull request comes from this repository's `dev` branch.

### `dev`

`protect-dev` ([dev.json](../.github/rulesets/dev.json)):

- A pull request for every change; no direct pushes, force pushes or deletion.
- Code owner review for the files in [CODEOWNERS](../.github/CODEOWNERS): workflows, deploy scripts, `.htaccess` files and frontend build environments. Other changes need no approval.
- Conversations must be resolved.
- Required checks: `backend-tests`, `Frontend Tests`, `Analyze (actions)`, `Analyze (javascript-typescript)`.

## Checks

| Check | Workflow | Runs on |
|---|---|---|
| `backend-tests` | [Backend CI](../.github/workflows/backend-ci.yml) | pull requests; pushes through Deploy |
| `Frontend Tests` | [Frontend CI](../.github/workflows/frontend-ci.yml) | pull requests; pushes through Deploy |
| `Analyze (actions)`, `Analyze (javascript-typescript)` | [CodeQL](../.github/workflows/codeql.yml) | pull requests, pushes, weekly |
| `release-source` | [Release Guard](../.github/workflows/release-guard.yml) | pull requests into `main` |

Backend CI validates Composer configuration, audits dependencies, checks Laravel Pint formatting on the PHP files the change touches, and runs the test suite on PHP 8.3. Frontend CI audits dependencies, then runs lint, type checks, formatting and Playwright browser tests.

PHP code is covered by the dependency audit and the backend tests. CodeQL does not analyze PHP in this repository.

## Merge standard

Nothing merges into `dev` or `main` while a required check is failing. `main` receives changes only through release pull requests from `dev`.
