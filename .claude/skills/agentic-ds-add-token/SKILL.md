---
name: agentic-ds-add-token
description: Add a design token to this system the way its build expects — a primitive for the raw value, a semantic token aliasing it, both themes for a color, or a component token aliasing a semantic one, then the build and the gate. Use when asked to add a color, space, size, radius, font or motion value, when a component needs a value no semantic token has, or when one component needs a token of its own.
---

# agentic-ds-add-token

Primitives never ship. A primitive holds a raw value and is inlined at
build; code never references one. So a new value starts as a primitive, and a
semantic token aliases it (`CLAUDE.md`, "Non-negotiable invariants"). A
component token is optional: one alias of a semantic token, for one
component (step 3b).

## 1. Look first

1. Read the group's two files: `tokens/json/primitives/<group>.json` and
   `tokens/json/semantics/<group>.json`, where the group is one of `color`,
   `space`, `shape`, `typography` and `motion`. A kind of value none of them
   holds (a size, an opacity, a layer) starts a group of its own: the same two
   files, named for it.
2. A semantic token that already says what is needed is the answer: use it,
   add nothing. A primitive with the value already there needs only the
   semantic token (step 3).
3. Add a component token (step 3b) only when one component needs a name of
   its own that a theme or a brand will change apart from the semantic layer
   (a badge whose background will move off the brand color). Otherwise the
   component binds the semantic token directly. It still needs the semantic
   token it aliases, so take sections 2 and 3 first if that one is missing.

## 2. Add the primitive

In `tokens/json/primitives/<group>.json`, in the shape its neighbors use: a
`$type` and a `$value`. A color is written in sRGB components, as every color
there is (`terrazzo.config.mjs` refuses another color space). A step added to
a ramp keeps the ramp's step names. A primitive is named for its value, never
its job: a dimension by its pixels (`spacing.24`), a curve by its shape
(`easing.out`).

## 3. Add the semantic token

In `tokens/json/semantics/<group>.json`, named for its purpose, not its value
(`inset.lg`, not `spacing.24`), in kebab-case segments. Its `$value` aliases the
primitive: `"{spacing.24}"`.

A semantic color needs both themes: `$extensions.mode.light` and
`$extensions.mode.dark`, each an alias, with `$value` the same alias as
`light` (`:root` is built from `$value`, each `data-theme` block and the
Storybook Tokens page from the modes). The build refuses a semantic color missing either mode.

A semantic duration needs a reduced value, `$extensions.mode.reduced`, which is
`"{duration.0}"`: what it becomes for a person who asked for less motion. The
build refuses one without it.

An id cannot be in two tiers, or in two files of one tier:
`tokens/scripts/source.mjs` throws, naming it.

## 3b. Add a component token (optional)

In `tokens/json/components/<component>.json`, one file per component, every
id in it starting with the component's name (`badge.bg` in the badge's file), and
that name never a primitive or semantic group (`color`, `spacing`). Its `$value`
is exactly one alias of a semantic token, `"{color.surface.primary.default}"`, and
nothing else: no literal, no primitive, no other component token, no
`$extensions.mode` (the build gives it the semantic token's modes, so it
follows the theme wherever `data-theme` is set). `tokens/scripts/source.mjs`
throws on anything else, naming the file or the token.

Use it in the same change (step 5): its stylesheet uses `var(--<prefix>-badge-bg)`
and its contract's `styles` binds `badge.bg`. A component token no component
stylesheet uses fails `npm run verify`.

## 4. Build

1. `npm run build:tokens` writes `tokens/css/tokens.css`. Never edit that
   file: it is overwritten on every build.
2. A font family added or changed in `tokens/json/primitives/typography.json`
   also changes the font link in `.storybook/preview-head.html`, which nothing
   checks.

## 5. Use it and run the gate

1. In a stylesheet: `var(--<prefix>-<id>)`, the id with dots as hyphens, where
   the prefix is `PREFIX` in `tokens/scripts/source.mjs`. In a contract's
   `styles`: the dot id.
2. A component token must be used by a component stylesheet, or
   `tokens/scripts/component-tokens.test.mjs` fails, naming it.
3. `node --test tokens/scripts/*.test.mjs` for the tokens alone, then
   `npm run verify` until it passes. A new text color used by a component is
   held to 4.5:1 in both themes; if it falls short, the `agentic-ds-change-theme` skill
   says how to fix it.

Managed by `npm run update:skills`, which overwrites this file. Delete this line to keep your own edits: the update then leaves the file alone.
