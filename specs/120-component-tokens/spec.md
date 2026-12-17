# Spec: A system can opt into component tokens, and an unused one fails the gate

**Issue**: [#120](https://github.com/chrisgriffin/agentic-ds/issues/120)

## Overview

The token source has two tiers today: primitives, which never ship, and semantic tokens, the only names a component may use. A system built from this template should be able to opt into a third tier, component tokens: tokens that belong to one component (a button's background) and alias a semantic token. A component token exists only for its component, so one that no component stylesheet uses is an error that fails the gate. A system that adds no component tokens builds, audits and passes the gate exactly as it does on `develop`.

The owner decided both halves on [#118](https://github.com/chrisgriffin/agentic-ds/pull/118): component tokens are an option, and an unreferenced one is an error, while unused primitive and semantic tokens are only warnings (that half is #119).

## User scenarios

- An owner wants the button's background to have its own name. They add `tokens/json/components/button.json` with `button.bg` aliasing `{color.accent.default}`, build, and use `var(--ads-button-bg)` in `button.module.css`. The token ships as `--ads-button-bg` and follows the theme.
- They later stop using it in the stylesheet but leave the token. `npm run verify` fails, naming `button.bg`.
- Another owner never adds a component token. Nothing about their build, audit or gate changes.

## Functional requirements

- FR-001: `tokens/json/components/` is an optional tier, read after primitives and semantics; a copy that has deleted the folder builds as one with it empty.
- FR-002: every component token's `$value` is one alias of a semantic token. A literal, an alias of a primitive or of another component token, or an id another tier already holds stops the build, naming the token.
- FR-003: `npm run build:tokens` emits each component token in `tokens/css/tokens.css` as `--ads-<id>`, a `var()` of the semantic token it aliases, so it follows the theme.
- FR-004: the build manifest gives a component token its semantic token's resolved value in each theme, so the Tokens page and the contrast test read the right dark value.
- FR-005: a component token that no `components/**/*.css` stylesheet uses fails `npm test`, and so `npm run verify`, naming the token.

## Success criteria

The issue's `Done means`, verbatim:

1. The token source has an optional component tier whose tokens alias semantic tokens and reach `tokens/css/tokens.css`. **Runnable:** `ls tokens/json | grep -c components` prints 1 (prints 0 on `develop`; the work adds the tier).
2. A component token that no component stylesheet uses fails `npm run verify`, and a test proves it.
3. A system with no component tokens builds, audits and passes `npm run verify` as it does on `develop`.
4. CLAUDE.md, README § Tokens and the `agentic-ds-add-token` skill describe when to add a component token.

## Out of scope

- A per-source severity in the design-delta engine: an engine change in another repo. The check here is this repo's own.
- The severity of unused primitive and semantic tokens, and the `exemptions` list (#119).
- Shipping an example component token: the template's three examples keep binding semantic tokens, so the tier starts empty.
