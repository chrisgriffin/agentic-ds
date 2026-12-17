# Spec: /setup-system names each token it exempts when it removes an example

**Issue**: [#116](https://github.com/chrisgriffin/agentic-ds/issues/116)

## Overview

When `/setup-system` removes an example component, step 6 keeps every semantic token only that example used as an `accepted` exemption in `design-delta.json`, which is about 24 tokens when both examples go. Step 8's summary gives one line for the change, so the owner cannot see which tokens were kept.

The issue also asked for a question: keep those tokens as exemptions, or narrow the semantic layer. On the PR the owner ruled that out: semantic tokens do not depend on components, so removing a component never removes them. Making component-level tokens an option is a separate change, outside this spec.

## User scenarios

- An owner drops the `button` example. Step 6 keeps the semantic tokens only `button` used, each as an `accepted` exemption, as it does today.
- At the end, the owner reads the summary and sees each token step 6 exempted, by id.

## Functional requirements

- FR-001: step 6 keeps a list of each token it exempted (or deleted, when the owner asked to narrow the semantic layer, as step 6 already allows).
- FR-002: step 8's summary names each token on that list, one per line.

## Success criteria

- [x] Step 8's summary names each token step 6 exempted. **Runnable:** `awk '/^## 8\. Finish/,0' .claude/skills/setup-system/SKILL.md | grep -ci exempt` prints 1 or more (prints 0 and exits 1 on `develop`).
- [ ] ~~When the owner removes an example, the skill asks whether to keep its tokens as exemptions or narrow the semantic layer before step 6 runs.~~ Dropped by the owner on the PR: semantic tokens stay when a component goes.

## Out of scope

- The design-delta engine, `scripts/init.mjs`, and which tokens the template ships (the existing "Template headroom" exemptions stay).
- A component token tier, as an option a system can turn on.
