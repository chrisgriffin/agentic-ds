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

test("#85 #119 a copy with both examples removed by step 6 verifies green, its unused tokens only warnings", () => {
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

    // Step 6 as the skill words it: design-delta.json is left as it is, and
    // the tokens only the removed examples used are listed as warnings.
    const audit = spawnSync(
      "npx",
      ["--no-install", "design-delta", "audit", "--json"],
      { cwd: dir, encoding: "utf8" },
    )
    const findings = JSON.parse(audit.stdout).findings
    assert.ok(
      findings.length > 0,
      "the removed examples' tokens are not listed",
    )
    for (const f of findings) {
      // A font size ships only inside a text style, so an unused one is a token
      // the built CSS does not declare.
      assert.match(f.ruleId, /^tokens\/token-(unreferenced|unemitted)$/)
      if (f.ruleId.endsWith("unemitted"))
        assert.match(f.entity, /^font-size\./, f.message)
      assert.equal(f.severity, "warn", f.message)
    }

    const verify = spawnSync("npm", ["run", "drift:verify"], {
      cwd: dir,
      encoding: "utf8",
    })
    assert.equal(verify.status, 0, verify.stdout + verify.stderr)
    const run = spawnSync("npm", ["run", "drift:audit"], {
      cwd: dir,
      encoding: "utf8",
    })
    assert.match(run.stdout, /\b0 error\(s\)/, run.stdout + run.stderr)
    assert.match(run.stdout, /\b0 review\(s\)/, run.stdout + run.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("#240 the token tests pass once step 5 has renamed the brand's ramp", () => {
  const ROOT = fileURLToPath(root)
  const dir = mkdtempSync(path.join(tmpdir(), "setup-240-"))
  try {
    for (const entry of [
      "tokens",
      "components",
      "scripts",
      "tokens.config.mjs",
    ])
      cpSync(path.join(ROOT, entry), path.join(dir, entry), { recursive: true })
    symlinkSync(path.join(ROOT, "node_modules"), path.join(dir, "node_modules"))
    const [, ramp] = skill.match(/the template's is `color\.(\w+)`/)
    for (const [tier, from, to] of [
      ["primitives", `"${ramp}": {`, `"plum": {`],
      ["semantics", `{color.${ramp}.`, "{color.plum."],
    ]) {
      const colors = path.join(dir, `tokens/json/${tier}/color.json`)
      const text = readFileSync(colors, "utf8")
      assert.ok(text.includes(from), `${tier} has no ${from}`)
      writeFileSync(colors, text.replaceAll(from, to))
    }
    const run = spawnSync(
      process.execPath,
      ["--test", "tokens/scripts/*.test.mjs"],
      {
        cwd: dir,
        encoding: "utf8",
        // Set, even to nothing, Node skips the files and exits 0.
        env: { ...process.env, NODE_TEST_CONTEXT: undefined },
      },
    )
    assert.equal(run.status, 0, run.stdout)
    assert.match(run.stdout, /pass [1-9]/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("#119 the template ships unused tokens as warnings, with no exemption list", () => {
  const config = JSON.parse(
    readFileSync(new URL("design-delta.json", root), "utf8"),
  )
  assert.deepEqual(config.rules["tokens/token-unreferenced"], [
    "warn",
    { ignoreSources: ["tokens/json/primitives/*"] },
  ])
  assert.equal(config.rules["tokens/token-unemitted"], "warn")
  assert.equal(
    config.exemptions?.["tokens/token-unreferenced"],
    undefined,
    "design-delta.json still exempts unused tokens",
  )
})

test("#119 steps 7 and 8 keep only the unused-token rules' warnings, and step 7 fixes any other", () => {
  const step7 = skill.slice(skill.indexOf("## 7."), skill.indexOf("## 8."))
  const step8 = skill.slice(skill.indexOf("## 8."))
  for (const [label, text] of [
    ["step 7", step7],
    ["step 8", step8],
  ])
    for (const rule of ["token-unreferenced", "token-unemitted"])
      assert.match(
        text,
        new RegExp(`\\b${rule}\\b`),
        `${label} does not name ${rule}`,
      )
  assert.match(
    step7,
    /warning from any other rule/,
    "step 7 does not say to fix another rule's warning",
  )
  assert.doesNotMatch(
    step8,
    /the audit's warnings are the unused tokens/,
    "step 8 still calls every warning an unused token",
  )
})

test("#116 #119 step 6 adds no exemption for a removed example's tokens, and step 8 lists none", () => {
  const step6 = skill.slice(skill.indexOf("## 6."), skill.indexOf("## 7."))
  const step8 = skill.slice(skill.indexOf("## 8."))
  assert.doesNotMatch(step6, /`accepted`/, "step 6 still adds an exemption")
  assert.match(step6, /\bwarnings?\b/, "step 6 does not say they are warnings")
  assert.doesNotMatch(step8, /exempted/, "step 8 still lists exempted tokens")
})
