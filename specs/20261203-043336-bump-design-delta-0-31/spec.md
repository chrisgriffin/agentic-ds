# Spec: Bump design-delta to 0.31.0

## Overview

Move the engine from 0.29.0 to 0.31.0, which reads a token's tier from its folder by default: the tier-direction check runs on `primitives/` and `semantics/`, and an unused token in a `components/` folder would fail the gate.

## Functional requirements

- FR-001: `package.json` asks for `^0.31.0` and the lockfile resolves 0.31.0, with no other dependency moved.
- FR-002: The audit's findings are unchanged, and the generated hook and skills are current.
- FR-003: The docs name `^0.31.0`.

## Success criteria

- [ ] The installed engine fails the gate on an unused component token, held by a test. **Runnable:** `npx vitest run test-utils/contract-coverage.test.ts -t "an unused component token fails the gate" 2>&1 | grep -qw "1 passed"` exits 0 (exits 1 on `develop`, where the test does not exist yet; the work adds it).
- [ ] `npm run verify` is green and the audit's findings are unchanged from 0.29.0.
- [ ] `README.md` and `docs/architecture.md` name `^0.31.0`.

## Out of scope

- The component tier itself, and the severity of unused semantic tokens: each has its own issue.
