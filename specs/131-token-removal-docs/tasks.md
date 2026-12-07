# Tasks

## Phase 1: Red

- [x] T001 On `develop`, the runnable line prints `1`.

## Phase 2: Build

- [x] T002 `README.md` § Tokens: a removed component's own component tokens fail the gate, in `tokens/scripts/component-tokens.test.mjs` and under `tokens/component-token-unreferenced`; only the semantic tokens it alone used become warnings, one they alias once they are deleted.
- [x] T003 `docs/adr/ADR-004-component-tokens.md` § Consequences: a one-token waiver is an entry in `design-delta.json`'s top-level `exemptions`, keyed by `tokens/component-token-unreferenced`, `tokens/token-unreferenced` or `tokens/token-unemitted`.
- [x] T004 `docs/adr/ADR-004-component-tokens.md` § Consequences: which settings the fixture test catches, and which get past it, a narrower `ignorePrefixes` and a one-file `ignoreSources` included.

## Phase 3: Green

- [x] T005 The runnable line prints `0`, and `npm run verify` and Knip are green.
