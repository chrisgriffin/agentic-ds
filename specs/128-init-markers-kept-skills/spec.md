# Spec: the kept-skills test fails on any marker init strips, init:fleet included

**Issue**: [#128](https://github.com/chrisgriffin/agentic-ds/issues/128)

## Overview

`init` strips two kinds of marked passage from the Markdown in a copy: `<!-- init -->…<!-- /init -->` always, and `<!-- init:fleet -->…<!-- /init:fleet -->` in a copy made without `--fleet` (`scripts/init.mjs`). The test that keeps the kept agent skills safe from init (`cli/agent-skills.test.mjs`, "init leaves it whole") looks only for `<!-- init -->`. A kept skill wrapped in an `<!-- init:fleet -->` block would pass and then lose that text in every standalone copy, and `npm run update:skills` would bring the loss back on every update.

## User scenarios

- A contributor wraps part of a kept skill in `<!-- init:fleet -->`; the test fails and names the skill and the marker.
- The skills as they are on `develop` carry no marker; the test passes.
- A new marker kind added to init's strip list is caught without editing the test's list.

## Functional requirements

- FR-001: A test named "no init marker of any kind" fails for any shipped skill (the three kept ones and `setup-system`) that carries an init marker, opening or closing, of any kind: `init`, `init:fleet`, or any later `init:<kind>`.
- FR-002: A test checks that the marker pattern matches every marker `scripts/init.mjs` strips, so a marker init learns to strip cannot slip past it.
- FR-003: "init leaves it whole" no longer carries its own `<!-- init -->` entry; the new test is the one check for markers.

## Success criteria

- [ ] The test fails when a kept skill carries any marker init strips, `<!-- init:fleet -->` included, and still passes on the skills as they are on `develop`.
- [ ] **Runnable:** `bash -o pipefail -c 'node --test --test-reporter=tap --test-name-pattern="no init marker of any kind" cli/agent-skills.test.mjs 2>&1 | grep -c "^ *ok .*no init marker of any kind"'` prints `1` or more and exits 0 (prints `0` and exits 1 on `develop`: the work adds a test with that name).
- [ ] `npm run verify` passes.

## Out of scope

- Any change to `scripts/init.mjs` or to the skills themselves.
