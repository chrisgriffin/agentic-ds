import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { system } from "./test-system.mjs"

// `npm run ds` itself (#154): which command runs, and what it says when none
// can. Each command's own test is beside it.
const USAGE = {
  "add component": "npm run ds add component <name>",
  "add token": "npm run ds add token <id> <value> [<dark value>]",
  check: "npm run ds check",
  doctor: "npm run ds doctor",
}

// npm keeps a word that starts with a minus, so the usage says how to pass one.
const NOTE = {
  "add token":
    "  a negative value takes a -- first: npm run ds -- add token spacing.n4 -4px\n",
}

test("the ds script runs it", () => {
  const { scripts } = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  )
  assert.equal(scripts.ds, "node scripts/ds.mjs")
})

test("with no command it lists them all", t => {
  const { status, stdout } = system(t, []).ds([])
  assert.equal(status, 0)
  for (const usage of Object.values(USAGE)) assert.ok(stdout.includes(usage))
})

for (const args of [["add"], ["remove"], ["components", "add"]])
  test(`"${args.join(" ")}" is refused with the list`, t => {
    const { status, stderr } = system(t, []).ds(args)
    assert.equal(status, 1)
    assert.ok(stderr.startsWith(`✗ no command "${args.join(" ")}"\n`))
    for (const usage of Object.values(USAGE)) assert.ok(stderr.includes(usage))
  })

for (const [command, args] of [
  ["add component", []],
  ["add component", ["one", "two"]],
  ["add token", ["inset.2xl"]],
  ["add token", ["a.b", "a.c", "a.d", "a.e"]],
  ["check", ["now"]],
  ["doctor", ["now"]],
])
  test(`${command} with ${args.length} words after it says how to call it`, t => {
    const { status, stderr } = system(t, []).ds([
      ...command.split(" "),
      ...args,
    ])
    assert.equal(status, 1)
    assert.equal(stderr, `usage: ${USAGE[command]}\n${NOTE[command] ?? ""}`)
  })
