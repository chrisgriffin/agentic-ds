# Plan: link to the project's page

## Technical context

- `README.md`: the line goes in the intro's `<!-- init -->` passage, which init already strips from a copy.
- `package.json`: the three fields. `scripts/init.mjs` deletes them where it deletes `files`.
- `cli/pack.test.mjs` holds the template's fields; `cli/init-manifest.test.mjs` holds that neither copy has them or names the site.

## Surfaces touched

- `README.md`, `package.json`, `scripts/init.mjs`, the two tests, `docs/architecture.md` and `docs/testing.md`, which describe them.
- `cost` — none: no workflow, trigger, job name or ruleset change.
