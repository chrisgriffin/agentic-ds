# Tasks

## Phase 1: Red

- [x] T001 On `develop`, the runnable line prints `0`.

## Phase 2: Build

- [x] T002 `cli/init-manifest.test.mjs`: fingerprint `copy` at the end of `before()`, and add the last test, `the shared copy is not mutated by any test (#84)`.
- [x] T003 `cli/init-manifest.test.mjs`: the `own()` helper; the template's `#35` audit on its own copy of the template, with and without its built `tokens/css`.
- [x] T004 `cli/init-manifest.test.mjs`: the init'd copy's `#35` audit on its own copy of `copy`.

## Phase 3: Green

- [x] T005 The runnable line prints `1` or more, the file passes with the `#35` tests moved first, and `npm run verify` and Knip are green.

## Phase 4: Surfaces

- [x] T006 `docs/testing.md`: the `cli/init-manifest.test.mjs` bullet says each audit runs on its own copy and names the `#84` check.
