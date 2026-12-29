# Spec: install the shared configs as @chrisgriffinio/config

Issue: [#261](https://github.com/chrisgriffin/agentic-ds/issues/261)

## Problem

The template installs the shared configs from npm as `cg-config`, which gets no more releases and prints a deprecation warning on every install, here and in each system made from the template.

## Success criteria (the issue's Done means, verbatim)

1. `package.json` takes `@chrisgriffinio/config` from the npm registry at 1.3.0 or later, and `cg-config` is gone from it and from `package-lock.json`.
2. Prettier, ESLint and TypeScript read their base from `@chrisgriffinio/config`: the `prettier` line in `package.json`, `eslint.config.mjs` and `tsconfig.json`.
3. `README.md`, `docs/architecture.md`, `docs/testing.md`, `docs/adr/ADR-003-engine-from-the-registry.md` and `.claude/skills/setup-system/SKILL.md` name `@chrisgriffinio/config`.
4. `npm ci` passes on npm 12 with no `allow-git` setting.
5. **Runnable:** `grep -q '"@chrisgriffinio/config"' package.json && ! git grep -q 'cg-config' -- ':!CHANGELOG.md'` exits 0. It exits 1 on `develop` today.

## Constraints

- No formatting, lint or type rule changes.
