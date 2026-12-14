# Plan: Cover every statement, branch, function and line, and fail npm test below 100%

## Technical context

- Node half: c8 (build rung 6), configured by `.c8rc.json`. Node's own `--experimental-test-coverage` cannot count a module no test loads, so it cannot meet FR-001; c8 reads the same V8 coverage, follows every subprocess a test spawns through `NODE_V8_COVERAGE`, and counts unloaded files with `all`. The `test` script becomes `c8 node --test …`, which keeps the ` cli/*.test.mjs` substring init removes from a copy's script.
- Vitest half: `@vitest/coverage-v8` at Vitest's own version, `coverage` in `vite.config.ts` with `enabled: true`, so a bare `npx vitest run` and `npm test` enforce the same bar.
- Reports go to the gitignored `coverage/node` and `coverage/vitest`: `text-summary` for the log, `json-summary` for per-file gaps.
- `test-utils/coverage-gate.test.ts` pins both configs and the `test` script, and refuses an ignore comment.
- `scripts/init.mjs` mutates the checkout it sits in, so its tests run it on temp copies, where coverage cannot see it. It exports `init(root, argv)` and runs it only as the main module; the tests run this checkout's module against a temp copy in a child process, which c8 counts. Its output and exit codes are unchanged.
- Unreachable code is deleted and named on the PR's `Removed:` line; nothing is ignored.

## Surfaces touched

- `package.json`, `package-lock.json` — `c8` and `@vitest/coverage-v8` dev dependencies (installed with npm 10, #44); the `test` script.
- `.c8rc.json`, `vite.config.ts`, `.gitignore` — coverage collection and threshold.
- `test-utils/`, `cli/`, `scripts/`, `tokens/scripts/` — new and extended tests.
- `scripts/`, `cli/`, `tokens/scripts/` — the testable export of `scripts/init.mjs`, and deletions of unreachable code, each named in the PR.
- `docs/testing.md` — states the bar, the new tests and where the bar lives.
- `cost` — none: no workflow, trigger, job name or ruleset change; `build / ci` already runs `npm test`.
