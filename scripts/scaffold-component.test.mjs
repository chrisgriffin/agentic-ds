import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

// npm run scaffold, this checkout's script run in a temp copy of the files it
// reads (the engine's config, components/ and tokens/) with this checkout's
// node_modules linked in, so it never writes into this checkout's components/.
const script = fileURLToPath(new URL("scaffold-component.mjs", import.meta.url))
const repo = path.resolve(path.dirname(script), "..")

// `t` is the running test: the copy is removed when it ends.
function setup(t) {
  const dir = mkdtempSync(path.join(tmpdir(), "scaffold-test-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const entry of [
    "package.json",
    "design-delta.json",
    "components",
    "tokens",
  ])
    cpSync(path.join(repo, entry), path.join(dir, entry), { recursive: true })
  symlinkSync(path.join(repo, "node_modules"), path.join(dir, "node_modules"))
  const run = (...args) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: dir,
      encoding: "utf8",
    })
  const components = () => readdirSync(path.join(dir, "components")).sort()
  return { dir, run, components }
}

test("scaffolds a component in badge's shape with a draft contract beside it", t => {
  const { dir, run, components } = setup(t)
  const before = components()
  const result = run("date-picker2")
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /scaffolded components\/date-picker2: 7 files\n$/)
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
  assert.ok(existsSync(path.join(folder, contract.$schema)))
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

for (const args of [[], ["Badge2"], ["my--widget"], ["-widget"], ["2widget"]])
  test(`refuses ${JSON.stringify(args)} with the usage and writes nothing`, t => {
    const { run, components } = setup(t)
    const before = components()
    const result = run(...args)
    assert.equal(result.status, 1)
    assert.equal(result.stderr, "usage: npm run scaffold -- <kebab-name>\n")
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
  assert.equal(result.stderr, "components/badge already exists\n")
  assert.deepEqual(
    readdirSync(badge)
      .sort()
      .map(file => readFileSync(path.join(badge, file), "utf8")),
    before,
  )
})
