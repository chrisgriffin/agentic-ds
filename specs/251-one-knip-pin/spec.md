# Spec: the Knip version lives in one place, and doctor names its coupling

**Issue**: [#251](https://github.com/chrisgriffin/agentic-ds/issues/251)

## Overview

`build / ci` runs the Knip version chrisgriffin/workflows' `_reusable-node-ci.yml` pins. `scripts/check.mjs` restates it for `npm run ds check`, and `docs/testing.md` and `docs/architecture.md` restate it again. Nothing names the coupling to the shared workflow, so a bump there leaves `ds check` green on the old Knip while CI runs the new one.

## User scenarios

- A maintainer bumping Knip changes one line, `KNIP` in `scripts/check.mjs`, and the docs stay right.
- `npm run ds doctor` names the coupling, and finds a doc that restates the version.

## Functional requirements

- FR-001: `docs/testing.md` and `docs/architecture.md` point at `scripts/check.mjs` for the Knip version instead of naming it.
- FR-002: `npm run ds doctor` gets a check that passes as a line naming `scripts/check.mjs` and the shared workflow's pin, and fails on a doc (`docs/**/*.md`, `README.md`, `CLAUDE.md`) that names a Knip version, with the fix.
- FR-003: CLAUDE.md's doctor sentence names the new row.

## Success criteria

- [x] `scripts/check.mjs` is the one place in this repo that names the Knip version, and the two docs point at it instead of restating it.
- [x] CLAUDE.md's couplings table, or a `ds doctor` row, names the coupling between `scripts/check.mjs` and the shared workflow's Knip pin.
- [x] **Runnable:** `grep -c 'knip@6' docs/testing.md docs/architecture.md` prints `docs/testing.md:0` and `docs/architecture.md:0` (it prints `1` for each today).

## Out of scope

- Reading the shared workflow's pin from the network: doctor runs offline.
