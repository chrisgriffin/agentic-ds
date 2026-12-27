import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { chmodSync, mkdirSync, readdirSync, rmSync, symlinkSync } from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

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
    devDependencies: { one: "github:someone/one" },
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
}

// `npm run ds doctor` (#154), in a small system with a stand-in npm that answers
// for its settings, broken one way at a time.
function setup(t) {
  const copy = tokenSystem(t)
  for (const [file, text] of Object.entries(FILES)) {
    mkdirSync(path.dirname(copy.at(file)), { recursive: true })
    copy.write(file, text)
  }
  // This checkout's packages, with a record of an install that matches the lock
  // file: how this checkout was installed is not the subject.
  const packages = fileURLToPath(new URL("../node_modules", import.meta.url))
  rmSync(copy.at("node_modules"))
  mkdirSync(copy.at("node_modules"))
  for (const name of readdirSync(packages).filter(n => !n.startsWith(".")))
    symlinkSync(path.join(packages, name), copy.at(`node_modules/${name}`))
  copy.write(
    "node_modules/.package-lock.json",
    LOCK.replace(/,"node_modules\/elsewhere":\{[^}]*\}/, ""),
  )
  mkdirSync(copy.at("bin"))
  const npm = answer => {
    copy.write("bin/npm", `#!/bin/sh\necho ${answer}\n`)
    chmodSync(copy.at("bin/npm"), 0o755)
  }
  npm("root")
  return {
    ...copy,
    npm,
    doctor: () =>
      copy.ds(["doctor"], {
        PATH: `${copy.at("bin")}${path.delimiter}${process.env.PATH}`,
      }),
  }
}

const PASSES = [
  "Node is new enough",
  "npm may fetch the git packages",
  "every package is installed at its locked version",
  "the contracts and the tokens use one prefix",
  "the built tokens match their source",
  "every mode a token has reaches the CSS",
  "every token Storybook's own files use exists",
  "every font the tokens name is loaded",
  "every check the release docs require has a job",
]
// Builds the copy's own tokens, so a test does not lean on this checkout's.
const build = ({ dir }) =>
  execFileSync(process.execPath, ["tokens/scripts/build-css.mjs"], {
    cwd: dir,
    stdio: "ignore",
  })

test("a working checkout passes every check, and nothing changes", t => {
  const copy = setup(t)
  build(copy)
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
    "an npm that fetches nothing from git",
    "npm may fetch the git packages",
    c => c.npm("none"),
    "npm refuses one, which comes from git",
    "put allow-git=root in .npmrc",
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
    "make PREFIX in tokens/scripts/source.mjs and conventions.cssVarPrefix in design-delta.json agree",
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
    "a third theme with no selector",
    "every mode a token has reaches the CSS",
    c =>
      c.edit(
        "tokens/json/semantics/color.json",
        '"dark":',
        '"contrast": "{color.gray.900}", "dark":',
      ),
    'tokens have a "contrast" value, and no selector turns it on, so the build drops it',
    'add "contrast" to modeSelectors in terrazzo.config.mjs',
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
    c => {
      c.edit(
        "tokens/json/primitives/typography.json",
        '"Sample Sans"',
        '"Other Sans"',
      )
      build(c)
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
])
  test(`finds ${why}, and nothing else`, t => {
    const copy = setup(t)
    build(copy)
    break_(copy)
    const { status, stdout } = copy.doctor()
    assert.equal(
      stdout,
      `${PASSES.map(n =>
        n === name ? `✗ ${found}\n  fix: ${fix}\n` : `✓ ${n}\n`,
      ).join("")}\n✗ 1 of ${PASSES.length} checks found something to fix\n`,
    )
    assert.equal(status, 1)
  })

test("an npm that fetches nothing from git is fine with no git package", t => {
  const copy = setup(t)
  copy.npm("none")
  copy.edit("package.json", "github:someone/one", "1.0.0")
  assert.match(copy.doctor().stdout, /✓ npm may fetch the git packages\n/)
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
  const { status, stdout } = copy.doctor()
  assert.equal(status, 1)
  assert.match(stdout, /✗ nothing is installed\n {2}fix: npm ci\n/)
  assert.match(
    stdout,
    /✗ cannot tell whether the built tokens match their source: .*\n {2}fix: npm ci\n/,
  )
  assert.match(stdout, /✓ every font the tokens name is loaded\n/)
})

test("a token source that does not load is reported, not thrown", t => {
  const copy = setup(t)
  copy.edit("tokens/json/semantics/space.json", "{", "{{")
  const { status, stdout } = copy.doctor()
  assert.equal(status, 1)
  assert.match(
    stdout,
    /✗ cannot tell whether the contracts and the tokens use one prefix: .*JSON.*\n {2}fix: fix that first\n/,
  )
})
