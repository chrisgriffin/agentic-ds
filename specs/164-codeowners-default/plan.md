# Plan: Own every path by default and list only what the merge lane may merge in CODEOWNERS

## Approach

- `.github/CODEOWNERS`: a first rule `* @chrisgriffin`, then the five unowned exceptions `*.md`, `/docs/`, `/specs/`, `package.json`, `package-lock.json`. Then `/.claude/skills/` back to `@chrisgriffin`, after the exceptions, because that Markdown ships. The last matching pattern wins. `git ls-files '*.md'` was read to find Markdown that ships.
- `test-utils/codeowners.test.ts`: fails unless the first rule is `* @chrisgriffin`, the unowned rules are exactly those five, and every other rule is `@chrisgriffin`'s, comes after them and names a path that exists (globs are not checked for a path).
- `scripts/init.mjs`: a copy still gets every owned rule handed to its `--owner`; the block that dropped a rule for a path init removed goes, since no owned path is one init removes now, and the copy's own test (run by `init-check.yml`) fails if one ever is.
- `cli/init-manifest.test.mjs`: a copy with and without `--fleet` keeps `*` and the five exceptions, every owned rule is `@sample-owner`'s, and every path it hands back exists; the `--fleet` evaluator-gate rule test goes with that rule.
- Docs: `docs/testing.md` describes the test.
- Build minimal: no dependency; Node's own `fs`.

## Surfaces touched

- `.github/CODEOWNERS`, `test-utils/codeowners.test.ts`, `docs/testing.md`, `scripts/init.mjs`, `cli/init-manifest.test.mjs`.
- No fleet-surface row applies: no workflow trigger or cron, no published surface, no directory added or renamed, no secret.
- migration — none in this repo. The operator's merge lane reads this file at a pull request's base; until its change lands, every path still waits for the owner under the lane's old rules.
