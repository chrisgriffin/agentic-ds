# Plan: docs/architecture.md describes specs/ once

## Technical context

- `docs/architecture.md` § Everything else in the repo: drop the template-only "behind each build" bullet and the `<!-- init -->` marker at the end of the `docs/` bullet that opened it, and reword the remaining `specs/` bullet to say a folder exists while its change is in flight and is retired after it ships. Its init-marked clause still says init removes the template's.

## Surfaces touched

- `docs/architecture.md`.
- `cost` — none: no workflow, trigger, job name or ruleset change.
