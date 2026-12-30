# Tasks

## Setup

- [x] T001 Add the package and `tokens.config.mjs`; point `build:tokens` at `token-forge build`

## Tests first

- [x] T002 tokens/scripts/tokens.test.mjs: the config's promises (#153, #120) against the package
- [x] T003 tokens/scripts/live-tokens.test.mjs: the plugin over the package, and a file that does not parse
- [x] T004 scripts/add-token.test.mjs: a font size's message, and a refused token put back
- [x] T005 scripts/doctor.test.mjs: the prefix in the config, a mode no theme names, nothing installed
- [x] T006 scripts/mcp.test.mjs: a text style and its parts, a manifest that hangs or fails
- [x] T007 cli/init-manifest.test.mjs, cli/setup-skill.test.mjs: a copy builds under its own prefix

## Code

- [x] T008 tokens/json: text styles and the letter spacing primitive
- [x] T009 Badge, Button, Card, their contracts, the add component template and the Storybook pages use text styles
- [x] T010 tokens/scripts/live-tokens.mjs, .storybook: the package's CSS and manifest
- [x] T011 scripts/add-token.mjs, scripts/doctor.mjs, scripts/mcp.mjs, scripts/build-package.mjs, scripts/init.mjs
- [x] T012 tokens/scripts/contrast.test.mjs, focus-ring.test.mjs: colors from the package
- [x] T013 Delete terrazzo.config.mjs, build-css, build-tokens, build-manifest, component-tokens, inline-primitives, source, their tests, and the @terrazzo dependencies

## Proof

- [x] T014 Raw and sorted CSS diff against the base commit, each line by its row
- [x] T015 Computed values in Storybook against the base commit, both themes, reduced motion, the machine's setting
- [x] T016 A system made with the create command passes its gate

## Surfaces

- [x] T017 README.md, docs/architecture.md, docs/testing.md, docs/adr
- [x] T018 CLAUDE.md
- [x] T019 .claude/skills
- [x] T020 scripts/init.mjs
- [x] T021 knip.json
- [x] T022 The PR body says why there is no CHANGELOG line
- [x] T023 The plan note is updated in this change, so no after-merge issue is owed
