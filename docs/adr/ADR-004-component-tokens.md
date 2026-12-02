---
status: accepted
date: 2026-12-02
---

# ADR-004: A system can opt into component tokens, each one alias of a semantic token, and an unused one fails the gate

## Context

[ADR-001](./ADR-001-semantic-tokens-ship.md) made the semantic tier the only one that ships, so a component binds semantic names and a primitive never reaches the CSS. A system built from this template can want a name one component owns (a button's background) that a theme or a brand changes apart from the semantic layer. The owner decided on [#118](https://github.com/chrisgriffin/agentic-ds/pull/118) that component tokens are an option, and that one nothing uses is an error, while an unused primitive or semantic token is only a warning (#119).

The design-delta engine gives `tokens/token-unreferenced` one severity for every tier, so it cannot fail on an unused component token and only warn on the rest. A per-source severity would be an engine change in another repo; Terrazzo's lint has no unused-token rule. [#120](https://github.com/chrisgriffin/agentic-ds/issues/120) has the options.

## Decision

`tokens/json/components/` is an optional third tier, shipped empty. Each component token's `$value` is exactly one alias of a semantic token; `tokens/scripts/source.mjs` refuses a literal, an alias of a primitive or of another component token, a `$extensions.mode` of its own, an id that does not start with its file's component name, and a component named for a primitive or semantic group. The build leaves a component token as Terrazzo writes an alias, `--ads-<id>: var(--ads-<semantic>)`; the loader gives it its semantic token's modes, each the same alias, so it is declared again under every mode selector and follows a theme set on any element, not only the root, and the build manifest gives it the semantic token's resolved values. `tokens/scripts/component-tokens.test.mjs` fails `npm test`, and so `npm run verify`, on a component token no `components/**/*.css` stylesheet uses. Primitives still never ship. This amends [ADR-001](./ADR-001-semantic-tokens-ship.md)'s Decision, which now names the component tier.

## Consequences

A component token is one more name between a component and the semantic layer, so a theme can move one component without touching the others; it cannot hold a value of its own, so every value still starts as a primitive. The check is this repo's, not the engine's, so no `exemptions` entry covers it: an unused component token is used or deleted. `tokens/scripts/tokens.test.mjs` now allows one `var()` in the built CSS, a component token's alias. A per-source severity in the engine would let `design-delta.json` carry the check instead, and is the reason to revisit.
