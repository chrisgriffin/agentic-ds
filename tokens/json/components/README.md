# Component tokens

The optional third tier (#120): a token that belongs to one component, one
file per component (`badge.json`), each token's id starting with the
component's name (`badge.bg`) and its `$value` exactly one alias of a
semantic token (`"{color.surface.primary.default}"`). It ships as `--ads-badge-bg`, a
`var()` of the semantic token, declared again in each block that changes
that token, so it follows the theme, and reduced motion, wherever they apply.

The template ships this tier empty. Add a component token only when a
component needs a name of its own that a theme or a brand will change apart
from the semantic layer; otherwise a component uses the semantic token
directly. A component token that no component stylesheet uses fails
`npm run verify` (`tokens/scripts/component-tokens.test.mjs`). README § Tokens
has the rest.
