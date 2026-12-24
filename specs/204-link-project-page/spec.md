# Spec: The README and the npm package link to the project's page, and a created system inherits neither

**Issue**: [#204](https://github.com/chrisgriffin/agentic-ds/issues/204)

## Overview

The README and the `create-agentic-ds` manifest do not link to the project's page, https://chrisgriffin.io/projects/agentic-ds. The template is copied whole into each new system, and init rewrites its name everywhere, so a link added carelessly would reach a copy as a broken address on someone else's site.

## User scenarios

- A reader of the README, on GitHub or npm, finds the project page near the top and knows what it holds.
- An owner who makes a system from the template gets no author, homepage, keyword or link that is not theirs.

## Functional requirements

- FR-001: The README has one line linking to the project page, with no count, version or feature list.
- FR-002: `package.json` has `author`, `homepage` and `keywords`.
- FR-003: `scripts/init.mjs` removes all three fields and the README line from a copy, with or without `--fleet`.

## Success criteria

- [x] The README links to the project page near the top and says what is there.
- [x] `package.json` has `author`, `homepage` and `keywords`, each true of the package.
- [x] A system made by `scripts/init.mjs` has none of the three fields, and no file in it names the project page or its site. A test holds this.
- [x] **Runnable:** `npm pkg get homepage` prints `"https://chrisgriffin.io/projects/agentic-ds"` (it prints `{}` today).
- [x] **Runnable:** `grep -c 'https://chrisgriffin.io/projects/agentic-ds' README.md` prints `1` (it prints `0` today).

## Out of scope

- The published Storybook's 404 ([#137](https://github.com/chrisgriffin/agentic-ds/issues/137)) and the unpublished npm package ([#138](https://github.com/chrisgriffin/agentic-ds/issues/138)).
