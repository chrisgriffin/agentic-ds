import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

// The lock file every copy of the template starts from: no minimatch inside
// GHSA-g3hv-75wg-m249's range (>= 7.0.0, < 11.0.1), the advisory #43 fixed
// with the minimatch override in package.json; and no cross-spawn, ws, zod or
// zod-validation-error inside the high and critical advisory ranges #133
// moved the lock file past. Both checks share entriesOf and inRange, so the
// bounds test below covers each.

const lock = JSON.parse(
  readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"),
)

function parse(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(-.+)?$/.exec(version ?? "")
  if (!match) return null
  const [, major, minor, patch, pre] = match
  return { core: [Number(major), Number(minor), Number(patch)], pre: !!pre }
}

function compare(a, b) {
  for (let i = 0; i < 3; i++)
    if (a.core[i] !== b.core[i]) return a.core[i] - b.core[i]
  return (b.pre ? 1 : 0) - (a.pre ? 1 : 0)
}

function inRange(version, from, fixed) {
  const parsed = parse(version)
  if (!parsed) return true
  return compare(parsed, parse(from)) >= 0 && compare(parsed, parse(fixed)) < 0
}

function entriesOf(name) {
  return Object.entries(lock.packages).filter(
    ([key]) =>
      key === `node_modules/${name}` || key.endsWith(`/node_modules/${name}`),
  )
}

const isAffected = version => inRange(version, "7.0.0", "11.0.1")

const minimatchEntries = entriesOf("minimatch")

test("the advisory range check counts its bounds the way GHSA-g3hv-75wg-m249 does (#43)", () => {
  for (const version of ["7.0.0", "9.0.9", "10.2.6", "11.0.0", "11.0.1-rc.1"]) {
    assert.equal(isAffected(version), true, `${version} is inside the range`)
  }
  for (const version of ["3.1.5", "6.2.0", "11.0.1", "11.0.9", "12.0.0"]) {
    assert.equal(isAffected(version), false, `${version} is outside the range`)
  }
  assert.equal(
    isAffected(undefined),
    true,
    "an entry with no version is not trusted",
  )
})

test("no minimatch in package-lock.json resolves inside GHSA-g3hv-75wg-m249 (#43)", () => {
  assert.ok(
    minimatchEntries.length > 0,
    "package-lock.json holds no minimatch at all",
  )
  const affected = minimatchEntries
    .filter(([, entry]) => isAffected(entry.version))
    .map(([key, entry]) => `${key} at ${entry.version ?? "(no version)"}`)
  assert.deepEqual(affected, [])
})

// The high and critical advisories a fresh install reported until #133 moved
// the lock file past them. Each range but the last is the advisory's own, as
// npm audit printed it; every one lives in a dev dependency. The
// zod-validation-error row has no advisory of its own: npm audit lists it
// "via zod" with range <=4.0.0-beta.2, and this row reads that as everything
// before 4.0.0, which also takes in any later 4.0.0 pre-release.
const ADVISORIES_133 = [
  {
    name: "cross-spawn",
    id: "GHSA-ghv9-86vm-4v8m",
    from: "7.0.0",
    fixed: "7.1.0",
  },
  {
    name: "cross-spawn",
    id: "GHSA-m6qr-m48x-3xhh",
    from: "7.0.4",
    fixed: "7.1.0",
  },
  { name: "ws", id: "GHSA-37g9-w4hg-h9qr", from: "8.0.0", fixed: "8.23.0" },
  { name: "zod", id: "GHSA-mrhx-c7xc-m3w5", from: "0.0.0", fixed: "4.6.6" },
  {
    name: "zod-validation-error",
    id: "via zod",
    from: "0.0.0",
    fixed: "4.0.0",
  },
]

test("no package in package-lock.json resolves inside an advisory #133 cleared", () => {
  const affected = []
  for (const { name, id, from, fixed } of ADVISORIES_133) {
    const entries = entriesOf(name)
    assert.ok(entries.length > 0, `package-lock.json holds no ${name} at all`)
    for (const [key, entry] of entries)
      if (inRange(entry.version, from, fixed))
        affected.push(`${key} at ${entry.version ?? "(no version)"} (${id})`)
  }
  assert.deepEqual(affected, [])
})

// npm 12 refuses a package fetched from git, so one such entry stops `npm ci`
// here and in every system made from the template.
test("#224 every package in package-lock.json comes from the npm registry, none from git", () => {
  const elsewhere = Object.entries(lock.packages)
    .filter(([key]) => key)
    .filter(([, e]) => !e.resolved?.startsWith("https://registry.npmjs.org/"))
    .map(([key, { resolved }]) => `${key} from ${resolved}`)
  assert.deepEqual(elsewhere, [])
})

// glob: the advisories Dependabot's security run reported cover every
// release from 9.0.0 before 15.0.14, all of 14.x included, so the glob
// override in package.json lifts each copy to 15 (#276).
test("#276 no glob in package-lock.json resolves before 15.0.14", () => {
  const entries = entriesOf("glob")
  assert.ok(entries.length > 0, "package-lock.json holds no glob at all")
  const affected = entries
    .filter(([, entry]) => inRange(entry.version, "9.0.0", "15.0.14"))
    .map(([key, entry]) => `${key} at ${entry.version ?? "(no version)"}`)
  assert.deepEqual(affected, [])
})
