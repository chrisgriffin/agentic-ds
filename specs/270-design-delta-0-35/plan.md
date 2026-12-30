# Plan

1. `design-delta` to `^0.35.0`, the lockfile written by npm 10, as CI's Node 22 has it.
2. `design-delta dock` rewrites the files it generates.
3. The findings by rule and the health score, from `design-delta audit --json` on each version.

## Design

No new file and no new code.

## Edge cases

| Case | Behavior | Test |
| --- | --- | --- |
| The generated hook is behind the installed version | `dock`, then Prettier, leaves a diff | run by hand before the commit |
| A new finding at `error` | The gate fails, and it is fixed at its cause | `npm run drift:verify` |

## Surfaces touched

- `README.md` and `docs/architecture.md` repeat the version number; they drop it.
