# Tasks

## Phase 1: Red

- [x] T001 On `develop`, the runnable line prints `0` and exits 1.
- [x] T002 `cli/setup-skill.test.mjs`: add the `#116` test; it fails on the current skill.

## Phase 2: Build

- [x] T003 `.claude/skills/setup-system/SKILL.md` step 2: the narrowing question when an example is dropped.
- [x] T004 `.claude/skills/setup-system/SKILL.md` step 6: follow the answer and keep the list of tokens exempted or deleted.
- [x] T005 `.claude/skills/setup-system/SKILL.md` step 8: name each token step 6 exempted or deleted.

## Phase 3: Green

- [x] T006 The runnable line prints `1` or more, the `#116` test passes, and `npm run verify` and Knip are green.

## Phase 4: Surfaces

- [x] T007 `docs/testing.md`: the `cli/setup-skill.test.mjs` bullet names the `#116` check.
- [x] T008 `docs/architecture.md`: the setup-system paragraph names the tokens question.
- [x] T009 `README.md`: the `/setup-system` paragraph names the tokens question.
- [x] T010 `README.md` § Tokens: a removed component's tokens are exempted, or deleted once nothing else names them.
- [x] T011 `tokens/scripts/tokens.test.mjs`: counts derived from the semantic source; `cli/setup-skill.test.mjs` narrows a copy as step 6 says and checks the Storybook pages and scaffold still resolve.

## Phase 5: Owner feedback

- [x] T012 Drop step 2's keep-or-narrow question: step 6 always narrows, exempting only a token something outside the components still names; `README.md`, `docs/architecture.md`, `docs/testing.md`, the `#116` text test and this spec say the same.
