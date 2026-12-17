# Plan: a fresh install reports no high or critical npm advisory

## Technical context

- `npm audit fix`, without `--force`, clears all five inside the ranges `package.json` already allows: `cross-spawn` 7.0.6 → 7.1.2, `ws` 8.22.1 → 8.23.1, `@figma/code-connect` 2.1.0 → 2.1.1, which moves its pinned `zod` 3.25.76 → 4.6.7 and `zod-validation-error` 3.5.4 → 4.0.2. No `package.json` change and no override.
- `cli/lockfile.test.mjs`, #43's precedent, gains a table of the five advisory ranges and one test that no lock entry for those packages resolves inside one. Offline, so the gate does not depend on the registry.

## Surfaces touched

- `package-lock.json` — the five bumps above; systems made from the template start from it (`scripts/init.mjs`).
- `cli/lockfile.test.mjs` — the `#133` test.
- `docs/testing.md` — the `cli/lockfile.test.mjs` bullet names the `#133` check.
- `cost` — none: no workflow, trigger, job name or ruleset change.
