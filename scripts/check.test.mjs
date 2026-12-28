import assert from "node:assert/strict"
import { chmodSync, mkdirSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

import { system } from "./test-system.mjs"

// `npm run ds check` (#154), in a folder whose `verify` is small steps and
// whose `npx`, first on the path, stands in for Knip's download.
function setup(t, { verify, scripts, knip = 0 }) {
  const { at, write, read, ds } = system(t, [])
  write("package.json", JSON.stringify({ scripts: { ...scripts, verify } }))
  mkdirSync(at("bin"))
  write("bin/npx", `#!/bin/sh\necho "npx $*" >> ran\nexit ${knip}\n`)
  chmodSync(at("bin/npx"), 0o755)
  const PATH = `${at("bin")}${path.delimiter}${process.env.PATH}`
  return { ...ds(["check"], { PATH }), read }
}

test("runs each step of verify, and Knip", t => {
  const { status, stdout } = setup(t, { verify: "echo one && echo two" })
  assert.equal(status, 0)
  assert.match(
    stdout,
    /^echo one … ✓ [\d.]+s\necho two … ✓ [\d.]+s\nnpx --yes knip@\S+ … ✓ [\d.]+s\n\n✓ all 3 steps passed\n$/,
  )
})

test("#242 the steps that only read files run at the same time, between the token build and the tests", t => {
  // Each reading step ends only once the other has started.
  const meet = (own, other) =>
    `echo ${own} >> ran; touch ${own}; for i in $(seq 100); do [ -e ${other} ] && exit 0; sleep 0.1; done; exit 1`
  const { status, stdout, read } = setup(t, {
    verify:
      "npm run build:tokens && npm run typecheck && npm run lint && npm test",
    scripts: {
      "build:tokens": "echo build >> ran",
      typecheck: meet("types", "lint"),
      lint: meet("lint", "types"),
      test: "echo test >> ran",
    },
  })
  assert.equal(status, 0, stdout)
  assert.match(stdout, /✓ all 5 steps passed\n$/)
  const ran = read("ran").trim().split("\n")
  assert.equal(ran[0], "build")
  assert.equal(ran.at(-1), "test")
  assert.equal(ran.length, 5)
})

test("#242 a reading step after one that writes waits for it", t => {
  const { status, stdout, read } = setup(t, {
    verify:
      "npm run typecheck && npm run build:tokens && npm run lint:styles && npm test",
    scripts: {
      typecheck: "echo types >> ran",
      "build:tokens": "sleep 0.5; echo build >> ran",
      "lint:styles": "echo styles >> ran",
      test: "echo test >> ran",
    },
  })
  assert.equal(status, 0, stdout)
  const ran = read("ran").trim().split("\n")
  assert.deepEqual(ran.slice(0, 2), ["types", "build"])
  assert.match(
    ran.slice(2, 4).sort().join("\n"),
    /^npx --yes knip@\S+\nstyles$/,
  )
  assert.equal(ran[4], "test")
})

test("a step that fails stops no other, and is named with its output", t => {
  const { status, stdout } = setup(t, {
    verify: "echo broken >&2; exit 3 && npm run lint && npm run typecheck",
    scripts: { lint: "echo untidy; exit 1", typecheck: "echo fine" },
    knip: 1,
  })
  assert.equal(status, 1)
  assert.match(stdout, /exit 3 … ✗ [\d.]+s\n\nbroken\n/)
  assert.match(stdout, /npm run lint … ✗ [\d.]+s\n[^✗✓]*\nuntidy\n/)
  assert.match(stdout, /npm run typecheck … ✓/)
  assert.match(
    stdout,
    /✗ 3 of 4 steps failed: echo broken >&2; exit 3, npm run lint, npx --yes knip@\S+\n$/,
  )
})
