# Spec: The template's tokens use the shared names and source layout

## Overview

Give the template's tokens the names and source layout the shared token package will expect, before that package replaces the build scripts. One token no longer does three jobs: `color.accent.default` is text, fill and border at once. Every custom property keeps its value, and no component changes on screen.

## Requirements

- FR-001: semantic and primitive tokens take the names in `plan.md`, and every use changes with them.
- FR-002: `color.accent.default` becomes `color.fg.primary.default`, `color.surface.primary.default` and `color.border.primary.default`. Each use takes the one for its job: text, fill or border.
- FR-003: the loader reads each tier folder and any folder below it.
- FR-004: two files of one tier that define one token stop the build, and the error names the token and both files. A token in two tiers already does.
- FR-005: no custom property changes value, and no contract prop, exemption, severity or lint rule changes.

## Success criteria

1. [ ] **Runnable:** `npm run build:tokens && grep -q -- '--ads-color-surface-primary-default:' tokens/css/tokens.css && ! grep -qE -- '--ads-(color-(accent|danger|success)-|color-bg-(canvas|surface|muted)|color-border-focus|border-(default|strong)|radius-pill|easing-enter|line-height-(tight|snug))' tokens/css/tokens.css` exits 0. It exits 1 on `develop`.
2. [ ] Every custom property in the built CSS keeps its value in both themes, matched old name to new. No old token name is left in the source, components, contracts, stories, tests, docs or skills.
3. [ ] Storybook renders the same in the light and dark themes before and after, apart from the token names its Tokens and Design Drift pages print.
4. [ ] The gate passes with no exemption added and no check loosened: 0 errors, no more than 27 warnings, health score 96 or better.
5. [ ] A project made by the create command from this branch builds and passes its own gate with the new names. Two files that define one token stop the build, and a tier's subfolders are read.

## Out of scope

- The CSS output, the manifest, the lint rules and the contrast check, which the package replaces.
- Badge's `tone` values, which are its props and not token names.
