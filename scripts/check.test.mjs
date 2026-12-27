import assert from "node:assert/strict"
import { chmodSync, mkdirSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

import { system } from "./test-system.mjs"

// `npm run ds check` (#154), in a folder whose `verify` is small steps and
// whose `npx`, first on the path, stands in for Knip's download.
function setup(t, { verify, knip = 0 }) {
  const { at, write, ds } = system(t, [])
  write("package.json", JSON.stringify({ scripts: { verify } }))
  mkdirSync(at("bin"))
  write("bin/npx", `#!/bin/sh\necho "npx $*" >> ran\nexit ${knip}\n`)
  chmodSync(at("bin/npx"), 0o755)
  return ds(["check"], {
    PATH: `${at("bin")}${path.delimiter}${process.env.PATH}`,
  })
}

test("runs each step of verify, then Knip", t => {
  const { status, stdout } = setup(t, { verify: "echo one && echo two" })
  assert.equal(status, 0)
  assert.match(
    stdout,
    /^echo one … ✓ [\d.]+s\necho two … ✓ [\d.]+s\nnpx --yes knip@\S+ … ✓ [\d.]+s\n\n✓ all 3 steps passed\n$/,
  )
})

test("a step that fails stops no other, and is named with its output", t => {
  const { status, stdout } = setup(t, {
    verify: "echo broken >&2; exit 3 && echo two",
    knip: 1,
  })
  assert.equal(status, 1)
  assert.match(stdout, /exit 3 … ✗ [\d.]+s\n\nbroken\n/)
  assert.match(stdout, /echo two … ✓/)
  assert.match(
    stdout,
    /✗ 2 of 3 steps failed: echo broken >&2; exit 3, npx --yes knip@\S+\n$/,
  )
})
