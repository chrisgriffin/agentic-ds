# Plan: Bump design-delta to 0.31.0

## Technical context

`npx npm@10 install design-delta@^0.31.0`, then `npx design-delta dock`. No config changes: the default tier names match the folders. The test copies the project to a temp folder, as `contract-coverage.test.ts` already does, and adds a token file under `components/` there.

## Surfaces touched

- `package.json`, `package-lock.json` — the version
- `README.md`, `docs/architecture.md` — the range they name
- `test-utils/contract-coverage.test.ts`, `docs/testing.md` — the new test and its entry
- published surface: a created system installs 0.31.0; no file it gets changes shape
