# Plan: Narrow CODEOWNERS to the paths that wait for the owner

## Approach

- `.github/CODEOWNERS`: drop `*`; one rule per path in the success criteria, each `@chrisgriffin`, under a header that says this file is the one list of what waits for the owner.
- `test-utils/codeowners.test.ts` (new): reads the file and fails on a `*` rule, a rule without `@chrisgriffin`, a pattern that names no path in the repo, or the file not listing itself. Literal paths only, so a plain existence check is enough.
- `test-utils/contract-coverage.test.ts`: it pins how many gate tests `test-utils/` holds, so its count goes from 2 to 3.
- The test reads the owner from `package.json`'s repository URL, so a copy `scripts/init.mjs` handed to its `--owner` holds its own handle.
- `scripts/init.mjs`: gives each CODEOWNERS rule to the copy's owner before its verify step, and after its removals drops a CODEOWNERS block whose paths all left the copy (the evaluator-gate rule, without `--fleet`); `cli/init-manifest.test.mjs` and `init-check.yml` check both.
- Docs: `docs/testing.md` § What is tested.
- Build minimal: no dependency; the test reads the file with Node's own `fs`.

## Surfaces touched

- `.github/CODEOWNERS`, `test-utils/codeowners.test.ts`, `test-utils/contract-coverage.test.ts`, `scripts/init.mjs`, `cli/init-manifest.test.mjs`, `.github/workflows/init-check.yml`, `docs/testing.md` § What is tested.
- No fleet-surface row applies: no workflow trigger or cron, no published surface, no directory added or renamed, no secret.
- migration — none in this repo. The operator's merge lane reads this file at a pull request's base; this PR merges before the operator's change that starts reading it, and until then every path still waits for the owner under the lane's old rules.
