# Plan

## Names

| Was                                     | Is                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------- |
| `color.accent.default`                  | `color.fg.primary.default`, `color.surface.primary.default`, `color.border.primary.default` |
| `color.accent.{hover,active,subtle}`    | `color.surface.primary.{hover,active,subtle}`                                               |
| `color.bg.canvas`                       | `color.bg.default`                                                                          |
| `color.bg.surface`, `color.bg.muted`    | `color.surface.subtle`, `color.surface.muted`                                               |
| `color.bg.surface-raised`               | `color.surface.elevation.1.default`                                                         |
| `color.fg.on-accent`                    | `color.fg.on-primary`                                                                       |
| `color.fg.link`                         | `color.fg.link.default`                                                                     |
| `color.border.focus`                    | `color.focus-ring.color`                                                                    |
| `color.danger.default`                  | `color.fg.error.default`                                                                    |
| `color.danger.{hover,subtle}`           | `color.surface.error.{hover,subtle}`                                                        |
| `color.success.default`                 | `color.fg.success.default`                                                                  |
| `border.{default,strong}`               | `border-width.{thin,medium}`                                                                |
| `radius.pill`                           | `radius.full`                                                                               |
| `font-family.code`                      | `font-family.monospace`                                                                     |
| `line-height.{tight,snug}`              | `line-height.{flat,heading}`                                                                |
| `easing.enter`                          | `easing.entrance`                                                                           |
| primitive `space.<step>`                | `spacing.<px>`                                                                              |
| primitive `radius.{1..5,full}`          | `radius.{2,4,8,12,16,9999}`                                                                 |
| primitive `curve.{standard,enter,exit}` | `easing.{in-out-strong,out,in}`                                                             |

## Edge cases

- The semantic `radius.full` takes the id the primitive had, so the primitive is named by its value, `radius.9999`.
- `contrast.test.mjs` checks the brand color on the page as well as on its own background when it is used as text. The rule has to match the new name, or that check goes quiet.
- A file named the same in two subfolders of a tier.
- A group in two files with no shared token stays legal.

## Surfaces touched

- `README.md`, `docs/architecture.md`, `docs/testing.md`
- the skills under `.claude/skills/` that name a token
- `scripts/mcp.mjs`: the example prefix
