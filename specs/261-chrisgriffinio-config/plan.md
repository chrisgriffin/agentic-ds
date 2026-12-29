# Plan: #261

Swap the devDependency `cg-config@^1.2.0` for `@chrisgriffinio/config@^1.3.0` with `npm install`, which rewrites `package-lock.json`. The new package has the same three exports (`./eslint`, `./prettier`, `./tsconfig.json`), so each consumer changes only its specifier. Rename the package in the five docs the issue lists.

## Surfaces touched

- Fleet surfaces: none published; the package's own `dist/` does not carry the configs.
- `CLAUDE.md` § Architecture: no row touched.

## Design

No new file. Reuses the existing exports of the renamed package.

## Edge cases

- The new package's rules differ: `npm run verify` (Prettier, ESLint, typecheck) must pass with no file reformatted.
- A git-sourced entry in the lockfile: `npm ci` on npm 12 proves none.
