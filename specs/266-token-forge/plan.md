# Plan: Build the template's tokens with @chrisgriffinio/token-forge

## Technical context

Node 22.15 or newer, plain ESM scripts, `node --test` under c8 and Vitest, both at 100% coverage. `@chrisgriffinio/token-forge` 0.2.0 depends on Terrazzo 2.11 and exports `buildCss`, `buildManifest`, `unusedComponentTokens` and `defineConfig`; its command is `token-forge build`.

`npm run build:tokens` becomes `token-forge build`. Code that needs the CSS or the values calls the package's functions, which take the system's folder as `cwd`.

## Design

- tokens.config.mjs — the build's options: prefix, themes, reduced motion, contrast pairs. Placed by: `terrazzo.config.mjs`'s place in docs/architecture.md, which it replaces. Reuses: `defineConfig` from the package.

`tokens/scripts/` keeps the checks on component stylesheets and `live-tokens.mjs`, Storybook's plugin. The plugin's file also exports the one function that writes the built CSS from code, which `ds add token` and `build:package` call.

Text styles are `typography.<role>.<size>` in `tokens/json/semantics/typography.json`, one for each combination a stylesheet uses. A stylesheet sets `font`; `.code` in the Storybook pages takes only the family and size, since it sits inside headings and keeps their weight and line height.

`ds doctor` loses its row on modes: the package stops the build on a mode the config does not name.

## Edge cases

- a semantic font size added with `ds add token` — it says a text style uses it, since the size does not ship. Test: scripts/add-token.test.mjs › "#266 a font size does not ship, and the command says what uses it"
- a token the build refuses — the file is put back. Test: scripts/add-token.test.mjs › "a token the build refuses is taken back out, its new file with it"
- a duration with no `reduced` value — the build stops and names it. Test: tokens/scripts/tokens.test.mjs › "#153 a duration with no reduced value fails the build, naming it"
- a mode no theme names — the build stops and names it. Test: scripts/doctor.test.mjs › "a third theme the config does not name stops the build, and doctor says so"
- nothing installed — `ds doctor` says so for every row that needs the package. Test: scripts/doctor.test.mjs › "with nothing installed it says so, and what it could not check"
- a token file that does not parse while Storybook runs — the last tokens stay and the file is named. Test: tokens/scripts/live-tokens.test.mjs › "#242 a token file the build refuses is named, and the last tokens stay"
- a manifest build that hangs or fails — the MCP server answers with an error. Test: scripts/mcp.test.mjs › "#107 a manifest build that hangs is an error, and the server still answers after it"
- a component token no stylesheet uses — the gate fails and names it. Test: tokens/scripts/tokens.test.mjs › "#120 every component token is used by a component stylesheet"
- a prefix init rewrites — the copy builds under its own prefix. Test: cli/init-manifest.test.mjs › "#35 #119 an init'd copy's audit lists only unused semantic tokens, as warnings, before and after its token build"

## Surfaces touched

- README.md, docs/architecture.md, docs/testing.md, docs/adr — the package builds the tokens, the config's place, text styles
- CLAUDE.md — the prefix row, the mode row, the commands
- .claude/skills — where the prefix lives, text styles, a new theme's files
- scripts/init.mjs — the prefix it rewrites
- knip.json — the config is an entry
- PR body — no CHANGELOG line: the release pull request writes it from the commits
- ops after-merge issue — owed, filed once the PR opens
