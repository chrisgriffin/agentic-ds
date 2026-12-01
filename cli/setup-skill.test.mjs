import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
  cpSync,
  existsSync,
  mkdtempSync,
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

test("#116 the owner chooses what happens to a removed example's tokens, and sees each one", () => {
  const step2 = skill.slice(skill.indexOf("## 2."), skill.indexOf("## 3."))
  const step6 = skill.slice(skill.indexOf("## 6."), skill.indexOf("## 7."))
  const step8 = skill.slice(skill.indexOf("## 8."))
  assert.match(
    step2,
    /narrow\s+the\s+semantic\s+layer/,
    "step 2 does not ask whether to narrow the semantic layer",
  )
  assert.match(
    step2,
    /exemption/,
    "step 2 does not offer keeping the tokens as exemptions",
  )
  assert.match(step6, /step\s+2/, "step 6 does not follow step 2's answer")
  assert.match(
    step6,
    /\blist\b/,
    "step 6 keeps no list of the tokens it exempted",
  )
  assert.match(
    step8,
    /each\s+token\s+step\s+6\s+exempted/i,
    "step 8 does not name each token step 6 exempted",
  )
})
