# Tasks

## Phase 1: Red

- [x] T001 On `develop`, `npm ci && npm audit --audit-level=high` exits 1 with 5 vulnerabilities (4 high, 1 critical).
- [x] T002 `cli/lockfile.test.mjs`: the `#133` test, failing on `develop`'s lock file with all five entries.

## Phase 2: Build

- [x] T003 `npm audit fix` (no `--force`): `package-lock.json` only.

## Phase 3: Green

- [x] T004 The runnable line exits 0; the `#133` test passes; `npm run verify`, Knip and `npm run build-storybook` are green.

## Phase 4: Surfaces

- [x] T005 `docs/testing.md`: the `cli/lockfile.test.mjs` bullet names the `#133` check.
