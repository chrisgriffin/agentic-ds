# Tasks

## Phase 1: Red

- [x] T001 On `develop`, the runnable line prints `1`.

## Phase 2: Build

- [ ] T002 `README.md` § Tokens: a removed component's own component tokens fail the gate; only the primitive and semantic tokens it alone used become warnings.
- [ ] T003 `docs/adr/ADR-004-component-tokens.md` § Consequences: a one-token waiver is an entry in `design-delta.json`'s top-level `exemptions`, keyed by `tokens/component-token-unreferenced`, `tokens/token-unreferenced` or `tokens/token-unemitted`.
- [ ] T004 `docs/adr/ADR-004-component-tokens.md` § Consequences: which settings the fixture test catches, and which get past it, a narrower `ignorePrefixes` and a one-file `ignoreSources` included.

## Phase 3: Green

- [ ] T005 The runnable line prints `0`, and `npm run verify` and Knip are green.
