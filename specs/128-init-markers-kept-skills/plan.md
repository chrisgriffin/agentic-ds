# Plan: the kept-skills test fails on any marker init strips, init:fleet included

## Technical context

- `scripts/init.mjs` strips `<!-- init -->…<!-- /init -->` and `<!-- init:fleet -->…<!-- /init:fleet -->` from every `.md` file.
- `cli/agent-skills.test.mjs` loops over the kept skills and `setup-system`; "init leaves it whole" lists `<!-- init -->` among the strings a skill must not carry.
- Add, in the same loop, `${name}: no init marker of any kind`, asserting the skill does not match `/<!--\s*\/?init(?::[\w-]+)?\s*-->/`, so a later `init:<kind>` is covered too.
- Add one test reading `scripts/init.mjs` and asserting that pattern matches every marker its source names, so the pattern and init cannot drift apart. `cli/` and `scripts/init.mjs` both leave a copy together, so the read always finds the file.
- Drop `<!-- init -->` from "init leaves it whole": the new test supersedes it (`.agents/build.md` § Build minimal, rung 2).
- No new dependency: `node:test` and `node:assert` only.

## Surfaces touched

- `cli/agent-skills.test.mjs` — the new tests, and the superseded entry removed.
- `docs/testing.md` — its `cli/agent-skills.test.mjs` entry named only the `init` marker; it now says any init marker, `init:fleet` included.
- `cost` — none: no workflow, trigger, job name or ruleset change.
