# Plan

Knip found 4 unused files and 2 unused exports. All 4 files are real entry points: the `components/*/index.ts` barrels (CLAUDE.md requires one per component, and `npm run mcp` reads them), `scripts/init.mjs` (run by the create command and `init-check.yml`) and `.claude/hooks/design-delta-verify.mjs` (wired in `.claude/settings.json`). `knip.json` declares them; Knip never reports an entry file's exports, so the barrels need nothing more. `scripts/init.mjs` drops its own entry from a copy's `knip.json`, since init deletes the script. `colored` in `cli/ui.mjs` is used only in its own file, so it loses `export`. `build-check.yml` passes `knip: true`. Knip is the stock tool (rung 6); nothing is built.

## Surfaces touched

- `knip.json` (new), `cli/ui.mjs`, `.github/workflows/build-check.yml`, `scripts/init.mjs` and its test in `cli/init-manifest.test.mjs`.
- the docs that name the gate: `CLAUDE.md`, `README.md`, `docs/architecture.md`, `docs/testing.md`, `.claude/skills/setup-system/SKILL.md`.
- cost: one Knip run per PR inside the existing build job.
