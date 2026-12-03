# Spec: ADR-004 and the README describe the token checks as they stand without an exemption list

**Issue**: [#127](https://github.com/chrisgriffin/agentic-ds/issues/127)

## Overview

Two docs still describe the token checks as they were before #119 removed the exemption list, and before #126 moved the template to design-delta 0.31.0. ADR-004's Consequences justify the repo's component-token check by an exemption list the template no longer keeps, and say the engine has no such check, when 0.31.0's `tokens/component-token-unreferenced` now reports an unused component token at `error`. README § Tokens says the engine only warns on an unused token, and its last bullet opens "It ignores" with no clear subject.

## User scenarios

- A reader of ADR-004 learns why the repo keeps its own component-token check now that the engine has a rule for the same thing, and what would make that worth revisiting.
- A reader of README § Tokens learns that `npm run drift:verify` also fails on an unused component token, and which rule ignores the primitive tier.

## Functional requirements

- FR-001: ADR-004 records that design-delta 0.31.0's `tokens/component-token-unreferenced` reports an unused component token at `error`, so `npm run drift:verify` fails on one too, and keeps both checks with a reason that holds on `develop`.
- FR-002: ADR-004 names no exemption list.
- FR-003: README § Tokens no longer says the engine only warns on an unused component token.
- FR-004: README § Tokens' bullet about the primitive tier names `tokens/token-unreferenced` as the rule that ignores `tokens/json/primitives/*`.

## Success criteria

- [ ] ADR-004 gives reasons for the component-token check that hold on `develop`, including how it relates to design-delta's `tokens/component-token-unreferenced` rule, and names no exemption list.
- [ ] README § Tokens says which rule ignores `tokens/json/primitives/*`, by name.
- [ ] **Runnable:** `grep -c "exemptions" docs/adr/ADR-004-component-tokens.md` prints `0` (prints `1` on `develop`).

## Out of scope

- Any change to `design-delta.json`, the tests, or the token build.
