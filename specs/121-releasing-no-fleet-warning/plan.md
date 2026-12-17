# Plan: docs/releasing.md says a copy made without --fleet gets a release PR, with a warning, not a failed run

## Technical context

- `docs/releasing.md` § Setting up on GitHub, the last paragraph: keep its first sentence (a `--fleet` copy needs `OPS_GH_TOKEN`), and replace the rest with what a copy without the secret sees: `release-pr.yml` still passes it, the shared conflict-sweep step logs a warning that the sweep was not started and the job goes on, so the release PR opens.
- Checked against chrisgriffin/workflows: `_reusable-release-pr.yml@v1` runs `dispatch-sweep@develop`, whose step exits 0 with a `::warning::` when the token is empty (workflows#69).
- `cli/github-setup.test.mjs` requires the section to name `` `OPS_GH_TOKEN` ``; the paragraph keeps it.
- Docs only: no test owed (`.agents/build.md` act path step 4's docs carve-out).

## Surfaces touched

- `docs/releasing.md` — the stale paragraph rewritten; no other doc in the repo carries the claim (grepped for "fails on every push", "skips itself", "no `release/next` PR opens").
- `cost` — none: no workflow, trigger, job name or ruleset change.
