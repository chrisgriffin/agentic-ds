# Spec: /setup-system names each token it exempts, and asks before keeping them

**Issue**: [#116](https://github.com/chrisgriffin/agentic-ds/issues/116)

## Overview

When `/setup-system` removes an example component, step 6 keeps every semantic token only that example used as an `accepted` exemption in `design-delta.json`, which is about 24 tokens when both examples go. The owner is never asked whether to narrow the semantic layer instead, and step 8's summary gives one line for the change, so the owner cannot see which tokens were kept.

## User scenarios

- An owner drops the `button` example. Before anything is deleted, the skill asks whether to keep the tokens only `button` used as exemptions or to narrow the semantic layer by deleting them.
- At the end, the owner reads the summary and sees each token step 6 exempted (or deleted), by id, and can drop any later.

## Functional requirements

- FR-001: step 2's example question, when the owner drops an example, also asks whether to keep the tokens only it used as `accepted` exemptions or to narrow the semantic layer by deleting them.
- FR-002: step 6 follows that answer, and keeps a list of each token it exempted or deleted.
- FR-003: step 8's summary names each token step 6 exempted or deleted, one per line.

## Success criteria

- [ ] Step 8's summary names each token step 6 exempted. **Runnable:** `awk '/^## 8\. Finish/,0' .claude/skills/setup-system/SKILL.md | grep -ci exempt` prints 1 or more (prints 0 and exits 1 on `develop`).
- [ ] When the owner removes an example, the skill asks whether to keep its tokens as exemptions or narrow the semantic layer before step 6 runs.

## Out of scope

- The design-delta engine, `scripts/init.mjs`, and which tokens the template ships.
