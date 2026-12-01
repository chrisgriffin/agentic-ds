# Plan: docs/releasing.md lists every file the create-agentic-ds package ships

## Technical context

- `docs/releasing.md` line 52 lists three files; `package.json`'s `files` lists four. Add `cli/ui.mjs` to the sentence, in the same order `package.json` gives it.
- Docs only: no code, no test (`.agents/build.md` act path step 4, docs carve-out). The verify gate still runs.

## Surfaces touched

- `docs/releasing.md` — the package file list gains `cli/ui.mjs`.
- `docs/architecture.md`, `docs/testing.md` — none: both already name the four files.
- `cost` — none: no workflow, trigger, job name or ruleset change.
