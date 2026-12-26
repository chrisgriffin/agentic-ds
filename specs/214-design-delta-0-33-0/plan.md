# Plan

## Design

- Only the engine range, the lock file, the generated hook and the docs that name the version change.
- The hook tests in `test-utils/contract-coverage.test.ts` already run the committed hook as `.claude/settings.json` wires it, so they hold the regenerated one.

## Edge cases

- The new hook reads `design-delta.json` only when no baseline exists; here one always does, so its behavior is unchanged. Test: `test-utils/contract-coverage.test.ts`.
- Another npm can drop an entry CI needs from the lock file (#44), so npm 10 writes it.

## Surfaces touched

- `README.md`: the engine range
- `docs/architecture.md`: the engine range
