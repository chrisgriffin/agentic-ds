# Spec: no copied code

**Issue**: [#189](https://github.com/chrisgriffin/agentic-ds/issues/189)

## Overview

jscpd 5.4.3, at threshold 0, finds 11 copied blocks on `develop`, all in test files: `cli/create-branch`, `cli/create-in-place`, `cli/create`, `cli/demo`, `cli/ui`, `scripts/mcp` and `scripts/update-skills` `.test.mjs`. The gate's copied-code check fails only a copy a pull request adds, so these stay until they are removed.

## User scenarios

- A maintainer runs jscpd over the repo and it finds no copy.
- A maintainer changes how the `cli/` tests make a temp folder or stand in for git, and changes it in one place.

## Functional requirements

- FR-001: what more than one `cli/` test file copies (the checkout's root, a temp folder per test, git under a fixed author, a stand-in git on `PATH`) lives in one module per job, `cli/test-folders.mjs` and `cli/test-git.mjs`, which those files import.
- FR-002: a copy within one test file becomes a helper or constant in that file.
- FR-003: every test still runs and asserts what it did; none is deleted or weakened.

## Success criteria

- [x] No block of code in the repo is a copy of another: the command below finds none.
- [x] Each copy becomes one shared piece that both places use, never a catch-all file.
- [x] No test is deleted or weakened to remove a copy.
- [x] **Runnable:** `npx --yes jscpd@5.4.3 --silent --threshold 0 $(git ls-files '*.js' '*.mjs' '*.cjs' '*.jsx' '*.ts' '*.tsx' '*.css' '*.scss' '*.sh' '*.zsh' '*.py' ':!specs' ':!.specify' ':!**/fixtures/**' ':!**/__snapshots__/**' ':!public' ':!**/public/**' ':!*.d.ts' ':!*.min.*')` exits 0 (exits 1 today).

## Constraints

- No jscpd ignore marker and no `.jscpd.json` hides a copy.
- Behavior does not change.

## Out of scope

- The code under test; the gate's copied-code check.
