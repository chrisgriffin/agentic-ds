import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

import { installed, system } from "./test-system.mjs"

// npm run ds add component, in a temp copy of the files it reads.
function setup(t, options) {
  const { dir, ds } = system(
    t,
    ["package.json", "design-delta.json", "components", "tokens"],
    options,
  )
  return {
    dir,
    run: name => ds(["add", "component", name]),
    components: () => readdirSync(path.join(dir, "components")).sort(),
  }
}

test("adds a component in badge's shape with a draft contract beside it", t => {
  const { dir, run, components } = setup(t)
  const before = components()
  const result = run("date-picker2")
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /✓ added components\/date-picker2: 7 files\n$/)
  const folder = path.join(dir, "components/date-picker2")
  assert.deepEqual(readdirSync(folder).sort(), [
    "date-picker2.contract.json",
    "date-picker2.figma.tsx",
    "date-picker2.module.css",
    "date-picker2.stories.tsx",
    "date-picker2.test.tsx",
    "date-picker2.tsx",
    "index.ts",
  ])
  assert.deepEqual(
    components(),
    [...before, "date-picker2"].sort(),
    "the draft contract moved in; nothing is left beside the folder",
  )
  const read = file => readFileSync(path.join(folder, file), "utf8")
  assert.match(read("date-picker2.tsx"), /export function DatePicker2\(/)
  assert.match(read("date-picker2.tsx"), /styles\.datePicker2/)
  assert.match(read("date-picker2.module.css"), /^\.datePicker2 \{/)
  assert.match(
    read("date-picker2.stories.tsx"),
    /title: "Components\/DatePicker2"/,
  )
  assert.match(
    read("index.ts"),
    /export \{ DatePicker2 \} from "\.\/date-picker2"/,
  )
  const contract = JSON.parse(read("date-picker2.contract.json"))
  assert.equal(contract.id, "date-picker2")
  // #150: the installed schema, as the shipped contracts point at it.
  const shipped = JSON.parse(
    readFileSync(
      path.join(dir, "components/badge/badge.contract.json"),
      "utf8",
    ),
  )
  assert.equal(contract.$schema, shipped.$schema)
  const [, schema] = contract.$schema.split("../../node_modules/")
  assert.ok(installed(schema), contract.$schema)
  assert.equal(
    contract.sources.code.path,
    "components/date-picker2/date-picker2.tsx",
  )
  // As the script's header says, the result passes the engine's gate as
  // written.
  const verify = spawnSync("npx", ["design-delta", "verify"], {
    cwd: dir,
    encoding: "utf8",
  })
  assert.equal(verify.status, 0, verify.stdout + verify.stderr)
})

test("#242 a system in a workspace, its tools installed above it, gets the same files", t => {
  const [alone, inWorkspace] = [false, true].map(workspace => {
    const { dir, run } = setup(t, { workspace })
    const { status, stderr } = run("date-picker")
    assert.equal(status, 0, stderr)
    const folder = path.join(dir, "components/date-picker")
    return readdirSync(folder)
      .sort()
      .map(file => [file, readFileSync(path.join(folder, file), "utf8")])
  })
  assert.deepEqual(inWorkspace, alone)
})

for (const name of ["Badge2", "my--widget", "-widget", "2widget", "../up"])
  test(`refuses "${name}", saying what a name looks like, and writes nothing`, t => {
    const { run, components } = setup(t)
    const before = components()
    const result = run(name)
    assert.equal(result.status, 1)
    assert.equal(
      result.stderr,
      `✗ "${name}" is not a component name: use lower case words joined by hyphens, like date-picker\n`,
    )
    assert.deepEqual(components(), before)
  })

test("a contract the engine cannot draft leaves no half-made folder", t => {
  const { dir, run, components } = setup(t)
  const before = components()
  writeFileSync(path.join(dir, "design-delta.json"), "{")
  assert.notEqual(run("side-note").status, 0)
  assert.deepEqual(components(), before)
})

test("refuses a component that already exists and leaves it as it was", t => {
  const { dir, run } = setup(t)
  const badge = path.join(dir, "components/badge")
  const before = readdirSync(badge)
    .sort()
    .map(file => readFileSync(path.join(badge, file), "utf8"))
  const result = run("badge")
  assert.equal(result.status, 1)
  assert.equal(result.stderr, "✗ components/badge already exists\n")
  assert.deepEqual(
    readdirSync(badge)
      .sort()
      .map(file => readFileSync(path.join(badge, file), "utf8")),
    before,
  )
})
