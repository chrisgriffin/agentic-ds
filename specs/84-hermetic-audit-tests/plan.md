# Plan: the init-manifest audit tests own their fixtures

## Technical context

- `cli/init-manifest.test.mjs` only. Node's `node:test`, `node:fs` and `node:crypto`; no new dependency.
- A helper `own(from, name)` copies a tree into the file's temp `dir` (the `SKIP` filter, plus no `tokens/css`) and links the checkout's `node_modules` into it, so `audit()` can resolve the engine. `audit()` still runs the binary from `ROOT/node_modules/.bin`: a read of an installed tool, not a fixture.
- Both `#35` tests become one shape: own a copy, audit it with no `tokens/css`, build its tokens, audit again. The template's copy comes from `ROOT`, the init'd one from `copy`.
- `before()` ends by recording a fingerprint of `copy` (every path, by `lstat` type, with a hash of each file's content and each link's target); the file's last test, `the shared copy is not mutated by any test (#84)`, fingerprints it again and compares.

## Surfaces touched

- `cli/init-manifest.test.mjs` — the two `#35` tests on owned copies, the fingerprint, and the `#84` test.
- `docs/testing.md` — the `cli/init-manifest.test.mjs` bullet says each audit runs on its own copy and names the `#84` check.
- `cost` — none: no workflow, trigger, job name or ruleset change.
