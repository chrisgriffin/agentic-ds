# Plan: Pointers to `.agents/_conventions.md` name the laid docs that now hold its rules

## Technical context

- `CLAUDE.md`'s fleet pointer, the one hit: name `build.md`, `README.md` and `issue-filing.md`. It keeps "The fleet rules (spec, branch, commit, PR," and "laid as `.agents/`" on one line, which `cli/init-manifest.test.mjs`'s `POINTER` matches (#115), and its `<!-- init:fleet -->` markers.

## Surfaces touched

- `CLAUDE.md`.
- `cost` — none: no workflow, trigger, job name or ruleset change.
