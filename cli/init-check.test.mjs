import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { runInNewContext } from "node:vm"

// init-check.yml greps the created LICENSE for the template's copyright holder
// (#49). create defaults the holder to git's user.name, so the check must name
// the holder itself, or it fails on a machine whose git name is that holder (#212).

const yml = readFileSync(
  new URL("../.github/workflows/init-check.yml", import.meta.url),
  "utf8",
)
const holder = readFileSync(
  new URL("../LICENSE", import.meta.url),
  "utf8",
).match(/^Copyright \(c\) \d{4} (.+)$/m)[1]

test("#212 init-check's create run names its own --author, never the template's holder", () => {
  const create = yml
    .split("\n")
    .find(l => l.includes("cli/create.mjs --prefix"))
  assert.ok(create, "init-check.yml has no create run")
  const author = create.match(/--author "([^"]+)"/)?.[1]
  assert.ok(
    author,
    "the create run passes no --author, so git's user.name decides the holder",
  )
  assert.notEqual(author, holder)
  assert.match(
    yml,
    new RegExp(`! grep -q '${holder}' "\\$RUNNER_TEMP/created-system/LICENSE"`),
  )
  assert.ok(
    yml.includes(
      `grep -qx "Copyright (c) $(date +%Y) ${author}" "$RUNNER_TEMP/created-system/LICENSE"`,
    ),
    "the create run does not check LICENSE names its --author",
  )
})

// Both runs, create's and init's, compare the lock file they leave with the
// template's, each through a `bare` function in the workflow that drops what a
// copy changes on purpose. A release bumps the template's version and a copy
// starts at 0.0.0, so on the release PR the version is one of those.
test("the lock file check passes over a copy's own fields and nothing else", () => {
  const bodies = [
    ...yml.matchAll(
      /bare = \w+ => \{ const l = JSON\.parse\(.+?\); (delete .+?return JSON\.stringify\(l\)) \}/g,
    ),
  ].map(([, body]) => body)
  assert.equal(bodies.length, 2, "one comparison per run")
  const template = {
    name: "create-agentic-ds",
    version: "1.2.3",
    packages: {
      "": { name: "create-agentic-ds", version: "1.2.3", bin: {} },
      "node_modules/one": { version: "1.0.0" },
    },
  }
  const copy = {
    name: "sample",
    version: "0.0.0",
    packages: {
      "": {
        name: "sample",
        version: "0.0.0",
        peerDependencies: { react: "^19.0.0" },
      },
      "node_modules/one": { version: "1.0.0" },
    },
  }
  const resolved = structuredClone(copy)
  resolved.packages["node_modules/one"].version = "1.0.1"
  for (const body of bodies) {
    const bare = lock =>
      runInNewContext(`(l => { ${body} })(${JSON.stringify(lock)})`)
    assert.equal(bare(copy), bare(template))
    assert.notEqual(bare(resolved), bare(template))
  }
})

test("#224 the create run is under npm 12, and npm 10 and 11 are handed its lock file", () => {
  const lines = yml.split("\n")
  const create = lines.find(l => l.includes("cli/create.mjs --prefix"))
  assert.match(create, / npx -y -p npm@12 -- node cli\/create\.mjs /)
  const others = lines.find(l => l.includes(" ci --dry-run"))
  assert.match(others, /for npm in 10 11; do .*npx -y "npm@\$npm" ci --dry-run/)
})
