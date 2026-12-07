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

import { loadSource } from "../tokens/scripts/source.mjs"

// scripts/init.mjs on a copy of the template, with npm and npx replaced by
// stubs on PATH: the install, dock and format steps each leave a mark in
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
])

// Each step adds its mark to both files, as an install or dock would.
const STUB = `#!${process.execPath}
const fs = require("fs")
const args = process.argv.slice(2).join(" ")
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

let dir, copy, fleetCopy, pkg, lock, run, fleetRun, copyPrint
before(() => {
  dir = mkdtempSync(path.join(tmpdir(), "init-manifest-"))
  copy = path.join(dir, "copy")
  fleetCopy = path.join(dir, "fleet-copy")
  for (const to of [copy, fleetCopy])
    cpSync(ROOT, to, {
      recursive: true,
      filter: src => !SKIP.has(path.basename(src)),
    })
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
  const bin = path.join(dir, "bin")
  mkdirSync(bin)
  for (const name of ["npm", "npx"]) {
    writeFileSync(path.join(bin, name), STUB)
    chmodSync(path.join(bin, name), 0o755)
  }
  const init = (cwd, ...flags) =>
    spawnSync(
      process.execPath,
      [
        "scripts/init.mjs",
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
        cwd,
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        },
      },
    )
  run = init(copy)
  fleetRun = init(fleetCopy, "--fleet")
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

// The gate stub a --fleet copy keeps fires on a finished run of each CI
// workflow it lists by `name:`; init removes init-check.yml, so the list names
// only workflows the copy still has.
test("a copy made with --fleet lists only its own CI workflows in the gate stub", () => {
  const workflowsDir = path.join(fleetCopy, ".github/workflows")
  const names = new Set(
    readdirSync(workflowsDir).map(
      f =>
        readFileSync(path.join(workflowsDir, f), "utf8").match(
          /^name:\s*(.+?)\s*$/m,
        )?.[1],
    ),
  )
  const gate = readFileSync(
    path.join(workflowsDir, "evaluator-gate.yml"),
    "utf8",
  )
  const listed = gate
    .match(/^\s*workflows:\s*\[([^\]]*)\]/m)[1]
    .split(",")
    .map(w => w.trim())
  assert.ok(listed.length, "the gate stub lists a CI workflow")
  assert.ok(
    !listed.includes("Init Check"),
    "Init Check leaves with init-check.yml",
  )
  for (const name of listed)
    assert.ok(names.has(name), `${name} is in the copy`)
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
  for (const key of ["bin", "files", "publishConfig"])
    assert.equal(pkg[key], undefined, `package.json keeps ${key}`)
  assert.ok(
    !existsSync(path.join(copy, ".github/workflows/publish.yml")),
    "the copy keeps publish.yml",
  )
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
// The token build's own reader, which takes only the .json files (#135).
const primitiveIds = cwd =>
  loadSource(path.join(cwd, "tokens/json")).PRIMITIVE_IDS
// Every finding is an unused semantic token, at warn: never an error, never a
// primitive, and the same list whether or not tokens/css is built.
const onlyUnusedSemanticWarnings = (cwd, label) => {
  const findings = audit(cwd)
  const primitives = primitiveIds(cwd)
  assert.ok(findings.length > 0, `${label}: no unused semantic token listed`)
  for (const f of findings) {
    const at = `${label}: ${f.ruleId} ${f.entity}`
    assert.equal(f.ruleId, "tokens/token-unreferenced", at)
    assert.equal(f.severity, "warn", at)
    assert.ok(!primitives.has(f.entity), `${at} is a primitive`)
  }
  return findings.map(f => f.entity).sort()
}
const auditBeforeAndAfterBuild = (cwd, prefix) => {
  const unbuilt = onlyUnusedSemanticWarnings(cwd, "with no tokens/css")
  const build = spawnSync(process.execPath, ["tokens/scripts/build-css.mjs"], {
    cwd,
    encoding: "utf8",
  })
  assert.equal(build.status, 0, build.stderr)
  assert.match(
    readFileSync(path.join(cwd, "tokens/css/tokens.css"), "utf8"),
    new RegExp(`--${prefix}-`),
  )
  assert.deepEqual(
    onlyUnusedSemanticWarnings(cwd, "with tokens/css built"),
    unbuilt,
  )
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

test("#35 #119 the template's audit lists only unused semantic tokens, as warnings, before and after its token build", () => {
  auditBeforeAndAfterBuild(own(ROOT, "template"), "ads")
})

test("#35 #119 an init'd copy's audit lists only unused semantic tokens, as warnings, before and after its token build", () => {
  auditBeforeAndAfterBuild(own(copy, "audited-copy"), "sds")
})

// A semantic token added after tokens/css was built is declared nowhere, so
// the engine reports it under tokens/token-unemitted, not -unreferenced: it is
// still only an unused token, and a warning like the rest (#119).
test("#119 a semantic token added after the token build is listed as a warning, not a review", () => {
  const cwd = own(ROOT, "unemitted")
  const build = spawnSync(process.execPath, ["tokens/scripts/build-css.mjs"], {
    cwd,
    encoding: "utf8",
  })
  assert.equal(build.status, 0, build.stderr)
  const file = path.join(cwd, "tokens/json/semantics/shape.json")
  const shape = JSON.parse(readFileSync(file, "utf8"))
  shape.radius.xl = { $type: "dimension", $value: "{radius.full}" }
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
test("#135 primitive ids are read past a .DS_Store and a subfolder in the primitives folder", () => {
  const cwd = own(ROOT, "ds-store")
  const dir = path.join(cwd, "tokens/json/primitives")
  writeFileSync(path.join(dir, ".DS_Store"), "\0\u0001Bud1")
  mkdirSync(path.join(dir, "empty-folder"))

  const ids = primitiveIds(cwd)
  assert.ok(ids.size > 0, "no primitive id read")
  assert.deepEqual(ids, primitiveIds(ROOT))
})

// Last, so it sees what every test before it left behind (#84).
test("#84 the shared copy is not mutated by any test, so the tests pass in any order", () => {
  assert.deepEqual(fingerprint(copy), copyPrint)
})
