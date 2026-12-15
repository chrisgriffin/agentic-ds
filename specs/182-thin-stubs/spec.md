# Spec: Make deploy-pages.yml and the npm publish thin stubs on shared workflow bodies

**Issue**: [#182](https://github.com/chrisgriffin/agentic-ds/issues/182)

## Overview

`deploy-pages.yml` (GitHub's own build and deploy pair) and `publish.yml` (the create command's npm publish) are the two workflow files that are not thin stubs. [chrisgriffin/workflows#164](https://github.com/chrisgriffin/workflows/pull/164) adds a `build / ci` check that fails any such file, `_reusable-deploy-pages.yml`, and `npm_provenance` with a `workflow_dispatch` republish on `_reusable-create-github-release.yml`. `publish.yml` was a file of its own only so `scripts/init.mjs` could delete it from a created copy.

## User scenarios

- A push to `main` builds the tokens and the Storybook and deploys them to Pages, as before.
- A merged release or hotfix publishes `create-agentic-ds` to npmjs with provenance; a dispatch from `main` publishes again, skipped when the registry has the version.
- A created system's release stub tags and releases, and publishes nothing.

## Functional requirements

- FR-001: `deploy-pages.yml` calls `_reusable-deploy-pages.yml` with `build_command: npm run build:tokens && npm run build-storybook` and `path: storybook-static`, granting `contents: read`, `pages: write`, `id-token: write`, in the `pages` concurrency group.
- FR-002: `publish.yml` is deleted; `create-github-release.yml` takes `workflow_dispatch`, lets a dispatch through its job `if:`, grants `contents: write` and `id-token: write`, and passes `npm_registry_url: https://registry.npmjs.org`, `npm_scope: ""`, `npm_provenance: true` and `NPM_TOKEN`.
- FR-003: The publish lines sit between `# init` and `# /init` lines; `scripts/init.mjs` strips every such passage from a copy's workflows, marker lines included.
- FR-004: `init-check.yml`, `cli/pack.test.mjs`, `cli/init-manifest.test.mjs`, `cli/agent-skills.test.mjs` and `cli/github-setup.test.mjs` pin the new truth; the docs name no `publish.yml`.

## Success criteria

- [x] `deploy-pages.yml` is a thin stub on `_reusable-deploy-pages.yml` with the same build command and path
- [x] `publish.yml` is gone, and `create-github-release.yml` publishes the create command to npmjs with `NPM_TOKEN` and provenance, on a merged release or a dispatch from `main`
- [x] A created copy's `create-github-release.yml` has no `npm_registry_url`, `npm_provenance` or `NPM_TOKEN`, so it publishes nothing
- [x] **Runnable:** `node --test cli/pack.test.mjs cli/init-manifest.test.mjs cli/agent-skills.test.mjs` passes
- [x] `npm run verify` and `npx --yes knip@6.46.1` pass

## Out of scope

- The Pages 404 ([#137](https://github.com/chrisgriffin/agentic-ds/issues/137), repo settings) and the npm 404 ([#138](https://github.com/chrisgriffin/agentic-ds/issues/138), the token).
- `specs/` history and `CHANGELOG.md`.
