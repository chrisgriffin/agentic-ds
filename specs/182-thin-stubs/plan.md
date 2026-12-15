# Plan: Make deploy-pages.yml and the npm publish thin stubs on shared workflow bodies

## Technical context

- `.github/workflows/deploy-pages.yml`: one `pages` job, a `uses:` call on `_reusable-deploy-pages.yml@develop`, with the build command and path it ran before; the stub keeps the triggers, grants and concurrency group.
- `.github/workflows/create-github-release.yml`: `workflow_dispatch`, `id-token: write`, the `with:` publish inputs and the `NPM_TOKEN` secret, each inside a `# init` ... `# /init` pair; the job `if:` lets a dispatch through (the body's own `if:`s pick the release or the republish job).
- `scripts/init.mjs`: exports `YAML_INIT` and strips it from every file under `.github/workflows/`, beside the `<!-- init -->` Markdown pass; `publish.yml` leaves the `removed` list.
- `init-check.yml`: both #79 checks read the copy's `create-github-release.yml` for a publish input, the token or a marker, instead of `publish.yml`'s presence.
- Tests: `cli/pack.test.mjs` (only the release stub publishes, with the npmjs inputs, token, provenance and dispatch), `cli/init-manifest.test.mjs` (both copies' stub is the template's less its `# init` passages; the pattern strips at any indent and nothing else; the nameless-workflow case moves to `init-check.yml`), `cli/agent-skills.test.mjs` (`REMOVED`), `cli/github-setup.test.mjs` (the Pages stub).
- Docs: `docs/releasing.md`, `docs/architecture.md`, `docs/testing.md`, `README.md`. `CLAUDE.md`'s `deploy-pages.yml` line stays true.

## Surfaces touched

- Workflows: `deploy-pages.yml`'s check names become `pages / build` and `pages / deploy`; no ruleset requires either. Merges after chrisgriffin/workflows#164, which adds the bodies and inputs.
- `cost` — none: the same jobs run on the same triggers, plus a manual dispatch.
