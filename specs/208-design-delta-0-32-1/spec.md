# Spec: The template and every project made from it run on design-delta 0.32.1, with its fixed edit hook

## Overview

Move the design-delta engine from 0.32.0 to 0.32.1. Its edit hook can now record its baseline before the first edit, so this repo no longer needs the empty baseline file it committed as a stopgap. The hook is wired before and after each edit, here and in every project made from the template.

## Requirements

- FR-001: `package.json` declares `^0.32.1` and the lock file, written by npm 10, resolves 0.32.1.
- FR-002: the files `design-delta dock` writes match 0.32.1, formatted with Prettier.
- FR-003: `.claude/settings.json` runs the hook before an edit with `--before-edit` and after it without, and finds the hook from any folder in the project.
- FR-004: git ignores the hook's baseline and the temporary file it is written through, and tracks neither.

## Success criteria

1. [ ] **Runnable:** `npx design-delta --version | grep -qx 0.32.1 && npm run drift:verify` exits 0. It exits 1 on `develop`, which has 0.32.0.
2. [ ] The drift findings and health score are the same as on 0.32.0 (0 errors, 27 warnings, 0 review, 96), or the PR says what moved and why. No exemption, severity or gate flag changed.
3. [ ] In a fresh checkout with no hook baseline, run as `.claude/settings.json` wires the hook: the first bad edit is blocked and named, from the project root and from a subfolder, and a clean first edit passes. A test holds all three.
4. [ ] The baseline the hook writes at run time never shows in `git status`.
5. [ ] A project made by the create command has 0.32.1 and both hook entries, passes its own gate, and has its first bad edit blocked. No doc or template file names 0.32.0 as current.

## Out of scope

- Fixes for #140, #141, #142, #143, #144 and #150.
