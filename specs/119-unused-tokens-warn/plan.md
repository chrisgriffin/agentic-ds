# Plan: unused primitive and semantic tokens are drift warnings

## Technical context

- design-delta ranks `error` > `warn` > `review`; `design-delta verify` (`npm run drift:verify`) exits non-zero on `error` only, so a `warn` finding never fails `npm run verify`. Checked: with the rule at `warn` and no exemptions, `design-delta audit` prints `0 error(s), 27 warn(s), 0 review(s)` and `verify` exits 0.
- `ignoreSources` on `tokens/token-unreferenced` scopes `tokens/token-unemitted` too, so the primitive tier stays silent whether or not `tokens/css` is built.
- Primitives: kept ignored (the issue's suggested default). Reporting them would add a warning per spare ramp step, which is noise, not drift.
- Reuse: no new code or dependency; the change is config, a skill's prose, docs and the tests that pin them.

## Surfaces touched

- `design-delta.json` — the rule's severity, its `_doc`, and the `exemptions` block removed.
- `README.md` § Tokens — unused tokens are warnings; primitives stay ignored.
- `.claude/skills/setup-system/SKILL.md` steps 6, 7 and 8 — no exemption, no `0 review(s)`-by-exemption, no list of exempted tokens.
- `cli/init-manifest.test.mjs` (`#35`) and `cli/setup-skill.test.mjs` (`#85`, `#116`), and their lines in `docs/testing.md`.
- A published surface? No: no `bin`, export, schema or report shape changes.
- `cost` — none: no workflow, trigger or job change.
