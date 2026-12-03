# Plan: ADR-004 and the README describe the token checks as they stand without an exemption list

## Technical context

- Checked on `develop` with design-delta 0.31.0: a component token no stylesheet uses fails both `tokens/scripts/component-tokens.test.mjs` and `npm run drift:verify` (`tokens/component-token-unreferenced`). A stylesheet use clears both; a binding in a contract alone clears neither. They do not agree on what else counts as a use: the engine's var census scans every `.css/.scss/.ts/.tsx/.js/.jsx` file under `componentsDir` with no comment stripping, so a `var()` only in a component's TSX, its stories or a CSS comment clears `tokens/component-token-unreferenced`, while `tokens/scripts/component-tokens.mjs` reads only `components/**/*.css` and strips comments first, so its test still fails. The repo's test is the stricter on what counts as a use, a further reason both stay.
- Where they differ: the engine's finding is configuration. `design-delta.json` can turn the rule off, scope it with `tokens/token-unreferenced`'s `ignoreSources` or `ignorePrefixes`, or waive one token with an entry under `tokens/token-unreferenced` or `tokens/token-unemitted` (engine `docs/rules.md`). `test-utils/contract-coverage.test.ts` pins the rule for a fixture token, so turning it off or scoping out the tier fails the gate, but a waiver for one real token would not. The repo's test reads the source loader's `COMPONENT_IDS` and has no configuration.
- Decision: keep both. The engine's rule reports the drift with the rest of the audit; the repo's test is what keeps "an unused component token is used or deleted" true whatever `design-delta.json` says. Revisit if the engine stops letting a config entry waive a component-tier finding, or if the template decides such a waiver is allowed.
- ADR-004 is edited in place, as #119/#120's ADRs were: Context keeps the history, stated as history; Consequences carries the current reasons.
- README § Tokens: replace "the engine only warns on an unused token, as below" with the engine's rule and a pointer to ADR-004; the bullet "It ignores" becomes "`tokens/token-unreferenced` ignores".
- Docs only: no test owed (`.agents/build.md` act path step 4's docs carve-out).

## Surfaces touched

- `docs/adr/ADR-004-component-tokens.md` — Context and Consequences.
- `README.md` § Tokens — the component-token paragraph and the primitive-tier bullet.
- Grepped for other copies of the stale claims (`exemption`, `only warns`, `per-source severity`, `component-tokens.test`): `tokens/json/components/README.md`, `docs/testing.md`, `docs/architecture.md` and the `agentic-ds-add-token` skill state only that the repo's test fails, which stays true; no other change.
- `docs/adr/README.md` — the ADR-004 row's one-line decision is unchanged and still true.
- `cost` — none: no workflow, trigger, job name or ruleset change.
