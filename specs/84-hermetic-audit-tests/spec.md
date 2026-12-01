# Spec: the init-manifest audit tests own their fixtures

**Issue**: [#84](https://github.com/chrisgriffin/agentic-ds/issues/84)

## Overview

`cli/init-manifest.test.mjs` has two tests that reach outside what they own. The template's audit runs `design-delta audit` in the checkout itself, so it reads the checkout's `tokens/css`, which another test file can rebuild meanwhile. The copy's audit plants a `node_modules` link and removes `tokens/css` in the `copy` every test of the file shares, so the `#79` walk over `copy` passes only because it is defined first.

## User scenarios

- A maintainer reorders the tests in `cli/init-manifest.test.mjs`, or runs the suite while another test file rebuilds `tokens/css`, and every test still passes.

## Functional requirements

- FR-001: the template's audit runs in its own temporary copy of the template, made without the checkout's `tokens/css`, and builds that copy's tokens itself; it reads nothing of the checkout's but the installed engine.
- FR-002: the init'd copy's audit runs in its own copy of `copy`; the `node_modules` link and the `tokens/css` removal land there, never in `copy`.
- FR-003: a test fails if any test of the file changed `copy` after `before()` built it.

## Success criteria

- [x] The audit tests read only files they own: a temporary copy, not the checkout's `tokens/css`.
- [x] No test leaves anything in a copy another test reads.
- [x] **Runnable:** `node --test cli/init-manifest.test.mjs 2>&1 | grep -ciE '^ok .*(any order|not mutated|hermetic)'` prints `1` or more (prints `0` on `develop` today). The work adds that test — a guard that the file's tests pass in any order, or that the shared `copy` is unmutated after `before()` — to `cli/init-manifest.test.mjs`.

## Out of scope

- `scripts/init.mjs` and the design-delta engine; other test files.
