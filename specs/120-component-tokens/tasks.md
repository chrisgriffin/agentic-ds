# Tasks

## Phase 1: Red

- [x] T001 On `develop`, the runnable line prints `0` and exits 1.
- [x] T002 `tokens/scripts/component-tokens.test.mjs`: the tests in the plan; they fail before the tier exists.

## Phase 2: Build

- [x] T003 `tokens/scripts/source.mjs`: `loadSource`, the optional component tier, `COMPONENT_IDS`, the alias and duplicate checks.
- [x] T004 `tokens/scripts/build-tokens.mjs` and `build-css.mjs`: the build as a function.
- [x] T005 `tokens/scripts/build-manifest.mjs`: a component token takes its semantic token's values.
- [x] T006 `tokens/scripts/component-tokens.mjs`: the unused check.
- [x] T007 `tokens/scripts/tokens.test.mjs`: a `var()` is allowed only as a component token's alias of a semantic token.
- [x] T008 `tokens/json/components/README.md`: the empty tier.

## Phase 3: Docs

- [x] T009 `CLAUDE.md` invariant 3 and the `build:tokens` line.
- [x] T010 `README.md` § Tokens.
- [x] T011 `.claude/skills/agentic-ds-add-token/SKILL.md`.
- [x] T012 `docs/architecture.md` § Tokens and `docs/testing.md`.
- [x] T013 `docs/adr/ADR-004-component-tokens.md` and the ADR index.

## Convergence

- [x] T015 `.claude/skills/agentic-ds-add-component/SKILL.md`: a contract may bind the component's own component token.
- [x] T016 `.storybook/pages/tokens.stories.tsx`, `tokens/scripts/inline-primitives.mjs` and its test: wording that said only the semantic tier ships.

## Phase 4: Green

- [x] T014 The runnable line prints `1`, `npm run verify` and Knip are green.
