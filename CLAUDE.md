# Claude Instructions — agentic-ds

A template for a design system a coding agent can work in without drifting from its tokens and contracts.
How it works, for a person: [`docs/architecture.md`](docs/architecture.md).

<!-- init:fleet -->The fleet rules (spec, branch, commit, PR, and how a CI stub on [chrisgriffin/workflows](https://github.com/chrisgriffin/workflows) couples to check names and rulesets) are the fleet's shared `build.md`, `README.md` and `issue-filing.md`, laid as `.agents/` where the build loop runs; this file never restates them.<!-- /init:fleet -->

## Verify gate

The gate, `build / ci`, runs `npm run verify` and then Knip, which fails on an unused file, export or dependency; `npm run ds check` runs both, every step, before a PR. `storybook / ci` is the only check that builds this checkout's Storybook<!-- init --> (`init / ci` builds the renamed copy's)<!-- /init -->, and `deploy-pages.yml` builds it again on a push to `main` to deploy it.

## Integration branch

`develop`. `main` is the release branch: each push to `develop` refreshes the
rolling `release/next` PR, and merging it cuts the release; never hand-bump
`version`. How: [`docs/releasing.md`](docs/releasing.md).

## Repo rules

```bash
npm run build:tokens      # tokens/json → tokens/css/tokens.css (semantic and component --ads-* only)
npm run build:package     # components/ and the tokens → dist/, what a project installs
npm run drift:verify      # design-delta: every contract against its code and styles
npm run ds                # the commands: add component, add token, check, doctor
npm run storybook         # the stories, the Tokens page, the Design Drift page
npm run typecheck         # tsc --noEmit: components, tokens/scripts, scripts/*.d.mts, .storybook, test-utils, types, vitest.setup.ts
npm run verify            # the first half of build / ci, typecheck included; Storybook builds in storybook / ci
```

Accessibility: every component test calls `expectNoViolations` (`test-utils/axe.ts`, axe-core in jsdom), so a violation fails the gate; fix the component, never the rule.
Set a heading's level one below the heading above it: `titleAs` on `Card.Header`.
jsdom cannot measure contrast, so `tokens/scripts/contrast.test.mjs` holds every text pair a component stylesheet sets to 4.5:1 in both themes; fix the token, never the bar. The Storybook a11y addon only shows a panel and fails nothing.

## Architecture — the couplings the gate misses

`npm run ds doctor` reports the prefix, font, mode, job and Knip rows.

| If you touch                                              | Then                                                                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `PREFIX` in `tokens/scripts/source.mjs`                   | `conventions.cssVarPrefix` in `design-delta.json`, and every `--ads-*` reference in `components/**` and `.storybook/**` |
| a font family in `tokens/json/primitives/typography.json` | the font links in `.storybook/preview-head.html`                                                                        |
| a semantic token's `$extensions.mode`                     | `modeSelectors` in `terrazzo.config.mjs`, and the theme test in `tokens/scripts/tokens.test.mjs`                        |
| a prop or an element in `<name>.tsx`                      | `<name>.contract.json` (props, anatomy) and `<name>.figma.tsx`; `npm run drift:verify` reports the first two            |
| a job name in `.github/workflows/*.yml`                   | the check list in `docs/releasing.md`                                                                                   |
| `components/badge/*`                                      | the templates in `scripts/add-component.mjs`, which copy its shape                                                      |

## Non-negotiable invariants

1. **Token-first styling.** Every color, size, space, font, radius, shadow, layer and motion value in a stylesheet or an inline `style` is a `--ads-*` custom property from `tokens/css/tokens.css`. Stylelint (ESLint for a `style`) refuses a literal where a token belongs; do not widen its ignore list, add a token.
2. **The contract is the source of truth.** `name.contract.json` declares a component's props, anatomy and token bindings; the code and the stylesheet conform to it, never the other way around. A component with no contract fails the gate ([`docs/testing.md`](docs/testing.md)). An axis the contract marks `code: none` is design-only and never becomes a prop.
3. **Primitives never ship.** Primitives alias into semantics and are inlined at build; code never references a primitive, and a new value starts as a primitive aliased by a semantic token. Component tokens (`tokens/json/components/`, optional, each one alias of a semantic token, failing the gate when unused): README § Tokens.
4. **Generated files are not edited.** `tokens/css/`, `storybook-static/`, `dist/`, `.design-delta/reports/` and the dock-generated hook, skills and marked section of `AGENTS.md` are overwritten by their generators.

## Component directory shape

`components/<name>/` holds, and only holds: `<name>.tsx`, `<name>.module.css`, `<name>.stories.tsx`, `<name>.test.tsx`, `<name>.figma.tsx`, `<name>.contract.json` and `index.ts`. A composed part (`card-header`) adds its own `.tsx`, `.module.css` and `.contract.json` to the parent's directory. `components/badge` is the one to copy; `npm run ds add component <name>` copies it.
Its docs page is the one Storybook builds from its stories, never a Markdown file here.

Code Connect: `<name>.figma.tsx` carries a placeholder file key and node id until there is a Figma file; then every component maps its real node. `design-delta` compares the contract against the design side only once `design-delta.json` has a `design` block and its snapshots are committed (README § Comparing with Figma); a block with no snapshot fails the gate.

## Agent layer

- `.claude/settings.json` wires two hooks after every edit: `post-edit-check.sh` (Prettier, ESLint, and Stylelint on CSS) and `design-delta-verify.mjs`, which `scripts/run-hook.mjs` starts with the installed engine. A failing hook feeds its text back; fix the cause, never the hook or `.design-delta/hook-baseline.json`, which stays `[]`.
- `.claude/skills/design-delta/SKILL.md` is a stub pointing at the installed engine's own skill; read that one, then `design-delta.json`'s `_`-prefixed keys.
- The `agentic-ds-*` folders in `.claude/skills/` are the procedures for adding a component, adding a token and changing a theme; read the one that fits before starting. `npm run update:skills` (`scripts/update-skills.mjs`) refreshes every skill that carries its managed line; delete that line to keep your own edits.
- Where an `agentic-ds-*` skill and an engine stub (`design-delta-token`, `design-delta-author`, `design-delta-build`) both fit a change, the system's own takes precedence: it carries this system's primitive-then-semantic and both-themes rules, which the engine's generic procedures do not.
- `npm run mcp` (`scripts/mcp.mjs`, connected by `.mcp.json`) is the system's MCP server, read-only: `get_component_usage`, `get_theme_tokens` and `get_rules`, plus every `design-delta mcp` tool (contracts, tokens, drift), passed through.
