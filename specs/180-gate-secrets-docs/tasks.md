# Tasks

## Phase 1: Red

- [x] T001 `grep -c TARGET_TOKEN docs/releasing.md` prints `1` and `grep -c LOOP_APP_PRIVATE_KEY docs/releasing.md` prints `0` on `develop`.

## Phase 2: Build

- [x] T002 `docs/releasing.md`: the `--fleet` paragraph names the gate's four secrets, the warning and red job without the App pair, and `OPS_GH_TOKEN` as the mention stub's only; the `TARGET_TOKEN` sentence is gone.

## Phase 3: Green

- [x] T003 The runnable line prints `0` and `1`, and `npm run verify` and Knip are green.
