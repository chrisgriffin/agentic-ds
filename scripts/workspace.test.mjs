import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { stripVTControlCharacters } from "node:util"

import { loadConfigFromFile } from "vite"

import { installed, system } from "./test-system.mjs"

// A system inside an npm workspace (#249), where npm installs the shared
// packages in a folder above it. `build:package`, `ds doctor` and the `ds add`
// commands are held to it beside their own tests; here are Storybook's config
// and the tests a system carries.
const inWorkspace = (t, entries) =>
  system(
    t,
    ["package.json", "design-delta.json", "components", "tokens", ...entries],
    { workspace: true },
  )

const STORYBOOK = [".storybook", "terrazzo.config.mjs"]
const storybookConfig = async dir => {
  const { config } = await loadConfigFromFile(
    { command: "build", mode: "production" },
    path.join(dir, ".storybook/main.ts"),
    dir,
  )
  return config.viteFinal({})
}

test("#249 Storybook's config finds design-delta where a workspace installs it", async t => {
  const { dir } = inWorkspace(t, STORYBOOK)
  const { define } = await storybookConfig(dir)
  assert.ok(Array.isArray(JSON.parse(define.__DRIFT_AUDIT__).findings))
})

// npx, asked for a package that is not there, downloads the latest and runs it.
test("#249 with no design-delta installed, Storybook says so and downloads none", async t => {
  const { dir, at, has, uninstall } = inWorkspace(t, STORYBOOK)
  uninstall()
  mkdirSync(at("node_modules"))
  symlinkSync(installed("@terrazzo"), at("node_modules/@terrazzo"))
  // An npx that leaves a mark and answers as design-delta would.
  mkdirSync(at("bin"))
  writeFileSync(
    at("bin/npx"),
    `#!/bin/sh\ntouch "${at("npx-ran")}"\necho '{"findings":[]}'\n`,
    { mode: 0o755 },
  )
  const { PATH } = process.env
  t.after(() => (process.env.PATH = PATH))
  process.env.PATH = `${at("bin")}${path.delimiter}${PATH}`
  await assert.rejects(
    storybookConfig(dir),
    /design-delta is not installed.*npm install/,
  )
  assert.ok(!has("npx-ran"), "npx ran")
})

test("#249 a system's own tests run in a workspace", t => {
  const { dir } = inWorkspace(t, [
    ".claude",
    ".storybook",
    "scripts",
    "test-utils",
    "types",
    "terrazzo.config.mjs",
    "tsconfig.json",
    "tsconfig.package.json",
    "vite.config.ts",
    "vitest.setup.ts",
  ])
  // One test for each way a test reaches the installed packages: a copy the
  // commands run in, the packages by name, and design-delta itself.
  for (const [passed, command, ...args] of [
    [
      /pass 2\b/,
      process.execPath,
      "--test",
      "--test-name-pattern=in badge's shape|a project imports every",
      "scripts/add-component.test.mjs",
      "scripts/build-package.test.mjs",
    ],
    [
      /Tests +1 passed/,
      process.execPath,
      installed("vitest/vitest.mjs"),
      "run",
      "test-utils/contract-coverage.test.ts",
      "--coverage.enabled=false",
      "--testNamePattern=a component with no contract",
    ],
  ]) {
    const run = spawnSync(command, args, {
      cwd: dir,
      encoding: "utf8",
      // Set, it makes a nested `node --test` skip every file and pass.
      env: { ...process.env, NODE_TEST_CONTEXT: undefined },
    })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    // CI colours the output, which splits the words a pattern matches.
    assert.match(stripVTControlCharacters(run.stdout), passed)
  }
})
