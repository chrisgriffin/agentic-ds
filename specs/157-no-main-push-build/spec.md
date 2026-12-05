# Spec: the build check stops running again on a push to main

Issue: chrisgriffin/agentic-ds#157

A merge to `main` ran the whole build again, on the tree the release PR's own run already passed.

## Functional requirements

- **FR-1** The build check keeps its pull request trigger and drops the push to `main` trigger.
- **FR-2** A test fails if a push trigger comes back.

## Success criteria

- [x] `.github/workflows/build-check.yml` no longer runs on a push to `main`, and still runs on every pull request.
- [x] **Runnable:** `node --test scripts/build-triggers.test.mjs` passes, and fails if a push trigger comes back.
