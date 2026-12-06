# Tasks: Narrow CODEOWNERS to the paths that wait for the owner

- [x] T001 Failing test: `test-utils/codeowners.test.ts` holds CODEOWNERS to no `*`, every rule `@chrisgriffin`, every path existing, and the file listing itself
- [x] T002 `.github/CODEOWNERS` names only the paths in the success criteria
- [x] T005 `scripts/init.mjs` hands CODEOWNERS to the copy's owner and drops the rules for paths it removes; `cli/init-manifest.test.mjs` and `init-check.yml` check it
- [x] T003 Docs: `docs/testing.md` § What is tested
- [x] T004 The verify gate green
