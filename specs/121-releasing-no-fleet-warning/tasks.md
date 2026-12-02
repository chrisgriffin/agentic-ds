# Tasks

## Phase 1: Red

- [x] T001 `grep -c "fails on every push" docs/releasing.md` prints `1` on `develop`.

## Phase 2: Build

- [ ] T002 `docs/releasing.md`: the last paragraph of § Setting up on GitHub says a copy without `--fleet` gets its release PR with a warning that the conflict sweep was not started, and still says a `--fleet` copy needs `OPS_GH_TOKEN`.

## Phase 3: Green

- [ ] T003 The runnable line prints `0`, and `npm run verify` and knip are green.

## Phase 4: Surfaces

- [ ] T004 `docs/releasing.md` — the stale paragraph rewritten; no other copy of the claim in the repo.
- [ ] T005 `cost` — none.
