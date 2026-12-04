# Spec: docs/releasing.md lists every file the create-agentic-ds package ships

## Overview

`docs/releasing.md` names the files in the published `create-agentic-ds` package and leaves out `cli/ui.mjs`, which `package.json`'s `files`, `cli/pack.test.mjs`, `docs/architecture.md` and `docs/testing.md` all include. The release doc is what someone reads to learn what they install, so its list must match the package.

## User scenarios

- Someone about to run `npm create agentic-ds` reads `docs/releasing.md` to see what the package holds, and finds all four files `package.json`'s `files` names.

## Functional requirements

- FR-1: The file list in `docs/releasing.md` names `cli/create.mjs`, `cli/defaults.mjs`, `cli/ui.mjs` and `scripts/init.mjs`, the four entries of `package.json`'s `files`, and nothing else.
- FR-2: No other text in `docs/releasing.md` changes; the paragraph on a copy made without `--fleet` stays as it is (#108's Context).

## Success criteria

- [ ] **Runnable:** `grep -c "cli/ui.mjs" docs/releasing.md` prints `1`. It prints `0` on `develop` today.
- [ ] The file list in `docs/releasing.md` matches `package.json`'s `files` entry for entry.
