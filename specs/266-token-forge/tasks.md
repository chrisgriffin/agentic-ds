# Tasks

## Setup

- [ ] T001 Add the package and `tokens.config.mjs`; point `build:tokens` at `token-forge build`

## Tests first

- [ ] T002 tokens/scripts/tokens.test.mjs: the config's promises (#153, #120) against the package
- [ ] T003 tokens/scripts/live-tokens.test.mjs: the plugin over the package, and a file that does not parse
- [ ] T004 scripts/add-token.test.mjs: a font size's message, and a refused token put back
- [ ] T005 scripts/doctor.test.mjs: the prefix in the config, a mode no theme names, nothing installed
- [ ] T006 scripts/mcp.test.mjs: a text style and its parts, a manifest that hangs or fails
- [ ] T007 cli/init-manifest.test.mjs, cli/setup-skill.test.mjs: a copy builds under its own prefix

## Code

- [ ] T008 tokens/json: text styles and the letter spacing primitive
- [ ] T009 Badge, Button, Card, their contracts, the add component template and the Storybook pages use text styles
- [ ] T010 tokens/scripts/live-tokens.mjs, .storybook: the package's CSS and manifest
- [ ] T011 scripts/add-token.mjs, scripts/doctor.mjs, scripts/mcp.mjs, scripts/build-package.mjs, scripts/init.mjs
- [ ] T012 tokens/scripts/contrast.test.mjs, focus-ring.test.mjs: colors from the package
- [ ] T013 Delete terrazzo.config.mjs, build-css, build-tokens, build-manifest, component-tokens, inline-primitives, source, their tests, and the @terrazzo dependencies

## Proof

- [ ] T014 Raw and sorted CSS diff against the base commit, each line by its row
- [ ] T015 Computed values in Storybook against the base commit, both themes, reduced motion, the machine's setting
- [ ] T016 A system made with the create command passes its gate

## Surfaces

- [ ] T017 README.md, docs/architecture.md, docs/testing.md, docs/adr
- [ ] T018 CLAUDE.md
- [ ] T019 .claude/skills
- [ ] T020 scripts/init.mjs
- [ ] T021 knip.json
- [ ] T022 The PR body says why there is no CHANGELOG line
- [ ] T023 The ops after-merge issue is filed
