# Spec: The copied-code check runs once per pull request, in the build job alone

**Issue**: [#190](https://github.com/chrisgriffin/agentic-ds/issues/190)

## Overview

`init-check.yml` and `storybook-check.yml` each call the shared Node CI body beside the `build` job, and the body's copied-code check ([chrisgriffin/workflows#170](https://github.com/chrisgriffin/workflows/pull/170)) is on by default. On a pull request the check runs in three jobs, so the scan repeats and one copy is reported more than once.

## User scenarios

- A pull request adds a copied block: `build / ci` reports it once, and `init / ci` and `storybook / ci` do not scan.

## Functional requirements

- FR-001: the `init` and `storybook` jobs pass `jscpd: false` to `_reusable-node-ci.yml`; `build` passes nothing and keeps the default.
- FR-002: `cli/github-setup.test.mjs` fails when a pull-request job other than `build` runs the check, or `build` turns it off.

## Success criteria

- [x] On a pull request, the copied-code check runs in the `build` job and in no other.
- [x] No job or check name changes.
- [x] **Runnable:** `cat .github/workflows/init-check.yml .github/workflows/storybook-check.yml | grep -c 'jscpd: false'` prints 2 (prints 0 and exits 1 today).
- [x] `npm run verify` and `npx --yes knip@6.46.1` pass

## Out of scope

- The check itself, in chrisgriffin/workflows.
