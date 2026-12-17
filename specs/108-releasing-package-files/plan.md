# Plan: docs/releasing.md lists every file the create-agentic-ds package ships

## Technical context

- `docs/releasing.md` line 52 lists three files; `package.json`'s `files` lists four. Add `cli/ui.mjs` to the sentence, in the same order `package.json` gives it.
- Docs and one comment: no behaviour changes, so no new test; the verify gate still runs. The one code edit is a comment in `cli/pack.test.mjs`, which `docs/releasing.md` names as the holder of the list.

## Surfaces touched

- `docs/releasing.md` — the package file list gains `cli/ui.mjs`.
- `cli/pack.test.mjs` — its header comment names every file the package ships beside the create command, not "the two scripts it runs".
- `docs/architecture.md`, `docs/testing.md` — none: both already name the four files.
- `cost` — none: no workflow, trigger, job name or ruleset change.
