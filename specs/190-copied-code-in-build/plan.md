# Plan: The copied-code check runs in the build job alone

## Technical context

- `.github/workflows/init-check.yml` and `storybook-check.yml`: one `jscpd: false` line under `with:` in each.
- Test: `cli/github-setup.test.mjs` reads every pull-request job that calls `_reusable-node-ci.yml` and asserts only `build` keeps the check.

## Surfaces touched

- Workflows: two stubs gain an input that exists on `_reusable-node-ci.yml@develop` since chrisgriffin/workflows#170; no job or check name changes.
- `cost` — less: two jobs stop running jscpd on every pull request.
