# Spec: docs/releasing.md says a copy made without --fleet gets a release PR, with a warning, not a failed run

**Issue**: [#121](https://github.com/chrisgriffin/agentic-ds/issues/121)

## Overview

`docs/releasing.md` § Setting up on GitHub ends by saying a copy made without `--fleet` has a Release PR that fails on every push to `develop` and never opens a `release/next` PR, because the shared workflow's conflict-sweep step fails when `OPS_GH_TOKEN` is unset. Since chrisgriffin/workflows#69 that step warns and goes on, so the release PR opens. The paragraph tells a new copy's owner their release flow is broken when it is not.

## User scenarios

- The owner of a copy made without `--fleet` reads `docs/releasing.md` and learns that the release PR opens, and that the run's warning about the conflict sweep is expected.
- The owner of a `--fleet` copy still reads that it needs the `OPS_GH_TOKEN` repository secret.

## Functional requirements

- FR-001: The last paragraph of § Setting up on GitHub no longer says a copy made without `--fleet` gets a failing Release PR or no `release/next` PR.
- FR-002: It says what such a copy sees instead: the release PR opens, and the run carries a warning that the conflict sweep was not started.
- FR-003: It still says a `--fleet` copy needs the `OPS_GH_TOKEN` repository secret.

## Success criteria

- [ ] `docs/releasing.md` no longer says a copy made without `--fleet` gets a failing Release PR or no `release/next` PR.
- [ ] The doc says what such a copy does see: the release PR opens, and the run carries a warning that the conflict sweep was not started.
- [ ] The doc still says a `--fleet` copy needs the `OPS_GH_TOKEN` repository secret.
- [ ] **Runnable:** `grep -c "fails on every push" docs/releasing.md` prints `0` (prints `1` on `develop` until this lands).

## Out of scope

- Any change to `release-pr.yml` or the shared release workflow.
