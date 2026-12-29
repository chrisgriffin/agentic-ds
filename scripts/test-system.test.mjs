import { test } from "node:test"

import { installed, runsIn, system } from "./test-system.mjs"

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
  runsIn(dir, [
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
  ])
})
