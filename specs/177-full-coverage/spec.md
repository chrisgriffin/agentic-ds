# Spec: Cover every statement, branch, function and line, and fail npm test below 100%

**Issue**: [#177](https://github.com/chrisgriffin/agentic-ds/issues/177)

## Overview

`npm test` is green but measures no coverage: its `node --test` half covers 77.60% of lines, 85.54% of branches and 83.11% of functions, `scripts/scaffold-component.mjs` is not counted at all, and its Vitest half collects nothing. This spec makes both halves collect coverage over every module, fail below 100% on any metric, and adds the tests (or deletes the unreachable code) that get there.

## User scenarios

- A maintainer adds a branch with no test: `npm test` fails, naming the metric that dropped.
- A maintainer adds a module no test imports: it counts as 0%, so the run fails.
- A system made from the template keeps the bar: its own `npm test` is at 100% on the code it keeps, with the tests it keeps.

## Functional requirements

- FR-001: the `node --test` half runs under c8, with `all`, over `cli/`, `scripts/` and `tokens/scripts/`, tests left out, so a module no test imports and a script a test runs as a subprocess both count.
- FR-002: the Vitest half collects v8 coverage over `components/` and `test-utils/`, leaving out tests, stories and Code Connect files, with every unimported file counted.
- FR-003: both halves fail below 100% statements, branches, functions and lines.
- FR-004: every uncovered path gets a test that pins today's behavior, or, when no input can reach it, is deleted.
- FR-005: no `istanbul`, `c8`, `v8` or `node:coverage` ignore comment, and no new `.skip(` or `.only(`.
- FR-006: the code a copy keeps (`scripts/` but `init.mjs`, and `tokens/scripts/`) reaches 100% from the tests a copy keeps (`scripts/*.test.mjs`, `tokens/scripts/*.test.mjs`), so `init / ci`'s verify of a copy passes.

## Success criteria

- [x] `npm test` reports 100% statements (Vitest), branches, functions and lines for both its `node --test` and its Vitest half.
- [x] `npm test` fails when any of those drops below 100% in either half.
- [x] A module under `cli/`, `scripts/`, `tokens/scripts/`, `components/` or `test-utils/` that no test imports counts toward coverage as 0%, not as absent; stories, Code Connect files and tests themselves are left out.
- [x] No `istanbul ignore`, `c8 ignore` or `node:coverage` ignore comment exists in the repo; code no test can reach is deleted instead.
- [x] **Runnable:** `npm test` prints `100%` on all four summary lines of each half and exits 0.

## Out of scope

- Behavior changes for anyone who runs the create command, the init script or a copy; the MCP timing flakes tracked in #151 and #163.
