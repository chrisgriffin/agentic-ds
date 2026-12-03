# Tasks

## Phase 1: Red

- [x] T001 `grep -c "exemptions" docs/adr/ADR-004-component-tokens.md` prints `1` on `develop`.

## Phase 2: Build

- [x] T002 `docs/adr/ADR-004-component-tokens.md`: Context states the engine's single severity as the position when this was decided; Consequences say how the repo's check and `tokens/component-token-unreferenced` relate, why both stay, and what would make that worth revisiting, naming no exemption list.
- [x] T003 `README.md` § Tokens: the component-token paragraph says `npm run drift:verify` fails on an unused component token too, pointing at ADR-004; the primitive-tier bullet names `tokens/token-unreferenced`.

## Phase 3: Green

- [x] T004 The runnable line prints `0`, and `npm run verify` and knip are green.

## Phase 4: Surfaces

- [x] T005 No other doc carries the stale claims (grep above).
- [x] T006 `cost` — none.
