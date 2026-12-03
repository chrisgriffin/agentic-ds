# Plan: A system can opt into component tokens, and an unused one fails the gate

## Technical context

- Node ESM under `tokens/scripts/`, `node:test`; no new dependency.
- `tokens/scripts/source.mjs`: a `loadSource(jsonDir)` that reads the three tiers (the component one optional), refuses an id two tiers hold, and refuses a component token whose `$value` is not one alias of a semantic token. The module's existing exports (`document`, `semantics`, `PRIMITIVE_IDS`) come from `loadSource` over `tokens/json/`, and it adds `COMPONENT_IDS`.
- `tokens/scripts/build-tokens.mjs` (new): `buildTokensCSS(document)`, the parse → build → `inlinePrimitives` that `build-css.mjs` ran inline, returned as `{ filename, contents }[]` so a test can build a fixture source in memory. `build-css.mjs` keeps writing the files.
- Terrazzo already writes an alias as a `var()` of its target, and `inlinePrimitives` only touches `--ads-primitive-*`, so a component token ships as `--ads-<id>: var(--ads-<semantic>)` with no change to `terrazzo.config.mjs`. A `var()` declared only on `:root` resolves there, so a theme set below the root would not reach it: `source.mjs` gives each component token its semantic token's modes, each the same alias, and Terrazzo then declares it again under `[data-theme="dark"]`.
- `tokens/scripts/build-manifest.mjs`: a component token has no modes of its own in the source (the loader's are the same alias in each mode), so it takes the semantic token's resolved entries instead of resolving its own.
- `tokens/scripts/component-tokens.mjs` (new): `unusedComponentTokens(ids, css)` returns each id whose `var(--ads-<id>)` appears in none of the stylesheets; `componentStylesheets()` reads every `components/**/*.css`.
- `tokens/scripts/component-tokens.test.mjs` (new): this repo's component tokens are all used (the check `npm test`, and so `verify`, runs); a fixture token nothing uses is reported, a used one is not; the source refuses a literal, a primitive alias, a component alias and a duplicate id; a fixture source with a component token builds it into the CSS as a `var()` of its semantic token, and the manifest gives it the semantic's dark value.
- `tokens/json/components/README.md`: the tier ships empty, so the folder carries a note saying what goes in it; `source.mjs` reads only `.json` files.
- Build-minimal: no maintained tool reports an unused token per tier. The design-delta engine's `tokens/token-unreferenced` has one severity for every tier (a per-source severity is an engine change in another repo, out of scope), and Terrazzo's lint has no unused-token rule. A few lines of regex over the stylesheets cover it.

## Surfaces touched

- `tokens/scripts/source.mjs`, `build-css.mjs`, `build-manifest.mjs`; new `build-tokens.mjs`, `component-tokens.mjs`, `component-tokens.test.mjs`.
- `tokens/scripts/tokens.test.mjs` — "no `var()` left" becomes "no `var()` left outside a component token, and a component token's `var()` names a semantic token".
- `tokens/json/components/README.md` — the new, empty tier.
- `CLAUDE.md` — invariant 3 names the component tier; the `build:tokens` line.
- `README.md` § Tokens — the tier, when to add one, and that an unused one fails the gate.
- `.claude/skills/agentic-ds-add-token/SKILL.md` — when a component token is the answer, and how to add one.
- `.claude/skills/agentic-ds-add-component/SKILL.md` — a contract may bind the component's own component token. Both skills name `badge`, the example `setup-system` never deletes (`cli/agent-skills.test.mjs`).
- `.storybook/pages/tokens.stories.tsx` — the page's note no longer says only the semantic tier ships.
- `tokens/scripts/inline-primitives.mjs` and its test — header comments: the pass keeps primitives out, not everything but semantics.
- `docs/architecture.md` § Tokens — three tiers, the new scripts (a directory added).
- `docs/testing.md` — the `tokens.test.mjs` bullet, a new `component-tokens.test.mjs` bullet.
- `docs/adr/ADR-004-component-tokens.md` and the ADR index — the decision: an opt-in tier that ships as a `var()` of a semantic token, and an unused one is an error.
- `design-delta.json` — unchanged: the engine reads `tokens/json` whole, so it sees component tokens, and an alias counts as a reference to its semantic token.
- `cost` — none: no workflow, trigger, job name or ruleset change.
