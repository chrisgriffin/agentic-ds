# Plan: the Knip version lives in one place, and doctor names its coupling

## Technical context

- CLAUDE.md is 7404 of its 7500-byte budget, so a couplings-table row (about 184 bytes) does not fit; the `ds doctor` row Done means allows does, and checks something.
- `scripts/doctor.mjs` `CHECKS`: a new row, "Knip's version is named only in `scripts/check.mjs`, at the pin in chrisgriffin/workflows' `_reusable-node-ci.yml`". It reads `docs/**/*.md`, `README.md` and `CLAUDE.md`, where present, for `knip@<digit>`.
- `scripts/check.test.mjs` names the version in one assertion; it matches any version instead, as its other two assertions do.
- `scripts/doctor.test.mjs`: `PASSES` gains the row, and a case breaks it with a doc that names a version.

## Edge cases

- `knip.json`'s `$schema` URL names `knip@6`, a major for the schema, not the gate's version, and is not a doc: not scanned.
- A doc may name Knip without a version: passes.

## Surfaces touched

- `scripts/doctor.mjs`, `scripts/doctor.test.mjs`, `scripts/check.test.mjs`, `docs/testing.md`, `docs/architecture.md`, `CLAUDE.md`.
- `cost` — none: no workflow, trigger or job change.
