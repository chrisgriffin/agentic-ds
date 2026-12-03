# Tasks

## Phase 1: Red

- [x] T001 The runnable line prints `0` and exits 1 on `develop`.

## Phase 2: Build

- [x] T002 `cli/agent-skills.test.mjs`: `${name}: no init marker of any kind` for every shipped skill, on a pattern covering `init` and every `init:<kind>`, opening and closing.
- [x] T003 `cli/agent-skills.test.mjs`: a test that the pattern matches every marker `scripts/init.mjs` names.
- [x] T004 `cli/agent-skills.test.mjs`: drop `<!-- init -->` from "init leaves it whole".
- [x] T005 The new test fails on a kept skill given an `<!-- init:fleet -->` block (checked by hand, then reverted).

## Phase 3: Green

- [x] T006 The runnable line prints `1` or more, and `npm run verify` and knip are green.

## Phase 4: Surfaces

- [x] T007 `cli/agent-skills.test.mjs` and `docs/testing.md`'s entry for it — the only files changed besides this folder.
- [x] T008 `cost` — none.
