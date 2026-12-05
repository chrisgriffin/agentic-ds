import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

// The build runs on a PR, never again on the push that lands it. A release
// PR's own run already tested the tree that merges into main, so a push run
// repeated the whole build on that tree (#157; ops#2870 measured the same repeat in
// ops). FILES lists every workflow that had that push trigger.
const onBlock = text => {
  const start = text.indexOf("\non:")
  const rest = text.slice(start + 1)
  const end = rest.slice(1).search(/\n[a-z_]+:/)
  return end === -1 ? rest : rest.slice(0, end + 1)
}
const FILES = ["build-check.yml"]

for (const f of FILES)
  test(`${f} runs on pull requests, not on a push`, () => {
    const on = onBlock(readFileSync(`.github/workflows/${f}`, "utf8"))
    assert.match(on, /\n {2}pull_request:/)
    assert.doesNotMatch(on, /\n {2}push:/)
  })
