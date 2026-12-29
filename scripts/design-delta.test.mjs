import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, readFileSync, realpathSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { designDelta } from "./design-delta.mjs"
import { system } from "./test-system.mjs"

// The installed design-delta, and the two commands that run it (#255): npx,
// asked for one that is not installed, downloads the latest and runs that.
const ROOT = fileURLToPath(new URL("..", import.meta.url))
const READS = ["package.json", "design-delta.json", "components", "tokens"]
const HOOK = ".claude/hooks/design-delta-verify.mjs"
// The hook's baseline, and the design snapshots a system with a Figma file has.
const STATE = ".design-delta"

// The command .claude/settings.json runs after an edit, in the copy `copy`,
// with this checkout's scripts, so coverage counts them.
const editHook = copy => {
  const { hooks } = JSON.parse(
    readFileSync(path.join(ROOT, ".claude/settings.json"), "utf8"),
  )
  const { command } = hooks.PostToolUse.flatMap(entry => entry.hooks).find(
    hook => hook.command.includes("design-delta-verify"),
  )
  return spawnSync(
    "sh",
    ["-c", command.replace("scripts/", `"${ROOT}"scripts/`)],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        CLAUDE_PROJECT_DIR: copy.dir,
        PATH: copy.fakeNpx(),
      },
    },
  )
}

test("#255 with no design-delta installed, ds add component stops and downloads none", t => {
  const copy = system(t, READS)
  copy.uninstall()
  const run = copy.ds(["add", "component", "probe-one"], {
    PATH: copy.fakeNpx(),
  })
  assert.equal(run.status, 1, run.stdout)
  assert.equal(
    run.stderr,
    "✗ design-delta is not installed: run `npm install`\n",
  )
  assert.ok(!copy.has("components/probe-one"), "it left the folder")
  assert.ok(!copy.has("npx-ran"), "npx ran")
})

test("#255 with no design-delta installed, the edit hook says so and downloads none", t => {
  const copy = system(t, [...READS, HOOK])
  copy.uninstall()
  const run = editHook(copy)
  assert.equal(run.status, 2, run.stdout + run.stderr)
  assert.equal(
    run.stderr,
    "This edit was not checked. design-delta is not installed: run `npm install`\n",
  )
  assert.ok(!copy.has("npx-ran"), "npx ran")
})

// The folder above is no npm workspace here, where npx would not look in it.
for (const [where, workspace] of [
  ["the system's folder", false],
  ["a folder above", true],
])
  test(`#255 the edit hook runs the design-delta installed in ${where}`, t => {
    const copy = system(t, [...READS, HOOK, STATE], {
      workspace,
    })
    const clean = editHook(copy)
    assert.equal(clean.status, 0, clean.stdout + clean.stderr)
    assert.ok(!copy.has("npx-ran"), "npx ran")
  })

// The agent goes on after any exit but 2, so a crash must not be a 1.
test("#255 an edit hook that crashes stops the edit", t => {
  const copy = system(t, [...READS, HOOK])
  copy.write(HOOK, "throw new Error()")
  assert.equal(editHook(copy).status, 2)
})

test("#255 the edit hook still stops an edit that drifts", t => {
  const copy = system(t, [...READS, HOOK, STATE])
  mkdirSync(copy.at("components/no-contract"))
  copy.write(
    "components/no-contract/no-contract.tsx",
    "export const NoContract = () => <p>no contract</p>\n",
  )
  const run = editHook(copy)
  assert.equal(run.status, 2, run.stdout)
  assert.match(run.stderr, /coverage\/uncontracted-component/)
})

// A stand-in design-delta: its package.json, and the files it has.
const standIn = (t, manifest, files) => {
  const copy = system(t, ["package.json"])
  copy.uninstall()
  const at = "node_modules/design-delta"
  for (const file of files) {
    mkdirSync(path.dirname(copy.at(`${at}/${file}`)), { recursive: true })
    copy.write(`${at}/${file}`, "")
  }
  copy.write(`${at}/package.json`, JSON.stringify(manifest))
  return copy
}
const MANIFEST = { name: "design-delta", bin: { "design-delta": "cli.mjs" } }

test("#255 design-delta is found however deep its entry sits", t => {
  for (const [entry, bin] of [
    ["index.mjs", MANIFEST.bin],
    ["dist/esm/src/index.mjs", "cli.mjs"],
  ]) {
    const manifest = { ...MANIFEST, bin, exports: `./${entry}` }
    const { dir, at } = standIn(t, manifest, [entry])
    assert.equal(
      designDelta(dir),
      path.join(realpathSync(at("node_modules/design-delta")), "cli.mjs"),
    )
  }
})

test("#255 an installed design-delta that cannot be used is never called missing", t => {
  for (const [manifest, code, says] of [
    // One whose exports refuse the lookup, one with no entry file, and
    // another package under its name.
    [{ ...MANIFEST, exports: {} }, "ERR_PACKAGE_PATH_NOT_EXPORTED", /exports/],
    [{ ...MANIFEST, exports: "./gone.mjs" }, "MODULE_NOT_FOUND", /gone\.mjs/],
    [{ name: "other", exports: "./index.mjs" }, undefined, /no package\.json/],
  ]) {
    const { dir } = standIn(t, manifest, ["index.mjs"])
    assert.throws(
      () => designDelta(dir),
      error => {
        assert.match(error.message, /^the installed design-delta cannot run: /)
        assert.match(error.message, says)
        assert.doesNotMatch(error.message, /\n/)
        assert.equal(error.cause.code, code)
        return true
      },
    )
  }
})
