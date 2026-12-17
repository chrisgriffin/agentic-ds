# Tasks: docs/releasing.md lists every file the create-agentic-ds package ships

## Phase 1: change

- [x] T001 Add `cli/ui.mjs` to the package file list in `docs/releasing.md`, between `cli/defaults.mjs` and `scripts/init.mjs`.

## Phase 2: surfaces

- [x] T002 `docs/releasing.md` — confirm its list matches `package.json`'s `files` entry for entry.
- [x] T003 `docs/architecture.md`, `docs/testing.md` — confirm both still name the same four files, no edit.
- [x] T004 `cli/pack.test.mjs` — correct the header comment to name the three files that ship beside the create command (`cli/defaults.mjs`, `cli/ui.mjs`, `scripts/init.mjs`).
