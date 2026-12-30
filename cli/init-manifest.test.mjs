import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { after, before, test } from "node:test"
import { fileURLToPath } from "node:url"

import { buildManifest } from "@chrisgriffinio/token-forge"

import { overLimits } from "../scripts/claude-md.mjs"
import { dropIssueRefs, YAML_INIT } from "../scripts/init.mjs"
import { writeTokens } from "../tokens/scripts/live-tokens.mjs"
import { runInit } from "./run-init.mjs"

// This checkout's scripts/init.mjs on a copy of the template (#177), with npm
// and npx replaced by stubs on PATH: the install, dock and format steps each leave a mark in
// package.json and package-lock.json, and verify and the Storybook build pass.
// init must keep every mark and remove only bin (#62), and the copy must
// inherit nothing of the published create command (#79).
const ROOT = fileURLToPath(new URL("..", import.meta.url))
const SKIP = new Set([
  ".git",
  ".agents",
  ".specify",
  ".design-delta",
  "node_modules",
  "storybook-static",
  "dist",
])

// Each step adds its mark to both files, as an install or dock would.
const STUB = `#!${process.execPath}
const fs = require("fs")
const args = process.argv.slice(2).join(" ")
if (/design-delta dock/.test(args)) console.log("The hook is not active until it's wired")
const step = /^ci\\b/.test(args) ? "ci" : /design-delta dock/.test(args) ? "dock" : /prettier --write/.test(args) ? "format" : null
if (step) {
  const edit = (file, change) => {
    const json = JSON.parse(fs.readFileSync(file, "utf8"))
    change(json)
    fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\\n")
  }
  edit("package.json", pkg => { pkg.scripts["mark:" + step] = step })
  edit("package-lock.json", lock => { lock.packages[""]["mark:" + step] = step; lock["mark:" + step] = step })
}
`

// Every path under root, by type, with each file's content hash and each
// link's target: what the #84 check compares to tell that no test changed the
// copy the others read.
const fingerprint = root => {
  const walk = rel =>
    readdirSync(path.join(root, rel), { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
      .flatMap(e => {
        const sub = path.join(rel, e.name)
        const abs = path.join(root, sub)
        if (e.isDirectory()) return [`d ${sub}`, ...walk(sub)]
        if (e.isSymbolicLink()) return [`l ${sub} ${readlinkSync(abs)}`]
        const hash = createHash("sha256").update(readFileSync(abs))
        return [`f ${sub} ${hash.digest("hex")}`]
      })
  return walk("")
}

let dir, bin, copy, fleetCopy, pkg, lock, run, fleetRun, copyPrint
// A copy of the checkout at <dir>/<name>, less what the template does not
// ship and any path in drop.
const copyOf = (name, drop = []) => {
  const to = path.join(dir, name)
  const dropped = new Set(drop.map(rel => path.join(ROOT, rel)))
  cpSync(ROOT, to, {
    recursive: true,
    filter: src => !SKIP.has(path.basename(src)) && !dropped.has(src),
  })
  return to
}
// init on cwd with sample values, the stubs first on the path.
const init = (cwd, flags = [], env = {}) =>
  runInit(
    cwd,
    [
      "--name",
      "sample-system",
      "--prefix",
      "sds",
      "--owner",
      "sample-owner",
      "--author",
      "Sample Author",
      ...flags,
    ],
    {
      env: {
        ...process.env,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        ...env,
      },
    },
  )
before(() => {
  dir = mkdtempSync(path.join(tmpdir(), "init-manifest-"))
  copy = copyOf("copy")
  fleetCopy = copyOf("fleet-copy")
  // A release branch's changelog names the template and its create command,
  // and its manifests carry the released version; the copy is given both, a
  // patch entry (`### [x.y.z](…)`) above a minor one (`## x.y.z`), so #79 and
  // #81 hold on release/next, not just on develop.
  writeFileSync(
    path.join(copy, "CHANGELOG.md"),
    `${readFileSync(path.join(copy, "CHANGELOG.md"), "utf8").trimEnd()}\n\n### [0.1.1](https://github.com/chrisgriffin/agentic-ds/compare/v0.1.0...v0.1.1) (2026-11-24)\n\n### Bug Fixes\n\n* **init:** keep the copy private\n\n## 0.1.0 (2026-11-23)\n\n### Features\n\n* **cli:** make the create command publishable as create-agentic-ds and name the repo agentic-ds\n`,
  )
  for (const file of ["package.json", "package-lock.json"]) {
    const json = JSON.parse(readFileSync(path.join(copy, file), "utf8"))
    json.version = "0.1.1"
    if (json.packages) json.packages[""].version = "0.1.1"
    writeFileSync(path.join(copy, file), JSON.stringify(json, null, 2) + "\n")
  }
  bin = path.join(dir, "bin")
  mkdirSync(bin)
  for (const name of ["npm", "npx"]) {
    writeFileSync(path.join(bin, name), STUB)
    chmodSync(path.join(bin, name), 0o755)
  }
  run = init(copy)
  // The fleet copy is also given a description and a Figma file key.
  fleetRun = init(fleetCopy, [
    "--fleet",
    "--description",
    "Sample tokens.",
    "--figma-file",
    "SAMPLEKEY",
  ])
  const read = file => JSON.parse(readFileSync(path.join(copy, file), "utf8"))
  pkg = read("package.json")
  lock = read("package-lock.json")
  copyPrint = fingerprint(copy)
})
after(() => rmSync(dir, { recursive: true, force: true }))

test("init finishes with the stubbed steps (#62)", () => {
  assert.equal(run.status, 0, run.stderr)
})

// A copy made with --fleet joins the build loop, so its CLAUDE.md keeps the
// sentence that points an agent at the fleet's shared build rules; a
// standalone copy has no such rules and drops it (#115).
const POINTER =
  /The fleet rules \(spec, branch, commit, PR,[^\n]*laid as `\.agents\/`/

test("#115 a copy made with --fleet keeps CLAUDE.md's pointer to the shared build rules", () => {
  assert.equal(fleetRun.status, 0, fleetRun.stderr)
  const claude = readFileSync(path.join(fleetCopy, "CLAUDE.md"), "utf8")
  assert.match(claude, POINTER)
  assert.doesNotMatch(claude, /<!-- \/?init/, "the markers stay behind")
})

test("#115 a copy made without --fleet drops CLAUDE.md's pointer to the shared build rules", () => {
  const claude = readFileSync(path.join(copy, "CLAUDE.md"), "utf8")
  assert.doesNotMatch(claude, /The fleet rules/)
  assert.doesNotMatch(claude, /<!-- \/?init/, "the markers stay behind")
})

test("#234 a copy with a long name keeps CLAUDE.md inside CI's limits", () => {
  const long = copyOf("long-copy")
  const name = "northwind-enterprise-design-system-for-all-of-us-1"
  assert.equal(name.length, 50)
  // --fleet keeps the most text.
  const { status, stderr } = init(long, ["--name", name, "--fleet"])
  assert.equal(status, 0, stderr)
  assert.deepEqual(overLimits(long), [])
})

test("init run on its own ends on the next steps, naming /setup-system (#59)", () => {
  assert.match(run.stdout, /sample-system is ready/)
  assert.match(run.stdout, /\/setup-system/)
})

// --description and --figma-file, given to the fleet copy.
test("a copy made with --description and --figma-file carries both", () => {
  const read = file => readFileSync(path.join(fleetCopy, file), "utf8")
  assert.equal(JSON.parse(read("package.json")).description, "Sample tokens.")
  assert.match(read("README.md"), /^# sample-system\n\nSample tokens\.\n/)
  const stub = read("components/badge/badge.figma.tsx")
  assert.match(stub, /SAMPLEKEY/)
  assert.doesNotMatch(stub, /FIGMA_FILE_KEY/)
  assert.match(fleetRun.stdout, /Figma +SAMPLEKEY/)
  assert.doesNotMatch(run.stdout, /Figma/, "a copy with no key shows none")
})

// design-delta fails a project that names a design tool and has no snapshot of
// it, so init leaves the design block out of the copy, or a copy made with a key
// would fail its own gate as created. The next steps and the README give the
// block instead, with the key in it, and the commands that write the snapshot
// (#206). The block is put into the copy's config and the installed engine asked
// for its plans, so a block it refuses, or raw files it names another way, fails.
test("#206 a copy made with --figma-file is told the design block and commands, and its config holds none", () => {
  const read = file => readFileSync(path.join(fleetCopy, file), "utf8")
  const config = JSON.parse(read("design-delta.json"))
  assert.equal(config.design, undefined)

  const printed = fleetRun.stdout.replace(/^ {7}/gm, "")
  const block = printed.match(/^"design": \{\n[\s\S]*?^\}/m)?.[0]
  assert.ok(block, fleetRun.stdout)
  const { design } = JSON.parse(`{${block}}`)
  assert.deepEqual(design, { provider: "figma", files: ["SAMPLEKEY"] })
  const commands = printed.match(/^npx design-delta .+$/gm)

  const project = mkdtempSync(path.join(dir, "figma-"))
  writeFileSync(
    path.join(project, "design-delta.json"),
    JSON.stringify({ ...config, design }),
  )
  cpSync(path.join(fleetCopy, "components"), path.join(project, "components"), {
    recursive: true,
  })
  const expected = ["", " --tokens"].flatMap(pass => {
    const plan = spawnSync(
      path.join(ROOT, "node_modules/.bin/design-delta"),
      ["gather", "--quiet", ...pass.split(" ").filter(Boolean)],
      { cwd: project, encoding: "utf8" },
    )
    assert.equal(plan.status, 0, plan.stderr)
    const files = JSON.parse(plan.stdout).targets.map(t => t.outputPath)
    assert.ok(files.length > 0, `gather${pass} plans nothing`)
    return [
      `npx design-delta gather${pass}`,
      `npx design-delta ingest ${files.join(" ")}${pass}`,
    ]
  })
  assert.deepEqual(commands, expected)

  const readme = read("README.md")
  for (const text of [block, ...commands])
    assert.ok(readme.includes(text), `the README does not say: ${text}`)
  assert.match(
    fleetRun.stdout.trimEnd().split("\n").at(-1),
    /\/setup-system/,
    "the last step is not /setup-system",
  )
})

// The commands above leave the raw Figma responses and the snapshots on disk.
// The raw ones stay out of git, and Prettier leaves the snapshots as the engine
// writes them, or npm run verify would fail on the very files it asks for (#206).
test("#206 git ignores gather's raw files, not its snapshots, and Prettier leaves both alone", () => {
  const ignored = file =>
    spawnSync("git", ["check-ignore", "-q", file], { cwd: ROOT }).status === 0
  const snapshot = ".design-delta/snapshots/design-components.json"
  assert.ok(ignored(".design-delta/snapshots/raw/SAMPLEKEY.json"))
  assert.ok(!ignored(snapshot))
  const info = spawnSync(
    path.join(ROOT, "node_modules/.bin/prettier"),
    ["--file-info", snapshot],
    { cwd: ROOT, encoding: "utf8" },
  )
  assert.equal(JSON.parse(info.stdout).ignored, true, info.stdout)
})

// A copy that has lost what init would remove or rewrite (its CHANGELOG.md,
// CODEOWNERS, specs/ and every workflow init removes) still finishes, and
// lists only what it removed. Under the create command, which prints the next
// steps itself, a finished init prints none (#59).
test("init finishes on a copy with no CHANGELOG.md, CODEOWNERS, specs/ or removable workflow", () => {
  const removable = ["init-check.yml", "claude-mention.yml"].map(
    f => `.github/workflows/${f}`,
  )
  const bare = copyOf("bare", [
    "CHANGELOG.md",
    ".github/CODEOWNERS",
    "specs",
    ...removable,
  ])
  const done = init(bare, [], { CREATE_AGENTIC_DS: "1" })
  assert.equal(done.status, 0, done.stderr)
  assert.match(done.stdout, /^ *Removed +scripts\/init\.mjs, cli\/$/m)
  assert.doesNotMatch(done.stdout, /\/setup-system/)
  for (const rel of ["CHANGELOG.md", ".github/CODEOWNERS", ...removable])
    assert.ok(!existsSync(path.join(bare, rel)), `${rel} was written`)
})

// .github/CODEOWNERS gives the owner every path and lists what the merge lane
// may merge without him (#161, #164): a copy hands every owned rule to its
// --owner and keeps the exceptions unowned, and every path it hands back exists
// in the copy, or the copy's test-utils/codeowners.test.ts fails on it.
const codeownerRules = root =>
  readFileSync(path.join(root, ".github/CODEOWNERS"), "utf8")
    .split("\n")
    .map(line => line.replace(/#.*/, "").trim())
    .filter(Boolean)
    .map(line => line.split(/\s+/))

for (const [label, at] of [
  ["without --fleet", () => copy],
  ["with --fleet", () => fleetCopy],
])
  test(`#164 a copy made ${label} gives every owned CODEOWNERS rule to its owner and keeps the exceptions`, () => {
    const rules = codeownerRules(at())
    assert.deepEqual(rules[0], ["*", "@sample-owner"])
    assert.deepEqual(
      rules.filter(([, ...owners]) => !owners.length).map(([p]) => p),
      ["*.md", "/docs/", "/specs/", "package.json", "package-lock.json"],
    )
    for (const [pattern, ...owners] of rules
      .slice(1)
      .filter(r => r.length > 1)) {
      assert.deepEqual(owners, ["@sample-owner"], `owners of ${pattern}`)
      assert.ok(existsSync(path.join(at(), pattern)), `${pattern} exists`)
    }
  })

// The same Markdown search init-check.yml runs on the init'd checkout: a
// sentence about init left outside an <!-- init --> block survives into the
// copy, naming a file the copy no longer has.
const MARKDOWN_SKIP = new Set(["node_modules", "storybook-static", "specs"])
const markdownNamingInit = root => {
  const files = rel =>
    readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap(e => {
      const sub = path.join(rel, e.name)
      if (e.isDirectory()) return MARKDOWN_SKIP.has(e.name) ? [] : files(sub)
      return e.isFile() && e.name.endsWith(".md") ? [sub] : []
    })
  return files("").filter(file =>
    /<!-- init -->|scripts\/init\.mjs|cli\/create\.mjs|init-check\.yml/.test(
      readFileSync(path.join(root, file), "utf8"),
    ),
  )
}

for (const [label, at] of [
  ["without --fleet", () => copy],
  ["with --fleet", () => fleetCopy],
])
  test(`a copy made ${label} has no Markdown naming init, the create command or its check`, () => {
    assert.deepEqual(markdownNamingInit(at()), [])
  })

test("#62 package.json keeps what the install, dock and format steps wrote, and loses bin", () => {
  for (const step of ["ci", "dock", "format"])
    assert.equal(pkg.scripts[`mark:${step}`], step, `the ${step} step's change`)
  assert.equal(pkg.bin, undefined)
  assert.equal(pkg.name, "sample-system")
  assert.equal(pkg.description, "The sample-system design system.")
})

test("#62 package-lock.json keeps what the install, dock and format steps wrote, and loses the root bin", () => {
  for (const step of ["ci", "dock", "format"]) {
    assert.equal(lock[`mark:${step}`], step, `the ${step} step's change`)
    assert.equal(
      lock.packages[""][`mark:${step}`],
      step,
      `the ${step} step's root entry`,
    )
  }
  assert.equal(lock.packages[""].bin, undefined)
  assert.equal(lock.name, "sample-system")
  assert.equal(lock.packages[""].name, "sample-system")
})

test("#79 the copy inherits no package name, bin or publish settings", () => {
  assert.equal(pkg.name, "sample-system")
  assert.equal(pkg.private, true)
  for (const key of ["bin", "publishConfig"])
    assert.equal(pkg[key], undefined, `package.json keeps ${key}`)
})

// `prepare`, not `prepack`: npm runs only the first for a system installed from
// its git address, and without it the package arrives with nothing built.
test("#152 the copy installs as a package, built first, and the template's own does not", () => {
  assert.deepEqual(pkg.files, ["dist"])
  assert.equal(pkg.scripts.prepare, "npm run build:package")
  assert.deepEqual(Object.keys(pkg.exports), [
    ".",
    "./styles.css",
    "./tokens.css",
    "./package.json",
  ])
  for (const file of ["styles.css", "tokens.css"])
    assert.deepEqual(pkg.exports[`./${file}`], {
      types: `./dist/${file}.d.ts`,
      default: `./dist/${file}`,
    })
  assert.deepEqual(pkg.peerDependencies, { react: "^19.0.0" })
  // The same in the lock file, or the first plain install would rewrite it.
  assert.deepEqual(lock.packages[""].peerDependencies, pkg.peerDependencies)
  const template = JSON.parse(
    readFileSync(path.join(ROOT, "package.json"), "utf8"),
  )
  for (const key of ["exports", "peerDependencies", "sideEffects"])
    assert.equal(template[key], undefined, `the template sets ${key}`)
  assert.equal(template.scripts.prepare, undefined)
})

// The template's author, homepage and keywords describe the create command, and
// its README links to the project's page: init renames the template in every
// file, so a link left behind would be a dead page on the maintainer's site.
// A file this checkout's git ignores (.claude/settings.local.json, a log) is
// copied too, but is no part of the template, so it is not searched.
const gitIgnored = () =>
  spawnSync(
    "git",
    [
      "ls-files",
      "--others",
      "--ignored",
      "--exclude-standard",
      "--directory",
      "-z",
    ],
    { cwd: ROOT, encoding: "utf8" },
  )
    .stdout.split("\0")
    .filter(Boolean)
for (const [label, at] of [
  ["without --fleet", () => copy],
  ["with --fleet", () => fleetCopy],
])
  test(`#204 a copy made ${label} has no author, homepage, keywords or link to the project's page`, () => {
    const manifest = JSON.parse(
      readFileSync(path.join(at(), "package.json"), "utf8"),
    )
    for (const key of ["author", "homepage", "keywords"])
      assert.equal(manifest[key], undefined, `package.json keeps ${key}`)
    const ignored = gitIgnored()
    const naming = readdirSync(at(), { recursive: true, withFileTypes: true })
      .filter(e => e.isFile())
      .map(e => path.relative(at(), path.join(e.parentPath, e.name)))
      .filter(
        file =>
          !ignored.some(p =>
            p.endsWith("/") ? file.startsWith(p) : file === p,
          ),
      )
      .filter(file =>
        /chrisgriffin\.io/.test(readFileSync(path.join(at(), file), "utf8")),
      )
    assert.deepEqual(naming, [])
  })

test("#182 a # init passage goes, marker lines and all, at any indent, and nothing else does", () => {
  const yml = [
    "on:",
    "  push:",
    "  # init",
    "  workflow_dispatch:",
    "  # /init",
    "jobs:",
    "  # initial value, not a marker",
    "  a:",
    "    # init",
    "    with:",
    "      x: 1",
    "    # /init",
    "",
  ].join("\n")
  assert.equal(
    yml.replace(YAML_INIT, ""),
    "on:\n  push:\njobs:\n  # initial value, not a marker\n  a:\n",
  )
})

test("#182 a # init passage goes from a CRLF workflow too", () => {
  const crlf = [
    "on:",
    "  push:",
    "  # init",
    "  workflow_dispatch:",
    "  # /init",
    "jobs:",
    "  a:",
    "    # init",
    "    with:",
    "      x: 1",
    "    # /init",
    "",
  ].join("\r\n")
  assert.equal(
    crlf.replace(YAML_INIT, ""),
    "on:\r\n  push:\r\njobs:\r\n  a:\r\n",
  )
})

// The template's release stub publishes the create command to npm; init strips
// its `# init` lines, so a copy's, --fleet or not, publishes nothing and is
// otherwise the template's line for line (#182).
test("#182 the copy's release stub publishes nothing", () => {
  const rel = ".github/workflows/create-github-release.yml"
  const template = readFileSync(path.join(ROOT, rel), "utf8")
  assert.match(template, /^ {6}npm_registry_url: /m, "the template publishes")
  for (const root of [copy, fleetCopy]) {
    const stub = readFileSync(path.join(root, rel), "utf8")
    assert.equal(stub, template.replace(YAML_INIT, ""))
    assert.doesNotMatch(
      stub,
      /npm_registry_url|npm_provenance|NPM_TOKEN|id-token|workflow_dispatch:|^\s*# \/?init$/m,
    )
    assert.match(stub, /_reusable-create-github-release\.yml@develop$/m)
  }
})

test("the copy keeps its MCP server, named for the system, and its test (#94)", () => {
  const mcp = JSON.parse(readFileSync(path.join(copy, ".mcp.json"), "utf8"))
  assert.deepEqual(mcp.mcpServers, {
    "sample-system": { command: "node", args: ["scripts/mcp.mjs"] },
  })
  assert.ok(existsSync(path.join(copy, "scripts/mcp.mjs")))
  assert.equal(pkg.scripts.mcp, "node scripts/mcp.mjs")
  assert.match(pkg.scripts.test, / scripts\/\*\.test\.mjs /)
  assert.doesNotMatch(pkg.scripts.test, /cli\//)
})

test("the copy keeps its managed skills, npm run update:skills and its test, and skillsFrom names their source (#96)", () => {
  // Named for the system, folder and text, never the template (#96).
  for (const skill of ["add-component", "add-token", "change-theme"]) {
    const file = path.join(
      copy,
      `.claude/skills/sample-system-${skill}/SKILL.md`,
    )
    assert.ok(existsSync(file), skill)
    assert.match(
      readFileSync(file, "utf8"),
      new RegExp(`^---\\nname: sample-system-${skill}\\n`),
    )
  }
  assert.deepEqual(
    readdirSync(path.join(copy, ".claude/skills")).filter(d =>
      d.startsWith("agentic-ds-"),
    ),
    [],
  )
  assert.ok(existsSync(path.join(copy, "scripts/update-skills.mjs")))
  assert.ok(existsSync(path.join(copy, "scripts/update-skills.test.mjs")))
  assert.equal(pkg.scripts["update:skills"], "node scripts/update-skills.mjs")
  assert.equal(pkg.skillsFrom, "https://github.com/chrisgriffin/agentic-ds.git")
})

test("the copy's knip.json drops the entry for the init script it no longer has", () => {
  const knip = JSON.parse(readFileSync(path.join(copy, "knip.json"), "utf8"))
  assert.ok(!existsSync(path.join(copy, "scripts/init.mjs")))
  assert.ok(!knip.entry.includes("scripts/init.mjs"), "knip.json keeps it")
  for (const entry of knip.entry)
    assert.ok(
      entry.includes("*") || existsSync(path.join(copy, entry)),
      `knip.json names ${entry}, which the copy does not have`,
    )
})

test("the copy has no demo or demo:clean script, which run the cli/ init removes", () => {
  assert.equal(pkg.scripts.demo, undefined)
  assert.equal(pkg.scripts["demo:clean"], undefined)
})

// The template's name is rewritten everywhere, so a leftover would read
// create-sample-system: both spellings are looked for.
test("#79 no file of the copy names the template or its create command", () => {
  const files = dir =>
    readdirSync(dir, { withFileTypes: true }).flatMap(e =>
      e.isDirectory()
        ? files(path.join(dir, e.name))
        : [path.join(dir, e.name)],
    )
  // package.json's skillsFrom is the one exception: the source of the
  // managed skills (#96).
  const naming = files(copy).filter(file =>
    /agentic-ds|create-sample-system|npm create/.test(
      readFileSync(file, "utf8").replace(/^ {2}"skillsFrom": ".*",?$/m, ""),
    ),
  )
  assert.deepEqual(
    naming.map(file => path.relative(copy, file)),
    [],
  )
})

test("#240 a reference to one of the template's issues goes, and the text around it still reads", () => {
  for (const [file, from, to] of [
    ["a.md", "the gate (#44).", "the gate."],
    ["a.md", "the gate (#44, workflows#33) runs", "the gate runs"],
    [
      "a.md",
      "the server (`npm run mcp`, #94) is",
      "the server (`npm run mcp`) is",
    ],
    ["a.md", "it is kept ([#118](https://x.test/pull/118)).", "it is kept."],
    ["a.md", "[one](./a.md#2-two)", "[one](./a.md#2-two)"],
    [
      "a.mjs",
      "// every step\n  // (#154). It runs",
      "// every step.\n  // It runs",
    ],
    ["a.css", "/* it (#140,\n * #141). And */", "/* it. And */"],
    ["a.mjs", "  // #150: the schema", "  // the schema"],
    ["a.sh", "# a file outside (ops#2651): it", "# a file outside: it"],
    ["a.mjs", `test("#145 #217 it refuses", `, `test("it refuses", `],
    ["a.mjs", "it('#152 a \"use client\"', ", "it('a \"use client\"', "],
    ["a.mjs", "test(`#208 the hook ${at}`, ", "test(`the hook ${at}`, "],
    [
      "a.ts",
      'test.each([\n  f("#111 a"),\n])(\n  "#71 of %s"',
      'test.each([\n  f("#111 a"),\n])(\n  "of %s"',
    ],
    ["a.mjs", "const x = 1\n// (#12): the thing", "const x = 1\n// the thing"],
    ["a.yml", "  node: 22\n# (#44), then more", "  node: 22\n# then more"],
    ["a.mjs", "// a step.\n// (#9). It", "// a step.\n// It"],
    ["a.mjs", "// a step.\r\n// (#9). It", "// a step.\r\n// It"],
    ["a.mjs", "// a step\r\n// (#9). It", "// a step.\r\n// It"],
  ])
    assert.equal(dropIssueRefs(from, file), to)
})

// `#111` is a color and could be an issue, so each stands in every place code
// can put one: nothing beside a color decides whether it stays.
test("#240 a color in code stays, whatever comes before or after it", () => {
  const colors = ["#000", "#111", "#152", "#1234", "#112233", "#11223344"]
  const before = ['"', "'", "`", "(", " (", "f(", "f(g(1), ", 'f("a", "']
  before.push("[", ", ", "a, ", "(a, ", ": ", "1px solid ", "=", "", "\n  ")
  before.push('test("a", "', 'pattern.test("', 'curried(a)("')
  const after = ['"', "'", "`", ")", ").", "):", ",", ", b", ", b)", ";", "."]
  after.push(" solid", ' solid"', " 0 1px", " .5px", " -1px", " 50%", ": a")
  after.push("", "\n", " #222 a", ", #222)", "/50%")
  const lost = new Set()
  for (const color of colors)
    for (const [i, opens] of before.entries())
      for (const closes of after) {
        const code = `${opens}${color}${closes}`
        const places = [
          ["a.css", code],
          ["a.tsx", code],
          ["a.json", code],
          ["a.md", `Text.\n\n\`\`\`css\n${code}\n\`\`\`\n`],
        ]
        // In prose a color is in backticks, which hold no backtick themselves.
        if (!code.includes("`") && !code.includes("\n"))
          places.push(
            ["a.md", `the gray (\`${code}\`), or \`${code}\``],
            ["a.mjs", `// \`${code}\`: the gray (\`${code}\`)`],
            ["a.mjs", `test("\`${code}\` is a gray", `],
          )
        for (const [file, text] of places)
          if (dropIssueRefs(text, file) !== text)
            lost.add(`${file} ${i}: ${JSON.stringify(text)}`)
      }
  assert.deepEqual([...lost], [])
})

test("#240 the copy names none of the template's issues, and never says to run init", () => {
  const ignored = gitIgnored()
  // What the dock writes, which names the engine's issues.
  const generated =
    /^\.claude\/(hooks\/design-delta-verify|skills\/design-delta)/
  const found = readdirSync(copy, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile())
    .map(e => path.relative(copy, path.join(e.parentPath, e.name)))
    .filter(file => !generated.test(file) && file !== "package-lock.json")
    .filter(file => !ignored.some(p => file.startsWith(p)))
    .flatMap(file =>
      readFileSync(path.join(copy, file), "utf8")
        .split("\n")
        // An issue's number, but not a color such as #000 or a page's #anchor.
        .filter(line =>
          /(?<![&\w./)])#(?!0+\b)\d{1,4}\b(?!-)|--figma-file/.test(line),
        )
        .map(line => `${file}: ${line.trim()}`),
    )
    .filter(line => !line.startsWith(".claude/skills/setup-system/"))
  assert.deepEqual(found, [])
})

test("#240 init leaves out the output of a dock that passes", () => {
  assert.match(run.stdout, /npx design-delta dock/)
  assert.doesNotMatch(run.stdout, /not active/)
})

// Either heading level the release workflow writes counts as a release.
test("#81 the copy starts its own changelog, with none of the template's releases", () => {
  const changelog = readFileSync(path.join(copy, "CHANGELOG.md"), "utf8")
  assert.match(changelog, /^# Changelog/)
  assert.doesNotMatch(changelog, /^###? \[?v?[0-9]/m)
  assert.doesNotMatch(changelog, /^## /m)
  assert.doesNotMatch(changelog, /0\.1\.[01]/)
})

test("#81 the copy starts at version 0.0.0, not the template's", () => {
  assert.equal(pkg.version, "0.0.0")
  assert.equal(lock.version, "0.0.0")
  assert.equal(lock.packages[""].version, "0.0.0")
})

// The template's unused tokens are a decision, recorded in design-delta.json
// (README § Tokens): the audit lists each unused semantic token as a warning
// and nothing else, never a primitive, in the template and in a copy init has
// renamed, whether or not its tokens/css has been built yet (#35, #119).
// Each audit runs on a copy of its own, never the checkout or the shared copy
// (#84), with the checkout's node_modules linked in so the engine resolves.
// The copy keeps .design-delta/snapshots, which a gather commits and the audit
// reads, and drops only the engine's uncommitted output (.gitignore).
const DESIGN_DELTA_OUTPUT = [
  ".design-delta/reports",
  ".design-delta/state.json",
]
const own = (from, name) => {
  const to = path.join(dir, name)
  const drop = new Set(
    ["tokens/css", ...DESIGN_DELTA_OUTPUT].map(rel => path.join(from, rel)),
  )
  cpSync(from, to, {
    recursive: true,
    filter: src => {
      const base = path.basename(src)
      return !drop.has(src) && (base === ".design-delta" || !SKIP.has(base))
    },
  })
  symlinkSync(path.join(ROOT, "node_modules"), path.join(to, "node_modules"))
  return to
}
const audit = cwd => {
  const out = spawnSync(
    path.join(ROOT, "node_modules/.bin/design-delta"),
    ["audit", "--json"],
    { cwd, encoding: "utf8" },
  )
  assert.equal(out.status, 0, out.stderr)
  return JSON.parse(out.stdout).findings
}
// The token build's own answer, which takes only the .json files (#135).
const primitiveIds = async cwd =>
  new Set(
    (await buildManifest({ cwd }))
      .filter(({ tier }) => tier === "primitive")
      .map(({ id }) => id),
  )
// Every finding is an unused semantic token, at warn: never an error, never a
// primitive, and the same list whether or not tokens/css is built. A font size
// no text style uses is one the built CSS does not declare: unemitted.
const onlyUnusedSemanticWarnings = async (cwd, built) => {
  const label = built ? "with tokens/css built" : "with no tokens/css"
  const findings = audit(cwd)
  const primitives = await primitiveIds(cwd)
  assert.ok(findings.length > 0, `${label}: no unused semantic token listed`)
  for (const f of findings) {
    const at = `${label}: ${f.ruleId} ${f.entity}`
    assert.match(f.ruleId, /^tokens\/token-(unreferenced|unemitted)$/, at)
    assert.equal(
      f.ruleId.endsWith("unemitted"),
      built && f.entity.startsWith("font-size."),
      at,
    )
    assert.equal(f.severity, "warn", at)
    assert.ok(!primitives.has(f.entity), `${at} is a primitive`)
  }
  // Built, a text style's shorthand reads its own parts, which the engine takes
  // for a use, so only a system with no tokens/css lists an unused one.
  return findings
    .map(f => f.entity)
    .filter(id => !id.startsWith("typography."))
    .sort()
}
const auditBeforeAndAfterBuild = async (cwd, prefix) => {
  const unbuilt = await onlyUnusedSemanticWarnings(cwd, false)
  await writeTokens(cwd)
  assert.match(
    readFileSync(path.join(cwd, "tokens/css/tokens.css"), "utf8"),
    new RegExp(`--${prefix}-`),
  )
  assert.deepEqual(await onlyUnusedSemanticWarnings(cwd, true), unbuilt)
}

test("#84 an audit's own copy keeps the committed design snapshots and drops the engine's output", () => {
  const from = path.join(dir, "snapshot-source")
  mkdirSync(path.join(from, ".design-delta/snapshots"), { recursive: true })
  mkdirSync(path.join(from, ".design-delta/reports"), { recursive: true })
  writeFileSync(path.join(from, ".design-delta/snapshots/figma.json"), "{}\n")
  writeFileSync(path.join(from, ".design-delta/reports/audit.json"), "{}\n")
  writeFileSync(path.join(from, ".design-delta/state.json"), "{}\n")
  const to = own(from, "snapshot-owned")
  assert.ok(existsSync(path.join(to, ".design-delta/snapshots/figma.json")))
  assert.ok(!existsSync(path.join(to, ".design-delta/reports")))
  assert.ok(!existsSync(path.join(to, ".design-delta/state.json")))
})

test("#35 #119 the template's audit lists only unused semantic tokens, as warnings, before and after its token build", async () => {
  await auditBeforeAndAfterBuild(own(ROOT, "template"), "ads")
})

test("#35 #119 an init'd copy's audit lists only unused semantic tokens, as warnings, before and after its token build", async () => {
  await auditBeforeAndAfterBuild(own(copy, "audited-copy"), "sds")
})

// A semantic token added after tokens/css was built is declared nowhere, so
// the engine reports it under tokens/token-unemitted, not -unreferenced: it is
// still only an unused token, and a warning like the rest (#119).
test("#119 a semantic token added after the token build is listed as a warning, not a review", async () => {
  const cwd = own(ROOT, "unemitted")
  await writeTokens(cwd)
  const file = path.join(cwd, "tokens/json/semantics/shape.json")
  const shape = JSON.parse(readFileSync(file, "utf8"))
  shape.radius.xl = { $type: "dimension", $value: "{radius.9999}" }
  writeFileSync(file, `${JSON.stringify(shape, null, 2)}\n`)

  const findings = audit(cwd)
  const added = findings.find(f => f.entity === "radius.xl")
  assert.ok(added, "the added token is not listed")
  assert.equal(added.ruleId, "tokens/token-unemitted")
  for (const f of findings)
    assert.equal(f.severity, "warn", `${f.ruleId} ${f.entity}`)
})

// Finder drops a .DS_Store into any folder it opens, and own() copies the
// checkout as it is: the primitive ids are read from the token files alone,
// past a non-JSON file and a subfolder beside them (#135).
test("#135 primitive ids are read past a .DS_Store and a subfolder in the primitives folder", async () => {
  const cwd = own(ROOT, "ds-store")
  const dir = path.join(cwd, "tokens/json/primitives")
  writeFileSync(path.join(dir, ".DS_Store"), "\0\u0001Bud1")
  mkdirSync(path.join(dir, "empty-folder"))

  const ids = await primitiveIds(cwd)
  assert.ok(ids.size > 0, "no primitive id read")
  assert.deepEqual(ids, await primitiveIds(ROOT))
})

// Last, so it sees what every test before it left behind (#84).
test("#84 the shared copy is not mutated by any test, so the tests pass in any order", () => {
  assert.deepEqual(fingerprint(copy), copyPrint)
})
