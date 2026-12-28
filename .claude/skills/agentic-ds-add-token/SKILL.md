---
name: agentic-ds-add-token
description: Add a design token to this system the way its build expects — a primitive for the raw value, a semantic token aliasing it, both themes for a color, or a component token aliasing a semantic one, then the build and the gate. Use when asked to add a color, space, size, radius, font or motion value, when a component needs a value no semantic token has, or when one component needs a token of its own.
---

# agentic-ds-add-token

Primitives never ship. A primitive holds a raw value and is inlined at
build; code never references one. So a new value starts as a primitive, and a
semantic token aliases it (`CLAUDE.md`, "Non-negotiable invariants"). A
component token is optional: one alias of a semantic token, for one
component.

## 1. Look first

1. Read the group's two files: `tokens/json/primitives/<group>.json` and
   `tokens/json/semantics/<group>.json`, where the group is one of `color`,
   `space`, `shape`, `typography` and `motion`. A kind of value none of them
   holds (a size, an opacity, a layer) starts a group of its own: the same two
   files, named for it.
2. A semantic token that already says what is needed is the answer: use it,
   add nothing. A primitive with the value already there needs only the
   semantic token.
3. Add a component token only when one component needs a name of
   its own that a theme or a brand will change apart from the semantic layer
   (a badge whose background will move off the brand color). Otherwise the
   component binds the semantic token directly. It still needs the semantic
   token it points at, so add that one first if it is missing.

## 2. Add it

`npm run ds add token <id> <value>` puts the token in the tier its value makes
it, in the file its neighbors are in, and rebuilds `tokens/css/tokens.css`. It
says why when it refuses, and then nothing has changed.

- **A primitive** takes a raw value:
  `npm run ds add token spacing.80 80px`. Quote a value with a space, a `#` or
  a bracket: `'#1d4ed8'`, `'cubic-bezier(0, 0, 0.2, 1)'`. A primitive is
  named for its value, never its job: a dimension by its pixels
  (`spacing.24`), a curve by its shape (`easing.out`). A step added to a ramp
  keeps the ramp's step names. Where the group's primitives are named for
  their numbers, a new one is too, at the same scale (`font-weight.900`,
  `line-height.175` for 1.75), as is the first number in a new group
  (`z-index.100`, never `z-index.modal`), and a minus is an `n` (`spacing.n4`). npm takes
  a value that starts with a minus as its own flag, so a `--` goes first:
  `npm run ds -- add token spacing.n4 -4px`.
- **A semantic token** takes a primitive's id:
  `npm run ds add token inset.2xl spacing.80`. It is named for its purpose, not
  its value (`inset.lg`, not `spacing.24`).
- **A semantic color** takes a primitive for each theme, light then dark:
  `npm run ds add token color.fg.accent color.blue.600 color.blue.300`. A
  semantic duration gets its reduced value, zero, on its own.
- **A component token** takes a semantic token's id, and its own id starts with
  the component's name:
  `npm run ds add token badge.bg color.surface.primary.default`. It follows the
  theme through that token.

Any other shape (a shadow, a size that changes with the screen) is written by
hand, in the form its nearest neighbor has. The build refuses a semantic color
missing a theme, and a semantic duration missing its reduced value
(`$extensions.mode`).

A font family added or changed also changes the font link in
`.storybook/preview-head.html`: `npm run ds doctor` names a family nothing
loads.

## 3. Use it and run the gate

1. In a stylesheet: `var(--<prefix>-<id>)`, the id with dots as hyphens, where
   the prefix is `PREFIX` in `tokens/scripts/source.mjs`. In a contract's
   `styles`: the dot id.
2. A component token must be used by a component stylesheet, or
   `tokens/scripts/component-tokens.test.mjs` fails, naming it.
3. `node --test tokens/scripts/*.test.mjs` for the tokens alone, then
   `npm run ds check` until it passes. A new text color used by a component is
   held to 4.5:1 in both themes; if it falls short, the `agentic-ds-change-theme` skill
   says how to fix it.

Managed by `npm run update:skills`, which overwrites this file. Delete this line to keep your own edits: the update then leaves the file alone.
