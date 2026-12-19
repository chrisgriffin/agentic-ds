# Plan

- `cli/test-folders.mjs`: `ROOT` and `tempDirEach(prefix, use)`, which wires `beforeEach`/`afterEach` for a fresh temp folder. `cli/test-git.mjs`: `gitIn(cwd, ...args)` and `wrappedGit(dir, script)`. Two modules, one job each, so neither is a catch-all. Both sit in `cli/`, which init removes from a created system and `package.json`'s `files` leaves out of the package; c8 counts them, and every line is reached.
- `cli/create-branch.test.mjs`'s `oldGit` becomes a `wrappedGit` script; its two "starts on main" checks become `startsOnMain(run)`.
- `cli/demo.test.mjs`: `setsUp(run, folder)` for the three "set up and ended on it" checks.
- `scripts/mcp.test.mjs`: `HANDSHAKE`, `OWN_TOOLS` and `callRequest(id, name, args)`.
- `scripts/update-skills.test.mjs`: `ACME_PKG`, `ACME_SKILL` and `arrivesAsAcme(system, read)`.
- `docs/testing.md` names the two modules.
