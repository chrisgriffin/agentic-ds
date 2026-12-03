# Plan: the README and ADR-004 say what fails, and what a waiver lets through, when a component and its tokens are removed

## Technical context

- Docs only: `README.md` § Tokens and `docs/adr/ADR-004-component-tokens.md` § Consequences. No code, config or test changes.
- Facts checked against design-delta 0.31.0 by running `design-delta verify` on a copy of `components/`, `tokens/` and a varied `design-delta.json`, with the fixture's `no-contract.bg` and a stand-in real token `badge.bg` in `tokens/json/components/`:
  - as configured, the rule off, and `ignoreSources: ["tokens/json/components/*"]`: the fixture is caught in the first case only. No `ignorePrefixes` covers the tier: a component token's id carries no tier word.
  - a component token aliasing a semantic token, its component gone: only `tokens/component-token-unreferenced` reports the component token, and the semantic token is not reported until the component token is deleted. Primitives are scoped out of both `warn` rules, so none becomes a warning.
  - `ignoreSources` naming one file (`badge.json`), `ignorePrefixes: ["badge."]`, and an `exemptions` entry for `badge.bg` under any of `tokens/component-token-unreferenced`, `tokens/token-unreferenced` or `tokens/token-unemitted`: `badge.bg` is let through and the fixture is still caught, so the test passes.
- An ADR's Context and Decision are a record; only Consequences changes, as the issue asks.

## Surfaces touched

- `README.md` — § Tokens, the removed-component sentence.
- `docs/adr/ADR-004-component-tokens.md` — § Consequences, where a waiver goes and what the fixture test catches.
- `cost` — none: no workflow, trigger, job name or ruleset change.
