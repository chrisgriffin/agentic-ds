# Spec: docs/architecture.md describes specs/ once, as folders retired after their change ships

**Issue**: [#198](https://github.com/chrisgriffin/agentic-ds/issues/198)

## Overview

`docs/architecture.md` § Everything else in the repo has two consecutive `specs/` bullets: "the Spec Kit spec, plan and tasks behind each build" and "the spec, plan and tasks behind each change, one folder per change". PRs #193 and #194 retired the finished spec folders, and `develop` has no `specs/` directory, so the page sends a reader to a build history that is not there.

## User scenarios

- A reader of the page learns that a spec folder exists only while its change is in flight, and does not look for a history of finished specs.

## Functional requirements

- FR-001: The section has one `specs/` bullet.
- FR-002: That bullet says a spec folder exists while its change is in flight and is retired after it ships.

## Success criteria

- [ ] `docs/architecture.md` has one `specs/` bullet, saying a spec folder exists while its change is in flight and is retired afterwards.
- [ ] **Runnable:** `grep -c "behind each build" docs/architecture.md` prints 0 (it prints 1 today).

## Out of scope

- How or when spec folders are retired; init's removal of `specs/`.
