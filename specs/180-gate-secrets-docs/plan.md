# Plan: docs/releasing.md names the secrets the Evaluator gate stub passes

## Technical context

- `docs/releasing.md` § Setting up on GitHub, the `--fleet` paragraph: name the four secrets from `evaluator-gate.yml`'s `secrets:` block; say, per chrisgriffin/workflows' `_reusable-evaluator-gate.yml` at `develop`, that with no App pair the body logs a warning and, since this stub passes no `OPS_GH_TOKEN`, has no token to read its script, so the job goes red on every PR (`pr-loop-gate`'s first step exits 1); name `OPS_GH_TOKEN` as `claude-mention.yml`'s secret; drop the `TARGET_TOKEN` sentence.
- `cli/github-setup.test.mjs` checks only the release stubs' secrets, which the paragraph does not touch.

## Surfaces touched

- `docs/releasing.md`.
- `cost` — none: no workflow, trigger, job name or ruleset change.
