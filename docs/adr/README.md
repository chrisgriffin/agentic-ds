# Decision records

This folder records the decisions this repo's own PRs implement, so each one
travels with the code it shaped.

Each record is `ADR-NNN-<slug>.md`, numbered in order within this repo. It
opens with YAML frontmatter carrying `status` (`proposed`, `accepted`,
`superseded` or `deprecated`), `date`, and `superseded-by: ADR-NNN` when it
has a successor; then `# ADR-NNN: <title>`; then `## Context`,
`## Decision` and `## Consequences`, in that order.

## Records

| ADR                                              | Date       | Status   | Decision                                                                                                    |
| ------------------------------------------------ | ---------- | -------- | ----------------------------------------------------------------------------------------------------------- |
| [ADR-001](./ADR-001-semantic-tokens-ship.md)     | 2026-11-07 | accepted | Only the semantic tier, and the component tier ADR-004 adds, ships as CSS; primitives are inlined at build. |
| [ADR-002](./ADR-002-contract-is-the-source.md)   | 2026-11-07 | accepted | A component is one directory, and its contract is the source of truth.                                      |
| [ADR-003](./ADR-003-engine-from-the-registry.md) | 2026-11-10 | accepted | The design-delta engine comes from the public npm registry, on a caret range.                               |
| [ADR-004](./ADR-004-component-tokens.md)         | 2026-12-02 | accepted | A component token is an opt-in alias of a semantic token, and an unused one fails the gate.                 |
