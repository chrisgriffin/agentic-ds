# Tasks

## Phase 1: Red

- [x] T001 `#119` tests fail on `develop`'s config: `design-delta.json` has a `tokens/token-unreferenced` exemption and the rule is not `warn`; the `#35` tests expect each unused semantic token as a `warn` finding and none from a primitive; the `#85` test expects a copy with `button` and `card` removed to verify green with no exemption added; the setup-skill test expects step 6 to add no exemption; a semantic token added after the token build is a `tokens/token-unemitted` warning, and steps 7 and 8 keep only the two unused-token rules' warnings.

## Phase 2: Build

- [x] T002 `design-delta.json`: `tokens/token-unreferenced` and `tokens/token-unemitted` at `warn`, primitives still ignored, `exemptions` block removed, `_doc` updated.
- [x] T003 `.claude/skills/setup-system/SKILL.md` steps 6, 7 and 8.
- [x] T004 `README.md` § Tokens.
- [x] T005 `docs/testing.md` lines for `#35`, `#85`, `#116` and `#119`.

## Phase 3: Green

- [x] T006 `! grep -q "Template headroom" design-delta.json` exits 0, `npm run verify` and `npx --yes knip@6.46.1` are green.
