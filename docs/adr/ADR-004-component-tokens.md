---
status: accepted
date: 2026-12-02
---

# ADR-004: A system can opt into component tokens, each one alias of a semantic token, and an unused one fails the gate

## Context

[ADR-001](./ADR-001-semantic-tokens-ship.md) made the semantic tier the only one that ships, so a component binds semantic names and a primitive never reaches the CSS. A system built from this template can want a name one component owns (a button's background) that a theme or a brand changes apart from the semantic layer. The owner decided on [#118](https://github.com/chrisgriffin/agentic-ds/pull/118) that component tokens are an option, and that one nothing uses is an error, while an unused primitive or semantic token is only a warning (#119).

When this was decided, the design-delta engine gave `tokens/token-unreferenced` one severity for every tier, so it could not fail on an unused component token and only warn on the rest. A per-source severity would have been an engine change in another repo; Terrazzo's lint has no unused-token rule. [#120](https://github.com/chrisgriffin/agentic-ds/issues/120) has the options. Since design-delta 0.31.0 ([#126](https://github.com/chrisgriffin/agentic-ds/pull/126)) the engine has a rule for the component tier, `tokens/component-token-unreferenced`, at `error`; [#127](https://github.com/chrisgriffin/agentic-ds/issues/127) recorded how the two checks relate.

## Decision

`tokens/json/components/` is an optional third tier, shipped empty. Each component token's `$value` is exactly one alias of a semantic token; `tokens/scripts/source.mjs` refuses a literal, an alias of a primitive or of another component token, a `$extensions.mode` of its own, an id that does not start with its file's component name, and a component named for a primitive or semantic group. The build leaves a component token as Terrazzo writes an alias, `--ads-<id>: var(--ads-<semantic>)`; the loader gives it its semantic token's modes, each the same alias, so it is declared again under every mode selector and follows a theme set on any element, not only the root, and the build manifest gives it the semantic token's resolved values. `tokens/scripts/component-tokens.test.mjs` fails `npm test`, and so `npm run verify`, on a component token no `components/**/*.css` stylesheet uses. Primitives still never ship. This amends [ADR-001](./ADR-001-semantic-tokens-ship.md)'s Decision, which now names the component tier.

## Consequences

A component token is one more name between a component and the semantic layer, so a theme can move one component without touching the others; it cannot hold a value of its own, so every value still starts as a primitive. `tokens/scripts/tokens.test.mjs` now allows one `var()` in the built CSS, a component token's alias.

An unused component token fails the gate twice: `tokens/scripts/component-tokens.test.mjs` in `npm test`, and design-delta's `tokens/component-token-unreferenced` in `npm run drift:verify`. Neither counts a contract binding alone, but they read different files as a use. The engine scans every `.css`, `.scss`, `.ts`, `.tsx`, `.js` and `.jsx` file under the components directory as plain text, so a `var()` in a component's TSX, in its stories or inside a comment clears its rule; the repo's test reads only `components/**/*.css` and strips comments first, so only a `var()` a stylesheet actually applies clears it. Both stay, because the repo's test is the stricter of the two on what counts as a use, and because they differ in what can switch them off. The engine's rule is configuration: `design-delta.json` can turn it off, scope it out with `tokens/token-unreferenced`'s `ignoreSources` or `ignorePrefixes`, or waive one token with an entry under `tokens/token-unreferenced` or `tokens/token-unemitted`. `test-utils/contract-coverage.test.ts` fails if the rule stops catching a fixture token, which covers turning it off or scoping out the tier, but not a waiver for one real token. The repo's test reads the token loader and has no configuration, so it is what keeps an unused component token used or deleted whatever `design-delta.json` says; the engine's rule reports the drift alongside the rest of the audit. Dropping the repo's test is worth revisiting if the engine stops letting a config entry waive a component-tier finding, or if a system built from this template decides such a waiver is allowed.
