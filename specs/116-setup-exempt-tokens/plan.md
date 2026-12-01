# Plan: /setup-system names each token it exempts, and asks before keeping them

## Technical context

- `.claude/skills/setup-system/SKILL.md` only, plus its test and the docs that describe it. Markdown and `node:test`; no new dependency.
- Step 2, question 6: when the owner drops an example, ask the narrowing question as part of it, so the answer exists before step 6 runs.
- Step 6: exempt (the default, as today) or delete from `tokens/json/semantics/` and rebuild, as the owner answered; before deleting, `git grep --untracked` each token's CSS variable and dotted id and keep any still used outside the components (the audit reads only `components/`) as an exemption; keep the list of ids either way.
- Step 8, item 2: after the one-line-per-change summary, name each token step 6 exempted or deleted, one per line.
- `cli/setup-skill.test.mjs` gains a `#116` test reading the skill's text: step 2 asks the narrowing question, step 6 keeps the list, step 8 names the exempted tokens. The skill is not a plugin skill, so the repo's own `node:test` file is its test, as for `#59`, `#73` and `#85`.

## Surfaces touched

- `.claude/skills/setup-system/SKILL.md` — steps 2, 6 and 8.
- `cli/setup-skill.test.mjs` — the `#116` tests: the wording, and a copy narrowed as step 6 says.
- `tokens/scripts/tokens.test.mjs` — its token counts come from `tokens/json/semantics/`, not fixed floors a narrowed copy falls under.
- `README.md` § Tokens — names both answers for a removed component's tokens.
- `docs/testing.md` — the `cli/setup-skill.test.mjs` bullet names the `#116` check.
- `docs/architecture.md` — the setup-system paragraph says the skill asks whether to keep a removed example's tokens.
- `README.md` — the `/setup-system` paragraph says the same.
- `cost` — none: no workflow, trigger, job name or ruleset change.
