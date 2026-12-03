# Spec: unused primitive and semantic tokens are drift warnings, with no exemption list

**Issue**: [#119](https://github.com/chrisgriffin/agentic-ds/issues/119)

## Overview

`design-delta.json` runs `tokens/token-unreferenced` at `review`, ignores `tokens/json/primitives/*`, and carries 27 `accepted` "Template headroom" exemptions, one per semantic token no example component uses. `/setup-system` step 6 adds another for each token a removed example leaves unused. The owner's ruling on #118 is that an unreferenced primitive or semantic token should only be a warning. This change sets the rule to `warn`, keeps ignoring the primitive tier, and drops the exemption list.

## User scenarios

- Someone creates a system from the template and runs `npm run drift:audit`: each unused semantic token is listed as a warning, and `npm run verify` stays green.
- They remove the `button` and `card` examples in `/setup-system`: the tokens only those used become warnings, and `design-delta.json` gains no entry.
- They add a semantic token and use it nowhere: the audit lists it as a warning, as it lists the rest.

## Functional requirements

- FR-001: `design-delta.json` sets `tokens/token-unreferenced` to `warn`, keeping `ignoreSources: ["tokens/json/primitives/*"]`, so an unaliased primitive is still not reported and an unused semantic token is a warning.
- FR-002: `design-delta.json` holds no `exemptions` entry for `tokens/token-unreferenced`.
- FR-003: `/setup-system` step 6 adds no exemption when an example is removed; step 7 and step 8 no longer expect or list one.
- FR-004: README § Tokens describes unused tokens as warnings, and says the primitive tier stays ignored.
- FR-005: the `#35`, `#85` and `#116` tests, and their lines in `docs/testing.md`, hold the new behaviour.

## Success criteria

- [ ] An unused primitive or semantic token never fails `npm run verify`, and the drift audit shows each unused semantic token as a warning.
- [ ] `design-delta.json` holds no `tokens/token-unreferenced` exemption. **Runnable:** `! grep -q "Template headroom" design-delta.json` exits 0 (exits 1 on `develop`, where 27 entries match).
- [ ] Removing an example component in `/setup-system` adds no exemption, and README § Tokens describes unused tokens as warnings.

## Out of scope

- Reporting unused primitives: turning them on adds a warning for every spare ramp step; they stay ignored.
- Component tokens, which should be errors when unused: #120.
