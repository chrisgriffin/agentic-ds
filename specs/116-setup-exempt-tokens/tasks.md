# Tasks

## Phase 1: Red

- [x] T001 On `develop`, the runnable line prints `0` and exits 1.
- [x] T002 `cli/setup-skill.test.mjs`: add the `#116` test; it fails on the current skill.

## Phase 2: Build

- [x] T003 `.claude/skills/setup-system/SKILL.md` step 6: keep the list of tokens exempted.
- [x] T004 `.claude/skills/setup-system/SKILL.md` step 8: name each token step 6 exempted.

## Phase 3: Green

- [x] T005 The runnable line prints `1` or more, the `#116` test passes, and `npm run verify` and Knip are green.

## Phase 4: Surfaces

- [x] T006 `docs/testing.md`: the `cli/setup-skill.test.mjs` bullet names the `#116` check.

## Phase 5: Owner feedback

- [x] T007 Drop the keep-or-narrow question and the delete-by-default step 6 (`f7debba`, `aa280ef`, `257d271`): semantic tokens do not depend on components, so step 6 keeps exempting them. `README.md`, `docs/architecture.md` and `tokens/scripts/tokens.test.mjs` go back to `develop`'s text.
