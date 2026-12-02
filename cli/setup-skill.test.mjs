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

// The setup skill a copy runs once after init (#59). It ships in the template
// but only ever runs in a copy; cli/agent-skills.test.mjs checks its paths and
// that init leaves it whole, with the other skills (#96).

const root = new URL("../", import.meta.url)
const file = ".claude/skills/setup-system/SKILL.md"
const skill = existsSync(new URL(file, root))
  ? readFileSync(new URL(file, root), "utf8")
  : ""
test("#59 the skill ships, named setup-system", () => {
  assert.ok(skill, `${file} is missing`)
  assert.match(skill, /^---\nname: setup-system\ndescription: \S.*\n---\n/)
})

test("#59 init's and create's closing lines name /setup-system", () => {
  for (const f of ["scripts/init.mjs", "cli/create.mjs"])
    assert.match(readFileSync(new URL(f, root), "utf8"), /\/setup-system/, f)
})

test("#73 create's closing line names the skill's file, for a session opened elsewhere", () => {
  const create = readFileSync(new URL("cli/create.mjs", root), "utf8")
  const closing = create.slice(create.lastIndexOf("console.log("))
  assert.ok(
    closing.includes(file),
    `create's closing line does not name ${file}`,
  )
})

test("#85 a copy with both examples removed by step 6 audits at 0 review(s)", () => {
  const step6 = skill.slice(skill.indexOf("## 6."), skill.indexOf("## 7."))
  for (const needle of ["README.md` § Tokens", "npm run drift:audit"])
    assert.ok(step6.includes(needle), `step 6 does not name ${needle}`)

  const ROOT = fileURLToPath(root)
  const dir = mkdtempSync(path.join(tmpdir(), "setup-85-"))
  try {
    cpSync(ROOT, dir, {
      recursive: true,
      filter: src => !/[/\\](node_modules|\.git|storybook-static)$/.test(src),
    })
    symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"))
    for (const name of ["button", "card"])
      rmSync(path.join(dir, "components", name), { recursive: true })

    // Step 6 as the skill words it: each token-unreferenced finding the audit
    // now reports becomes an accepted exemption shaped like the shipped ones.
    const audit = spawnSync(
      "npx",
      ["--no-install", "design-delta", "audit", "--json"],
      {
        cwd: dir,
        encoding: "utf8",
      },
    )
    const file = path.join(dir, "design-delta.json")
    const config = JSON.parse(readFileSync(file, "utf8"))
    const list = config.exemptions["tokens/token-unreferenced"]
    for (const f of JSON.parse(audit.stdout).findings) {
      assert.equal(f.ruleId, "tokens/token-unreferenced", f.message)
      list.push({ ...list[0], entity: f.entity })
    }
    writeFileSync(file, JSON.stringify(config, null, 2) + "\n")

    const run = spawnSync("npm", ["run", "drift:audit"], {
      cwd: dir,
      encoding: "utf8",
    })
    assert.match(run.stdout, /\b0 review\(s\)/, run.stdout + run.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("#116 a removed example's tokens are deleted, and the owner sees each one", () => {
  const step2 = skill.slice(skill.indexOf("## 2."), skill.indexOf("## 3."))
  const step6 = skill.slice(skill.indexOf("## 6."), skill.indexOf("## 7."))
  const step8 = skill.slice(skill.indexOf("## 8."))
  assert.match(
    step2,
    /step\s+6\s+deletes/,
    "step 2 does not tell the owner a dropped example's tokens are deleted",
  )
  assert.match(
    step6,
    /narrow\s+the\s+semantic\s+layer/,
    "step 6 does not narrow the semantic layer",
  )
  assert.doesNotMatch(
    step6,
    /as\s+the\s+owner\s+answered/,
    "step 6 still follows an answer step 2 no longer asks for",
  )
  assert.match(
    step6,
    /\blist\b/,
    "step 6 keeps no list of the tokens it deleted or exempted",
  )
  assert.match(
    step8,
    /each\s+token\s+step\s+6\s+deleted\s+or\s+exempted/i,
    "step 8 does not name each token step 6 deleted or exempted",
  )
})

test("#116 a copy with both examples removed and the layer narrowed as step 6 says keeps every token still used", () => {
  const step6 = skill.slice(skill.indexOf("## 6."), skill.indexOf("## 7."))
  for (const needle of [
    "git grep --untracked",
    ".storybook/",
    "scripts/scaffold-component.mjs",
    "npm run build:tokens",
  ])
    assert.ok(step6.includes(needle), `step 6 does not name ${needle}`)

  const ROOT = fileURLToPath(root)
  const dir = mkdtempSync(path.join(tmpdir(), "setup-116-"))
  try {
    cpSync(ROOT, dir, {
      recursive: true,
      filter: src => !/[/\\](node_modules|\.git|storybook-static)$/.test(src),
    })
    symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"))
    for (const name of ["button", "card"])
      rmSync(path.join(dir, "components", name), { recursive: true })

    const { stdout } = spawnSync(
      "npx",
      ["--no-install", "design-delta", "audit", "--json"],
      { cwd: dir, encoding: "utf8" },
    )
    const prefix = readFileSync(
      path.join(dir, "tokens/scripts/source.mjs"),
      "utf8",
    ).match(/PREFIX = "([\w-]+)"/)[1]
    const configFile = path.join(dir, "design-delta.json")
    const config = JSON.parse(readFileSync(configFile, "utf8"))
    const list = config.exemptions["tokens/token-unreferenced"]
    const semDir = path.join(dir, "tokens/json/semantics")
    const deleted = []
    // Step 6 as the skill words it: search for each form of the id outside
    // the token source, keep a match as an exemption, delete the rest.
    for (const f of JSON.parse(stdout).findings) {
      assert.equal(f.ruleId, "tokens/token-unreferenced", f.message)
      const id = f.entity
      const forms = [
        `--${prefix}-${id.replaceAll(".", "-")}`,
        id,
        id.split(".").slice(1).join("."),
      ].filter(s => s.includes(".") || s.startsWith("--"))
      const grep = spawnSync(
        "git",
        [
          "grep",
          "--untracked",
          "-lF",
          ...forms.flatMap(s => ["-e", s]),
          "--",
          ".",
          ":!components/button",
          ":!components/card",
          ":!tokens/json",
          ":!tokens/css",
          ":!design-delta.json",
        ],
        { cwd: ROOT, encoding: "utf8" },
      )
      if (grep.stdout.trim()) {
        list.push({ ...list[0], entity: id })
        continue
      }
      for (const file of readdirSync(semDir)) {
        const p = path.join(semDir, file)
        const tree = JSON.parse(readFileSync(p, "utf8"))
        const keys = id.split(".")
        const parent = keys.slice(0, -1).reduce((n, k) => n?.[k], tree)
        if (!parent?.[keys.at(-1)]) continue
        delete parent[keys.at(-1)]
        writeFileSync(p, JSON.stringify(tree, null, 2) + "\n")
        deleted.push(id)
      }
    }
    writeFileSync(configFile, JSON.stringify(config, null, 2) + "\n")
    assert.ok(deleted.length > 0, "step 6 narrowed nothing")

    const build = spawnSync("npm", ["run", "build:tokens"], {
      cwd: dir,
      encoding: "utf8",
    })
    assert.equal(build.status, 0, build.stdout + build.stderr)
    const css = readFileSync(path.join(dir, "tokens/css/tokens.css"), "utf8")
    const used = [
      ...readdirSync(path.join(dir, ".storybook/pages"))
        .filter(f => f.endsWith(".css"))
        .map(f => path.join(".storybook/pages", f)),
      "scripts/scaffold-component.mjs",
    ].flatMap(f =>
      [
        ...readFileSync(path.join(dir, f), "utf8").matchAll(
          new RegExp(`var\\((--${prefix}-[\\w-]+)`, "g"),
        ),
      ].map(m => [f, m[1]]),
    )
    assert.ok(used.length > 0)
    for (const [f, v] of used)
      assert.ok(css.includes(`${v}:`), `${f} uses ${v}, which step 6 deleted`)

    const tokens = spawnSync(
      process.execPath,
      ["--test", "tokens/scripts/tokens.test.mjs"],
      { cwd: dir, encoding: "utf8" },
    )
    assert.equal(tokens.status, 0, tokens.stdout + tokens.stderr)
    const run = spawnSync("npm", ["run", "drift:audit"], {
      cwd: dir,
      encoding: "utf8",
    })
    assert.match(run.stdout, /\b0 review\(s\)/, run.stdout + run.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
