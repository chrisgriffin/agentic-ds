# Spec: docs/releasing.md names the secrets the Evaluator gate stub passes

**Issue**: [#180](https://github.com/chrisgriffin/agentic-ds/issues/180)

## Overview

`docs/releasing.md` § Setting up on GitHub tells the owner of a `--fleet` copy to set `OPS_GH_TOKEN` for the Evaluator gate and says the gate's `TARGET_TOKEN` is the `RELEASE_PR_TOKEN`. Since #169 and #175, `evaluator-gate.yml` passes `EVALUATOR_FIRE_TOKEN`, `AUTOFIX_FIRE_TOKEN`, `LOOP_APP_ID` and `LOOP_APP_PRIVATE_KEY`, and neither `OPS_GH_TOKEN` nor `TARGET_TOKEN`; only `claude-mention.yml` still passes `OPS_GH_TOKEN`.

## User scenarios

- The owner of a `--fleet` copy reads the page and sets exactly the secrets the two stubs pass.

## Functional requirements

- FR-001: The `--fleet` paragraph names the four secrets `evaluator-gate.yml` passes, and says the gate warns, has no token to read its script, and goes red on every PR when the App pair is not set.
- FR-002: It names `OPS_GH_TOKEN` only as the mention stub's secret.
- FR-003: It no longer mentions `TARGET_TOKEN`, and no longer ties `RELEASE_PR_TOKEN` to the gate.

## Success criteria

- [x] The page names the four secrets `evaluator-gate.yml` passes, and says the gate warns, has no token to read its script, and goes red on every PR when the App pair is not set.
- [x] The page names `OPS_GH_TOKEN` only as the mention stub's secret.
- [x] The page no longer mentions `TARGET_TOKEN`, and no longer ties `RELEASE_PR_TOKEN` to the gate.
- [x] **Runnable:** `grep -c TARGET_TOKEN docs/releasing.md` prints `0` (today it prints `1`), and `grep -c LOOP_APP_PRIVATE_KEY docs/releasing.md` prints `1` or more (today `0`).

## Out of scope

- Any change to the stubs or the secrets they pass.
