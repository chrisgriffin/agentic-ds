# Plan

## Design

- `cli/ui.mjs` gains `figmaStep(key)`, the one text both `cli/create.mjs` and `scripts/init.mjs` pass to `next()`. Both already import that module, and it is in the published package's `files`.
- `scripts/init.mjs` drops the block that writes `design.files`. Its `FIGMA_FILE_KEY` swap already reaches every file, so the README section uses that placeholder and a created project's README shows the real key.
- Everything else is an edit in place.

## Edge cases

- No key: no Figma step is printed, and the README keeps the placeholder. Test: `cli/init-manifest.test.mjs`.
- The engine renames the raw files `gather` plans: the printed `ingest` commands would be wrong. Test: the printed paths equal the installed engine's own plan.
- The last line of init's output must still name `/setup-system` (`init-check.yml` reads it). Test: the same file.
- The hook's baseline must not dirty a tree: `.gitignore`.

## Surfaces touched

- `README.md`: the engine range, the npm note, the Figma section, the flag, the agent layer
- `docs/architecture.md`: the engine range, `.design-delta/`, the init script, `AGENTS.md`
- `docs/testing.md`: the tests this changes and the init check
- `CLAUDE.md`: Code Connect, generated files
- `.claude/skills/setup-system/SKILL.md`: how a Figma key is set
- `.github/workflows/init-check.yml`: the lock entry it drops no longer exists under design-delta
- published create command: `--figma-file` prints the block instead of writing it
