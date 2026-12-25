# Spec: The template and every project made from it run on design-delta 0.32.0

## Overview

Move the design-delta engine from 0.31.0 to 0.32.0. The new version fails a project that names a design tool but has nothing to compare it with, which is this template's own config, so the `design` block leaves `design-delta.json` until a Figma file exists. `--figma-file` stops writing that block and prints it instead, with the key filled in and the commands to run.

## Requirements

- FR-001: `package.json` declares `^0.32.0` and the lock file, written by npm 10, resolves 0.32.0.
- FR-002: `design-delta.json` has no `design` block. No exemption, severity or gate flag changes.
- FR-003: `--figma-file <key>` writes the key into every Code Connect stub and the README, and never into `design-delta.json`.
- FR-004: with a key, the next steps of both the create command and the init script print the block and the four commands, before the `/setup-system` step.
- FR-005: the README holds the same block and commands, in a section a created project keeps.
- FR-006: the files `design-delta dock` writes match 0.32.0, and the hook's machine-local baseline is ignored by git.

## Success criteria

1. [ ] **Runnable:** `npx design-delta --version | grep -qx 0.32.0 && npm run drift:verify` exits 0. It exits 1 on `develop`, which has 0.31.0.
2. [ ] The drift findings are the same as on 0.31.0 (0 errors, 27 warnings, 0 review, health score 96), and no exemption, severity or gate flag changed.
3. [ ] A project made with `--figma-file <key>` and one made without it both pass their own gate as created, on 0.32.0.
4. [ ] With `--figma-file <key>`, the next steps print the `design` block with that key and the `gather` and `ingest` commands. The README says the same. A test holds the printed block to a config design-delta accepts.
5. [ ] The generated hook, skills and `AGENTS.md` are what 0.32.0's `design-delta dock` writes, and no doc names an older version as the current one.

## Out of scope

- Fixes for #140, #141, #142, #143, #144 and #150.
- The wording of verify's advice when no file is named: chrisgriffin/design-delta#227.
