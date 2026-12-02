# Spec: /setup-system deletes a removed example's tokens, and names each one

**Issue**: [#116](https://github.com/chrisgriffin/agentic-ds/issues/116)

## Overview

When `/setup-system` removes an example component, step 6 keeps every semantic token only that example used as an `accepted` exemption in `design-delta.json`, which is about 24 tokens when both examples go. A removed example's tokens are not headroom the owner asked for, and step 8's summary gives one line for the change, so the owner cannot see which tokens were kept.

The issue first asked for a question (keep as exemptions, or narrow). On the PR the owner asked why anyone would keep tokens for a deleted component, so the skill narrows the semantic layer without asking.

## User scenarios

- An owner drops the `button` example. Step 2 tells them the tokens only `button` used will be deleted; step 6 deletes them, keeping as an exemption only one a Storybook page, the scaffold's templates or a doc still names.
- At the end, the owner reads the summary and sees each token step 6 deleted or exempted, by id, with what still names each exempted one.

## Functional requirements

- FR-001: step 2's example question, when the owner drops an example, says step 6 deletes the tokens only it used.
- FR-002: step 6 deletes each such token from `tokens/json/semantics/`, unless something outside the components still names it, which it keeps as an `accepted` exemption; it keeps a list of each token it deleted or exempted.
- FR-003: step 8's summary names each token step 6 deleted or exempted, one per line.

## Success criteria

- [x] Step 8's summary names each token step 6 exempted. **Runnable:** `awk '/^## 8\. Finish/,0' .claude/skills/setup-system/SKILL.md | grep -ci exempt` prints 1 or more (prints 0 and exits 1 on `develop`).
- [x] When the owner removes an example, the skill deletes the tokens only it used, bar any still named outside the components, and says so in step 2 before step 6 runs.

## Out of scope

- The design-delta engine, `scripts/init.mjs`, and which tokens the template ships (the existing "Template headroom" exemptions stay).
