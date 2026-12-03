# Plan: unused primitive and semantic tokens are drift warnings

## Technical context

- design-delta ranks `error` > `warn` > `review`; `design-delta verify` (`npm run drift:verify`) exits non-zero on `error` only, so a `warn` finding never fails `npm run verify`. Checked: with the rule at `warn` and no exemptions, `design-delta audit` prints `0 error(s), 27 warn(s), 0 review(s)` and `verify` exits 0.
- `ignoreSources` on `tokens/token-unreferenced` scopes `tokens/token-unemitted` too, so the primitive tier stays silent whether or not `tokens/css` is built.
- `tokens/token-unemitted` (engine default `review`) reports an unused token whose var a built `tokens/css` does not declare, such as a semantic token added since the last token build, so it runs at `warn` as well.
- Primitives: kept ignored (the issue's suggested default). Reporting them would add a warning per spare ramp step, which is noise, not drift.
- Reuse: no new code or dependency; the change is config, a skill's prose, docs and the tests that pin them.

## Surfaces touched

- `design-delta.json` — `tokens/token-unreferenced` and `tokens/token-unemitted` at `warn`, the `_doc`, and the `exemptions` block removed.
- `README.md` § Tokens — unused tokens are warnings under either rule; primitives stay ignored.
- `.claude/skills/setup-system/SKILL.md` steps 6, 7 and 8 — no exemption, no `0 review(s)`-by-exemption, no list of exempted tokens; only the two unused-token rules' warnings stay, any other is fixed.
- `cli/init-manifest.test.mjs` (`#35`) and `cli/setup-skill.test.mjs` (`#85`, `#116`), and their lines in `docs/testing.md`.
- A published surface? No: no `bin`, export, schema or report shape changes.
- `cost` — none: no workflow, trigger or job change.
