# Spec: The README and ADR-004 say what fails, and what a waiver lets through, when a component and its tokens are removed

## Overview

README § Tokens says removing a component leaves the tokens only it used as warnings. That holds for semantic tokens, not for the component's own component-tier tokens, which fail the gate in `tokens/scripts/component-tokens.test.mjs` and under `tokens/component-token-unreferenced`. Primitives are never in question: `tokens/token-unreferenced` ignores `tokens/json/primitives/*`, so an unused primitive is not reported at all. ADR-004's Consequences say a waiver goes "under" two rules without naming where in `design-delta.json` it is written, leave out a waiver keyed by `tokens/component-token-unreferenced` itself, and say the fixture test in `test-utils/contract-coverage.test.ts` misses only a one-token waiver, when a narrower `ignorePrefixes` or a one-file `ignoreSources` gets past it too.

## User scenarios

- The owner of a copy deletes a component. Reading the README, they learn its component tokens fail the gate until deleted, and only the semantic tokens it alone used turn into warnings, one its component tokens alias only once they are deleted.
- A maintainer weighing whether the repo's own component-token test can go reads in ADR-004 exactly which `design-delta.json` settings the fixture test catches and which slip past it.

## Functional requirements

- FR1: README § Tokens states that a removed component's own component-tier tokens fail the gate, naming `tokens/scripts/component-tokens.test.mjs` and `tokens/component-token-unreferenced`, and that only semantic tokens it alone used become warnings, a semantic token one of its component tokens aliases only once that component token is deleted. (Corrected in review: this first said primitive and semantic tokens become warnings, but `design-delta.json` scopes primitives out of both `warn` rules, so a primitive is never reported.)
- FR2: ADR-004 names the top-level `exemptions` block of `design-delta.json`, keyed by rule id, as where a one-token waiver goes, and says an entry keyed by `tokens/component-token-unreferenced`, `tokens/token-unreferenced` or `tokens/token-unemitted` waives a component token.
- FR3: ADR-004 says which settings the fixture catches (the rule turned off; an `ignoreSources` glob over `tokens/json/components/*`) and which get past it (anything naming real tokens, components or files one by one, however many: a one-token waiver; an `ignorePrefixes` naming components; an `ignoreSources` naming files). (Corrected in review: this first said an `ignorePrefixes` could cover the whole tier, but a component token's id carries no tier word, so no prefix does.)
- Every claim matches design-delta 0.31.0's behaviour, checked by running the engine on a fixture copy.

## Success criteria

- [ ] README § Tokens says a removed component's own component-tier tokens fail the gate, and that only semantic tokens it alone used become warnings.
- [ ] ADR-004 names the place in `design-delta.json` a one-token waiver goes, and covers a waiver keyed by `tokens/component-token-unreferenced` as well as the two rules it names today.
- [ ] ADR-004 says which `design-delta.json` settings get past `test-utils/contract-coverage.test.ts`'s fixture, a narrower `ignorePrefixes` or a one-file `ignoreSources` included.
- [ ] **Runnable:** `grep -c "leaves the tokens only it used" README.md` prints `0` (prints `1` on `develop` until this lands).
