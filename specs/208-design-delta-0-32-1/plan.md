# Plan

## Design

- The settings commands name the hook as `node "$CLAUDE_PROJECT_DIR"/.claude/hooks/design-delta-verify.mjs`. The hook changes to the project root itself, but node must first find the file, which a relative path does not do from a subfolder.
- The committed `[]` baseline and the test that holds it go, once the fresh-checkout test passes without them.

## Edge cases

- A first edit from a subfolder: the same test, run from both folders.
- A clean first edit: it must exit 0. Same file.
- The hook killed between its write and its rename leaves a `.tmp` file: the ignore pattern covers it. Test: the same file, with `git check-ignore`.
- The hook now writes its baseline in this checkout, so the audit tests' copies drop it with the engine's other output. Test: `cli/init-manifest.test.mjs`.

## Surfaces touched

- `README.md`: the engine range, the agent layer
- `docs/architecture.md`: the engine range, the agent layer, `.design-delta/`
- `docs/testing.md`: the hook tests
- `CLAUDE.md`: the agent layer
