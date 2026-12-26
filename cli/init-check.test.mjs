import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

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
