# Tasks

## Phase 1: Red

- [x] T001 With the stubs changed and `publish.yml` gone, `cli/pack.test.mjs`, `cli/init-manifest.test.mjs` and `cli/agent-skills.test.mjs` fail on `develop`'s tests.

## Phase 2: Build

- [x] T002 `deploy-pages.yml` becomes a stub on `_reusable-deploy-pages.yml`.
- [x] T003 `publish.yml` goes; `create-github-release.yml` publishes to npmjs with `NPM_TOKEN` and provenance and takes a dispatch, inside `# init` markers.
- [x] T004 `scripts/init.mjs` strips `# init` passages from a copy's workflows and no longer removes `publish.yml`.
- [x] T005 `init-check.yml` and the four test files pin the new truth; the docs drop `publish.yml`.

## Phase 3: Green

- [x] T006 The runnable line passes, and `npm run verify` and Knip are green.
