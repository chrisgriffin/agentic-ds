# Spec: Narrow CODEOWNERS to the paths that wait for the owner

Issue: #161

## Overview

Every pull request here waits for the owner because `.github/CODEOWNERS` gives him every path. The operator's merge lane now reads this file to decide what waits for the owner, so it should name only the paths where a change is his call: this file and the workflow that runs the review gate, and the token values under `tokens/json/`, which every copy of the template starts from. Everything else, docs and tests included, can merge once it passes review and checks.

## Success criteria

The issue's `Done means` (#161), verbatim:

- [x] `.github/CODEOWNERS` has no `*` rule and gives `@chrisgriffin` only `/.github/CODEOWNERS`, `/.github/workflows/evaluator-gate.yml` and `/tokens/json/`.
- [x] A test fails when `.github/CODEOWNERS` gains a `*` rule, a rule without `@chrisgriffin` or a path that does not exist, or stops listing itself.
- [x] `npm run verify` and `npx --yes knip@6.46.1` pass.
- [x] **Runnable:** `test -f .github/CODEOWNERS && ! grep -qE '^[*] ' .github/CODEOWNERS` exits 0 (it exits 1 on `develop`, where the `*` rule is still there).

## Out of scope

- How the merge lane reads this file: that lives with the operator, not in this repo.
- Any path the success criteria do not name.
