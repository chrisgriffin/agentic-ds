# Spec: a fresh install reports no high or critical npm advisory

**Issue**: [#133](https://github.com/chrisgriffin/agentic-ds/issues/133)

## Overview

A clean install of the template reports 5 advisories (4 high, 1 critical): `cross-spawn` 7.0.6 (critical, through `eslint`), `ws`, `zod`, `zod-validation-error` and `@figma/code-connect` (high). All are dev dependencies, and a system the create command makes starts from this lock file, so it inherits them.

## User scenarios

- A new owner runs `npm ci` on the template, or on a system made from it, and `npm audit` reports no high or critical advisory.

## Functional requirements

- FR-001: `package-lock.json` resolves `cross-spawn`, `ws`, `zod`, `zod-validation-error` and `@figma/code-connect` to versions outside every advisory range `npm audit` reports on `develop`.
- FR-002: a test fails if the lock file resolves any of those packages back inside one of those ranges.

## Success criteria

- [x] A clean install of the template reports no high or critical advisory.
- [x] `npm run verify` and `npm run build-storybook` still pass.
- [x] **Runnable:** `npm ci && npm audit --audit-level=high` exits 0 (it exits 1 on `develop` today).

## Out of scope

- Moderate and low advisories; production dependencies (`npm audit --omit=dev` already reports 0); Dependabot settings.
