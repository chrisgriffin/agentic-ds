import assert from "node:assert/strict"
import { mkdirSync, rmSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"

import { writeTokens } from "../tokens/scripts/live-tokens.mjs"
import { tokenSystem } from "./test-system.mjs"

const LOCK = JSON.stringify({
  packages: {
    "": { version: "0.0.0" },
    "node_modules/one": { version: "1.0.0", resolved: "git+ssh://one#abc" },
    "node_modules/one/node_modules/two": { version: "2.0.0" },
    "node_modules/elsewhere": { version: "3.0.0", optional: true },
  },
})
const FILES = {
  "package.json": JSON.stringify({
    type: "module",
    engines: { node: ">=22.15" },
  }),
  "package-lock.json": LOCK,
  "design-delta.json": JSON.stringify({
    conventions: { cssVarPrefix: "--ads-" },
  }),
  ".storybook/preview-head.html":
    '<link href="https://fonts.example/css?family=Sample+Sans" />',
  ".storybook/docs.css":
    "main { color: var(--ads-color-fg-default); gap: var(--local); --local: 0 }",
  ".github/workflows/gate.yml": "jobs:\n  build:\n    steps: []\n",
  "docs/releasing.md": "Require the check `build / ci`.",
  "docs/testing.md": "CI runs Knip at the version `scripts/check.mjs` names.",
}

// `npm run ds doctor` (#154), in a small system broken one way at a time.
// Its packages are this checkout's, found in a folder above, and the record of
// an install that matches the lock file is its own: how this checkout was
// installed is not the subject.
function setup(t) {
  const copy = tokenSystem(t, { workspace: true })
  for (const [file, text] of Object.entries(FILES)) {
    mkdirSync(path.dirname(copy.at(file)), { recursive: true })
    copy.write(file, text)
  }
  const doctor = () => copy.ds(["doctor"])
  const install = { ...copy, doctor }
  record(install, ".")
  return install
}
// What `npm install` in `home` leaves there.
const record = (copy, home) => {
  mkdirSync(copy.at(`${home}/node_modules`), { recursive: true })
  copy.write(
    `${home}/node_modules/.package-lock.json`,
    copy
      .read(`${home}/package-lock.json`)
      .replace(/,"node_modules\/elsewhere":\{[^}]*\}/, ""),
  )
}

const PASSES = [
  "Node is new enough",
  "every package is installed at its locked version",
  "the contracts and the tokens use one prefix",
  "the built tokens match their source",
  "every token Storybook's own files use exists",
  "every font the tokens name is loaded",
  "every check the release docs require has a job",
  "no doc names Knip's version, which only scripts/check.mjs holds",
]
// Builds the copy's own tokens, so a test does not lean on this checkout's.
const build = ({ dir }) => writeTokens(dir)

test("a working checkout passes every check, and nothing changes", async t => {
  const copy = setup(t)
  await build(copy)
  const css = copy.read("tokens/css/tokens.css")
  const { status, stdout, stderr } = copy.doctor()
  assert.equal(
    stdout,
    `${PASSES.map(name => `✓ ${name}\n`).join("")}\n✓ nothing to fix\n`,
    stderr,
  )
  assert.equal(status, 0)
  assert.equal(copy.read("tokens/css/tokens.css"), css)
})

for (const [why, name, break_, found, fix] of [
  [
    "an old Node",
    "Node is new enough",
    c => c.edit("package.json", ">=22.15", ">=99.1"),
    `Node ${process.versions.node} is older than 99.1`,
    "install Node 99.1 or newer",
  ],
  [
    "no install",
    "every package is installed at its locked version",
    c => rmSync(c.at("node_modules/.package-lock.json")),
    "nothing is installed",
    "npm ci",
  ],
  [
    "an install the lock file has moved past",
    "every package is installed at its locked version",
    c => c.edit("node_modules/.package-lock.json", '"2.0.0"', '"2.0.1"'),
    "1 packages differ from package-lock.json, two among them",
    "npm ci",
  ],
  [
    "a git package at another commit of the same version",
    "every package is installed at its locked version",
    c => c.edit("node_modules/.package-lock.json", "#abc", "#def"),
    "1 packages differ from package-lock.json, one among them",
    "npm ci",
  ],
  [
    "a prefix changed in one place",
    "the contracts and the tokens use one prefix",
    c => c.edit("design-delta.json", '"--ads-"', '"--other-"'),
    "tokens are built as --ads-*, and contracts look for --other-*",
    "make prefix in tokens.config.mjs and conventions.cssVarPrefix in design-delta.json agree",
  ],
  [
    "tokens built before the last change",
    "the built tokens match their source",
    c => c.write("tokens/css/tokens.css", ":root {}"),
    "tokens/css/tokens.css is older than tokens/json",
    "npm run build:tokens",
  ],
  [
    "tokens never built",
    "the built tokens match their source",
    c => rmSync(c.at("tokens/css"), { recursive: true }),
    "tokens/css/tokens.css is not built",
    "npm run build:tokens",
  ],
  [
    "a token Storybook uses that is gone",
    "every token Storybook's own files use exists",
    c => c.edit(".storybook/docs.css", "--ads-color-fg-default", "--ads-gone"),
    ".storybook/docs.css uses --ads-gone, which no token builds",
    "fix .storybook/docs.css",
  ],
  [
    "a token Storybook uses under the old prefix",
    "every token Storybook's own files use exists",
    c => c.edit(".storybook/docs.css", "--ads-color-fg", "--other-color-fg"),
    ".storybook/docs.css uses --other-color-fg-default, which no token builds",
    "fix .storybook/docs.css",
  ],
  [
    "a font whose longer namesake is loaded",
    "every font the tokens name is loaded",
    c =>
      c.edit(".storybook/preview-head.html", "Sample+Sans", "Sample+Sans+Mono"),
    "nothing loads Sample Sans, which font-family.sans names",
    "add it to .storybook/preview-head.html",
  ],
  [
    "a font changed in the tokens alone",
    "every font the tokens name is loaded",
    async c => {
      c.edit(
        "tokens/json/primitives/typography.json",
        '"Sample Sans"',
        '"Other Sans"',
      )
      await build(c)
    },
    "nothing loads Other Sans, which font-family.sans names",
    "add it to .storybook/preview-head.html",
  ],
  [
    "a job renamed in its workflow alone",
    "every check the release docs require has a job",
    c => c.edit(".github/workflows/gate.yml", "\n  build:\n", "\n  gate:\n"),
    "docs/releasing.md requires `build / ci`, and no workflow has a job build",
    "name the job as it is now in docs/releasing.md, and in the branch ruleset",
  ],
  [
    "a doc that restates Knip's version",
    "no doc names Knip's version, which only scripts/check.mjs holds",
    c => c.edit("docs/testing.md", "Knip at", "`npx --yes knip@1.2.3` at"),
    "docs/testing.md names knip@1.2.3, which scripts/check.mjs holds",
    "point docs/testing.md at scripts/check.mjs",
  ],
])
  test(`finds ${why}, and nothing else`, async t => {
    const copy = setup(t)
    await build(copy)
    await break_(copy)
    const { status, stdout } = copy.doctor()
    assert.equal(
      stdout,
      `${PASSES.map(n =>
        n === name ? `✗ ${found}\n  fix: ${fix}\n` : `✓ ${n}\n`,
      ).join("")}\n✗ 1 of ${PASSES.length} checks found something to fix\n`,
    )
    assert.equal(status, 1)
  })

for (const [how, file, text] of [
  [
    "Google's link",
    "preview-head.html",
    'css2?family=Other&family=Sample+Sans:wght@400"',
  ],
  [
    "its own @font-face",
    "docs.css",
    "@font-face { src: url(a); font-family: 'Sample Sans'; }",
  ],
  ["a font package", "preview.ts", 'import "@fontsource-variable/sample-sans"'],
  [
    "a font service's stylesheet",
    "preview-head.html",
    '<link href="https://fonts.example/kit.css" />',
  ],
])
  test(`a font loaded from ${how} is found`, t => {
    const copy = setup(t)
    copy.write(".storybook/preview-head.html", "")
    copy.write(`.storybook/${file}`, text)
    assert.match(
      copy.doctor().stdout,
      /✓ every font the tokens name is loaded\n/,
    )
  })

test("a font every machine has needs no loading", t => {
  const copy = setup(t)
  copy.edit("tokens/json/primitives/typography.json", "Sample Sans", "Georgia")
  assert.match(copy.doctor().stdout, /✓ every font the tokens name is loaded\n/)
})

test("with nothing installed it says so, and what it could not check", t => {
  const copy = setup(t)
  rmSync(copy.at("node_modules"), { recursive: true })
  copy.uninstall()
  const { status, stdout } = copy.doctor()
  assert.equal(status, 1)
  assert.match(stdout, /✗ nothing is installed\n {2}fix: npm ci\n/)
  assert.match(
    stdout,
    /✗ cannot tell whether the built tokens match their source: .*\n {2}fix: npm ci\n/,
  )
  // What needs no package is still checked.
  assert.match(stdout, /✓ every check the release docs require has a job\n/)
})

test("a third theme the config does not name stops the build, and doctor says so", async t => {
  const copy = setup(t)
  await build(copy)
  copy.edit(
    "tokens/json/semantics/color.json",
    '"dark":',
    '"contrast": "{color.gray.900}", "dark":',
  )
  const { status, stdout } = copy.doctor()
  assert.equal(status, 1)
  assert.match(
    stdout,
    /✗ cannot tell whether the built tokens match their source: .*"contrast", which is not a theme.*\n {2}fix: fix that first\n/,
  )
})

test("a token source that does not load is reported, not thrown", t => {
  const copy = setup(t)
  copy.edit("tokens/json/semantics/space.json", "{", "{{")
  const { status, stdout } = copy.doctor()
  assert.equal(status, 1)
  assert.match(
    stdout,
    /✗ cannot tell whether the built tokens match their source: .*JSON.*\n {2}fix: fix that first\n/,
  )
})

// npm installs a workspace from its root, whose lock file is the one it reads:
// the one the system brought with it stays behind, and out of date.
async function inWorkspace(t) {
  const copy = setup(t)
  await build(copy)
  rmSync(copy.at("node_modules"), { recursive: true })
  copy.write("../package.json", JSON.stringify({ workspaces: ["system"] }))
  const { packages } = JSON.parse(LOCK)
  copy.write(
    "../package-lock.json",
    JSON.stringify({ packages: { ...packages, system: { version: "0.0.0" } } }),
  )
  copy.edit("package-lock.json", '"2.0.0"', '"1.9.0"')
  return copy
}
const firstFix = stdout => stdout.match(/✗ .*\n {2}fix: .*\n/)?.[0]

test("#249 in a workspace, the install at its root is the system's", async t => {
  const copy = await inWorkspace(t)
  assert.equal(
    firstFix(copy.doctor().stdout),
    "✗ nothing is installed\n  fix: npm ci\n",
  )
  record(copy, "..")
  const { status, stdout } = copy.doctor()
  assert.match(stdout, /\n✓ nothing to fix\n$/)
  assert.equal(status, 0)

  copy.edit("../node_modules/.package-lock.json", '"2.0.0"', '"2.0.1"')
  assert.equal(
    firstFix(copy.doctor().stdout),
    "✗ 1 packages differ from package-lock.json, two among them\n  fix: npm ci\n",
  )
})

test("#249 in a workspace whose lock file has no such system, npm ci is not the fix", async t => {
  const copy = await inWorkspace(t)
  const says =
    "✗ ../package-lock.json does not list this system\n  fix: npm install\n"
  copy.edit("../package-lock.json", '"system"', '"other"')
  assert.equal(firstFix(copy.doctor().stdout), says)
  rmSync(copy.at("../package-lock.json"))
  assert.equal(firstFix(copy.doctor().stdout), says)
})

test("#249 in a workspace that is installed, a broken token source is not blamed on the install", async t => {
  const copy = await inWorkspace(t)
  record(copy, "..")
  copy.edit("tokens/json/semantics/space.json", "{", "{{")
  assert.match(
    firstFix(copy.doctor().stdout),
    /JSON.*\n {2}fix: fix that first/,
  )
})
