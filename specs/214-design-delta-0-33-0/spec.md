# Spec: The template and every project made from it run on design-delta 0.33.0

## Overview

Move the design-delta engine from 0.32.1 to 0.33.0, regenerate the edit hook `dock` writes, and read the new findings against the old ones. The committed empty hook baseline stays.

## Requirements

- FR-001: `package.json` declares `^0.33.0` and the lock file, written by npm 10, resolves 0.33.0.
- FR-002: the files `design-delta dock` writes match 0.33.0, formatted with Prettier.
- FR-003: `.design-delta/hook-baseline.json` stays committed as `[]`. The new `hook.missingBaseline` setting is not used, because the file already does its job.

## Success criteria

1. [ ] **Runnable:** `npx design-delta --version | grep -qx 0.33.0 && npm run drift:verify` exits 0. It exits 1 on `develop`, which has 0.32.1.
2. [ ] The PR says which findings and score moved from 0.32.1 (0 errors, 27 warnings, 0 review, 96) and why. No exemption, baseline entry, severity or gate flag changed.
3. [ ] The files `design-delta dock` writes match 0.33.0, and the edit hook still blocks and names drift from the project root and from a subfolder in a fresh checkout.
4. [ ] A project made by the create command has 0.33.0 and the empty baseline, and passes its own gate. No doc or template file names 0.32.1 as current.
5. [ ] #140, #141, #142, #143, #144 and #150 each carry a comment saying whether they still reproduce on 0.33.0.

## Out of scope

- Fixes for #140, #141, #142, #143, #144 and #150.
- A `rendered` block: reading the built page needs a browser in the gate.
- A design snapshot: this repo has no `design` block and commits none.
