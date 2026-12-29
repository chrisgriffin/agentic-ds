import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { test } from "node:test"
import { stripVTControlCharacters } from "node:util"

import { installed, system } from "./test-system.mjs"

// README § Comparing with Figma adds a `design` block to design-delta.json.
// The tests that copy the config into a folder of their own pass with it there.
test("#258 a system's own tests pass with a design block in its config", t => {
  const { dir, read, write } = system(t, [
    ".claude",
    ".design-delta",
    "components",
    "design-delta.json",
    "package.json",
    "scripts",
    "test-utils",
    "tokens",
    "types",
    "tsconfig.json",
    "vite.config.ts",
    "vitest.setup.ts",
  ])
  const config = JSON.parse(read("design-delta.json"))
  write(
    "design-delta.json",
    JSON.stringify({
      ...config,
      design: { provider: "figma", files: ["KEY"] },
    }),
  )
  for (const [passed, command, ...args] of [
    [
      /pass 1\b/,
      process.execPath,
      "--test",
      "--test-name-pattern=in badge's shape",
      "scripts/add-component.test.mjs",
    ],
    [
      /Tests +2 passed/,
      process.execPath,
      installed("vitest/vitest.mjs"),
      "run",
      "test-utils/contract-coverage.test.ts",
      "--coverage.enabled=false",
      "--testNamePattern=the edit hook blocks a fresh checkout",
    ],
  ]) {
    const run = spawnSync(command, args, {
      cwd: dir,
      encoding: "utf8",
      // Set, it makes a nested `node --test` skip every file and pass.
      env: { ...process.env, NODE_TEST_CONTEXT: undefined },
    })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    assert.match(stripVTControlCharacters(run.stdout), passed)
  }
})
