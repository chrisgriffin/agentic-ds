# Tasks

## Phase 1: Gate

- [x] T001 `.c8rc.json` and the `test` script: c8 over `cli/`, `scripts/`, `tokens/scripts/`, `all`, 100% on four metrics.
- [x] T002 `vite.config.ts`: v8 coverage over `components/` and `test-utils/`, 100% on four metrics.
- [x] T003 `test-utils/coverage-gate.test.ts` pins both, and refuses an ignore comment.

## Phase 2: Cover

- [x] T004 `test-utils/axe.ts` to 100% (`test-utils/axe.test.ts`).
- [ ] T005 `scripts/init.mjs` to 100%.
- [ ] T006 `scripts/mcp.mjs` to 100% from `scripts/*.test.mjs`.
- [ ] T007 `scripts/update-skills.mjs` and `scripts/scaffold-component.mjs` to 100% from `scripts/*.test.mjs`.
- [ ] T008 `cli/create.mjs`, `cli/demo.mjs`, `cli/ui.mjs` and `tokens/scripts/` to 100%, `tokens/scripts/` from its own tests.

## Phase 3: Green

- [ ] T009 `docs/testing.md` states the bar and names the new tests.
- [ ] T010 The runnable line prints 100% on both halves; a copy's own `npm test` passes; `npm run verify` and Knip pass.
