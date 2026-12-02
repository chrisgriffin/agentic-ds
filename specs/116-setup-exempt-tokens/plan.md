# Plan: /setup-system names each token it exempts when it removes an example

## Technical context

- `.claude/skills/setup-system/SKILL.md` only, plus its test and the doc that describes the test. Markdown and `node:test`; no new dependency.
- Step 6: unchanged in what it does (each token only a removed example used becomes an `accepted` exemption); it now also keeps a list of each token's id.
- Step 8, item 2: after the one-line-per-change summary, name each token on that list, one per line.
- `cli/setup-skill.test.mjs` gains a `#116` test reading the skill's text: step 6 keeps each token as an `accepted` entry and keeps a list, step 8 names each exempted token. The skill is not a plugin skill, so the repo's own `node:test` file is its test, as for `#59`, `#73` and `#85`.

## Surfaces touched

- `.claude/skills/setup-system/SKILL.md` — steps 6 and 8.
- `cli/setup-skill.test.mjs` — the `#116` test.
- `docs/testing.md` — the `cli/setup-skill.test.mjs` bullet names the `#116` check.
- `cost` — none: no workflow, trigger, job name or ruleset change.
