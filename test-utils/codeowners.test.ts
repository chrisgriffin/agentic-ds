// @vitest-environment node

import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test } from "vitest"

/**
 * Holds `.github/CODEOWNERS` to its shape (#164): the owner owns every path
 * through a first `*` rule, the unowned lines after it are exactly what the
 * merge lane may merge without him, and every other rule is his, comes after
 * those (the last matching pattern wins on GitHub) and names a path that exists.
 * Among those rules (#166, #206), an unanchored `CLAUDE.md` rule and an
 * `AGENTS.md` one give the owner every such file, at any depth, so `*.md` no
 * longer frees them.
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
// The owner is the one `package.json`'s repository names, so a copy that
// `scripts/init.mjs` handed to its `--owner` holds its own handle, not ours.
const { repository } = JSON.parse(
  readFileSync(join(ROOT, "package.json"), "utf8"),
) as { repository: { url: string } }
const OWNER = `@${/github\.com\/([^/]+)\//.exec(repository.url)?.[1]}`

const rules = readFileSync(join(ROOT, ".github/CODEOWNERS"), "utf8")
  .split("\n")
  .map(line => line.replace(/#.*/, "").trim())
  .filter(Boolean)
  .map(line => line.split(/\s+/))
const unowned = rules.filter(([, ...owners]) => !owners.length)
const lastUnowned = rules.map(rule => rule.length).lastIndexOf(1)
const handedBack = rules.slice(1).filter(([, ...owners]) => owners.length)

test("package.json's repository names the owner", () => {
  expect(OWNER).toMatch(/^@[A-Za-z0-9-]+$/)
})

test(`the first CODEOWNERS rule gives ${OWNER} every path`, () => {
  expect(rules[0]).toEqual(["*", OWNER])
})

test("the unowned CODEOWNERS rules are exactly the merge lane's exceptions", () => {
  expect(unowned.map(([pattern]) => pattern)).toEqual([
    "*.md",
    "/docs/",
    "/specs/",
    "package.json",
    "package-lock.json",
  ])
})

test(`every other CODEOWNERS rule is ${OWNER}'s and comes after the exceptions`, () => {
  for (const rule of handedBack) {
    expect(rule.slice(1), `owners of ${rule[0]}`).toEqual([OWNER])
    expect(rules.indexOf(rule), rule[0]).toBeGreaterThan(lastUnowned)
  }
})

test("every path CODEOWNERS hands back exists", () => {
  for (const [pattern] of handedBack)
    expect(existsSync(join(ROOT, pattern)), pattern).toBe(true)
})

test.each(["CLAUDE.md", "AGENTS.md"])(
  `#166 #206 an unanchored %s rule gives ${OWNER} every one, after the exceptions`,
  file => {
    const at = rules.findIndex(
      rule => rule.length === 2 && rule[0] === file && rule[1] === OWNER,
    )
    expect(at, `no \`${file} ${OWNER}\` rule`).toBeGreaterThan(-1)
    expect(at, `the ${file} rule comes before the exceptions`).toBeGreaterThan(
      lastUnowned,
    )
  },
)
