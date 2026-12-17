# Spec: Pointers to `.agents/_conventions.md` name the laid docs that now hold its rules

**Issue**: [#155](https://github.com/chrisgriffin/agentic-ds/issues/155)

## Overview

The build loop no longer lays `_conventions.md`. Its rules now live in docs the loop does lay: `README.md` (authority, write-scope, dates, GitHub access, channels, decisions), `issue-filing.md` (commits, PR bodies, asking Chris) and `voice.md` (voice). `CLAUDE.md`'s fleet pointer still names `_conventions.md`, so it leads nowhere.

## User scenarios

- An agent reads `CLAUDE.md`'s fleet pointer and finds, under `.agents/`, every doc it names.

## Functional requirements

- FR-001: `CLAUDE.md`'s `<!-- init:fleet -->` pointer names `build.md`, `README.md` and `issue-filing.md` in place of `_conventions.md`, and stays inside its markers, so `scripts/init.mjs` still strips it from a copy made without `--fleet`.

## Success criteria

- [x] No live doc or comment in this repo names the retired conventions doc; each pointer names the laid doc that now holds the rule. Spec folders, which record history, are left as they are.
- [x] **Runnable:** `git grep -n "_conventions\.md" -- . ':!specs' ':!CHANGELOG.md'` prints nothing and exits 1.

## Out of scope

- Any change to what the build loop lays.
