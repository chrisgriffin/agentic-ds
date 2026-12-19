# Tasks

## Phase 1: Red

- [x] T001 On `develop`, the runnable line exits 1: 11 clones.

## Phase 2: Build

- [x] T002 `cli/test-folders.mjs` and `cli/test-git.mjs`; `cli/create-branch`, `create-in-place`, `create`, `demo` and `ui` `.test.mjs` import them in place of their copies.
- [x] T003 `cli/create-branch.test.mjs`: `startsOnMain`; `cli/demo.test.mjs`: `setsUp`.
- [x] T004 `scripts/mcp.test.mjs`: `HANDSHAKE`, `OWN_TOOLS`, `callRequest`.
- [x] T005 `scripts/update-skills.test.mjs`: `ACME_PKG`, `ACME_SKILL`, `arrivesAsAcme`.

## Phase 3: Green

- [x] T006 The runnable line exits 0; `npm run verify` (276 tests, the same count as `develop`, at 100% coverage) and Knip are green.

## Phase 4: Surfaces

- [x] T007 `docs/testing.md`: a bullet for the two shared modules.
