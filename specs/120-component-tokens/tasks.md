# Tasks

## Phase 1: Red

- [ ] T001 On `develop`, the runnable line prints `0` and exits 1.
- [ ] T002 `tokens/scripts/component-tokens.test.mjs`: the tests in the plan; they fail before the tier exists.

## Phase 2: Build

- [ ] T003 `tokens/scripts/source.mjs`: `loadSource`, the optional component tier, `COMPONENT_IDS`, the alias and duplicate checks.
- [ ] T004 `tokens/scripts/build-tokens.mjs` and `build-css.mjs`: the build as a function.
- [ ] T005 `tokens/scripts/build-manifest.mjs`: a component token takes its semantic token's values.
- [ ] T006 `tokens/scripts/component-tokens.mjs`: the unused check.
- [ ] T007 `tokens/scripts/tokens.test.mjs`: a `var()` is allowed only as a component token's alias of a semantic token.
- [ ] T008 `tokens/json/components/README.md`: the empty tier.

## Phase 3: Docs

- [ ] T009 `CLAUDE.md` invariant 3 and the `build:tokens` line.
- [ ] T010 `README.md` § Tokens.
- [ ] T011 `.claude/skills/agentic-ds-add-token/SKILL.md`.
- [ ] T012 `docs/architecture.md` § Tokens and `docs/testing.md`.
- [ ] T013 `docs/adr/ADR-004-component-tokens.md` and the ADR index.

## Phase 4: Green

- [ ] T014 The runnable line prints `1`, `npm run verify` and Knip are green.
