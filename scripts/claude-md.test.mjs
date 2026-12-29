import assert from "node:assert/strict"
import { mkdirSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { overLimits } from "./claude-md.mjs"
import { system } from "./test-system.mjs"

test("CLAUDE.md is inside the limits CI holds it to", () => {
  assert.deepEqual(
    overLimits(fileURLToPath(new URL("..", import.meta.url))),
    [],
  )
})

for (const [why, budget, text, found] of [
  ["a file inside both limits", '"20"', "short\nlines\n", []],
  [
    "a file over its budget, in bytes and not characters",
    '"20"',
    "→→→→→→→",
    ["CLAUDE.md is 21 bytes, over its budget of 20"],
  ],
  [
    "a long line, by its number",
    "9000",
    `one\n${"x".repeat(401)}\n${"x".repeat(400)}\n`,
    ["CLAUDE.md:2 is 401 characters, over 400"],
  ],
  ["a table row of any length", "9000", `| ${"x".repeat(401)} |\n`, []],
  [
    "a line in code points and not UTF-16 units",
    "9000",
    `${"😀".repeat(400)}\n${"😀".repeat(401)}\n`,
    ["CLAUDE.md:2 is 401 characters, over 400"],
  ],
  ["any file, with no budget set", '""', "x".repeat(401), []],
])
  test(`overLimits: ${why}`, t => {
    const { dir, at, write } = system(t, [])
    mkdirSync(at(".github/workflows"), { recursive: true })
    write(
      path.join(".github/workflows/build-check.yml"),
      `    with:\n      claude_md_budget: ${budget}\n`,
    )
    write("CLAUDE.md", text)
    assert.deepEqual(overLimits(dir), found)
  })
