# Plan: /setup-system names each token it exempts, and asks before keeping them

## Technical context

- `.claude/skills/setup-system/SKILL.md` only, plus its test and the docs that describe it. Markdown and `node:test`; no new dependency.
- Step 2, question 6: when the owner drops an example, ask the narrowing question as part of it, so the answer exists before step 6 runs.
- Step 6: exempt (the default, as today) or delete from `tokens/json/semantics/` and rebuild, as the owner answered; keep the list of ids either way.
- Step 8, item 2: after the one-line-per-change summary, name each token step 6 exempted or deleted, one per line.
- `cli/setup-skill.test.mjs` gains a `#116` test reading the skill's text: step 2 asks the narrowing question, step 6 keeps the list, step 8 names the exempted tokens. The skill is not a plugin skill, so the repo's own `node:test` file is its test, as for `#59`, `#73` and `#85`.

## Surfaces touched

- `.claude/skills/setup-system/SKILL.md` — steps 2, 6 and 8.
- `cli/setup-skill.test.mjs` — the `#116` test.
- `docs/testing.md` — the `cli/setup-skill.test.mjs` bullet names the `#116` check.
- `docs/architecture.md` — the setup-system paragraph says the skill asks whether to keep a removed example's tokens.
- `README.md` — the `/setup-system` paragraph says the same.
- `cost` — none: no workflow, trigger, job name or ruleset change.
