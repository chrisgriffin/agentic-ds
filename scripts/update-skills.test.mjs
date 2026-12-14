import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"

import { MANAGED } from "./update-skills.mjs"

// npm run update:skills (#96), run on a stand-in system against a stand-in
// source repository, so it touches neither this checkout nor the network.
// This checkout's module runs in a child process with the stand-in as its
// root, so coverage counts it; one test runs a copy of the script inside the
// stand-in, as `npm run update:skills` runs it there.
const script = fileURLToPath(new URL("update-skills.mjs", import.meta.url))
const RUN = `import { updateSkills } from ${JSON.stringify(pathToFileURL(script).href)}
updateSkills(process.argv[1], process.argv.slice(2))`
const skill = (name, body) =>
  `---\nname: ${name}\ndescription: ${body}\n---\n\n${body}\n`
const managed = (name, body) => `${skill(name, body)}\n${MANAGED}\n`

const write = (dir, files) => {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    writeFileSync(path.join(dir, rel), text)
  }
}

// Every git call ignores the machine's git config, so a global
// `commit.gpgsign` or `core.hooksPath` cannot make setup fail or prompt.
const GIT_ENV = {
  ...process.env,
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
}

// Makes `dir` a git repository with one commit of everything in it.
function commit(dir, env = GIT_ENV) {
  const git = (...args) =>
    execFileSync(
      "git",
      [
        ...["-c", "user.name=t", "-c", "user.email=t@t"],
        ...["-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null"],
        ...["-C", dir, ...args],
      ],
      { stdio: "ignore", env },
    )
  git("init", "--quiet")
  git("add", ".")
  git("commit", "--quiet", "-m", "skills")
}

// `t` is the running test: the stand-in folder is removed when it ends.
// `env` replaces GIT_ENV for setup's own git calls (the config test below).
// `folder` names the source's folder; `sourcePkg`, when set, is its package.json
// (a string is written as it is, so a test can hand it text that does not parse).
function setup(
  t,
  { pkg = {}, env = GIT_ENV, folder = "source", sourcePkg } = {},
) {
  const base = mkdtempSync(path.join(tmpdir(), "update-skills-test-"))
  t.after(() => rmSync(base, { recursive: true, force: true }))
  const source = path.join(base, folder)
  if (sourcePkg !== undefined)
    write(source, {
      "package.json":
        typeof sourcePkg === "string" ? sourcePkg : JSON.stringify(sourcePkg),
    })
  write(source, {
    ".claude/skills/fresh/SKILL.md": managed("fresh", "new upstream"),
    ".claude/skills/stale/SKILL.md": managed("stale", "improved"),
    ".claude/skills/current/SKILL.md": managed("current", "same"),
    ".claude/skills/claimed/SKILL.md": managed("claimed", "upstream"),
    ".claude/skills/unmanaged/SKILL.md": skill("unmanaged", "runs once"),
    // Named for the source repository, as the template's own skills are.
    ".claude/skills/source-named/SKILL.md": managed(
      "source-named",
      "then the source-fresh step",
    ),
  })
  commit(source, env)

  const system = path.join(base, "system")
  write(system, {
    "package.json": JSON.stringify(pkg),
    ".claude/skills/stale/SKILL.md": managed("stale", "old"),
    ".claude/skills/current/SKILL.md": managed("current", "same"),
    ".claude/skills/claimed/SKILL.md": skill("claimed", "my own edits"),
  })
  mkdirSync(path.join(system, "scripts"))
  copyFileSync(script, path.join(system, "scripts/update-skills.mjs"))
  const temp = path.join(base, "tmp")
  mkdirSync(temp)
  // `env` adds to the child's environment (an empty PATH, to hide git).
  const spawn = (argv, env) =>
    spawnSync(process.execPath, argv, {
      encoding: "utf8",
      env: { ...GIT_ENV, TMPDIR: temp, ...env },
    })
  const runWith = (env, ...args) =>
    spawn(["--input-type=module", "-e", RUN, system, ...args], env)
  const run = (...args) => runWith({}, ...args)
  const runCopy = (...args) =>
    spawn([path.join(system, "scripts/update-skills.mjs"), ...args])
  const read = name =>
    readFileSync(path.join(system, `.claude/skills/${name}/SKILL.md`), "utf8")
  return { base, source, system, temp, run, runWith, runCopy, read }
}

test("#96 adds a missing managed skill, updates a stale one, keeps a claimed one", t => {
  const { source, temp, run, read } = setup(t)
  const result = run("--from", source)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /✓ added {4}\.claude\/skills\/fresh\/SKILL\.md/)
  assert.match(result.stdout, /✓ updated {2}\.claude\/skills\/stale\/SKILL\.md/)
  assert.match(
    result.stdout,
    /✓ current {2}\.claude\/skills\/current\/SKILL\.md/,
  )
  assert.match(
    result.stdout,
    /- kept {5}\.claude\/skills\/claimed\/SKILL\.md \(yours/,
  )
  assert.equal(read("fresh"), managed("fresh", "new upstream"))
  assert.equal(read("stale"), managed("stale", "improved"))
  assert.equal(read("claimed"), skill("claimed", "my own edits"))
  assert.doesNotMatch(result.stdout, /unmanaged/)
  assert.deepEqual(readdirSync(temp), [], "the clone is removed")
})

test("#96 a skill the source carries without the managed line is never copied", t => {
  const { source, system, run } = setup(t)
  run("--from", source)
  assert.ok(!existsSync(path.join(system, ".claude/skills/unmanaged")))
})

test("#96 with no --from, package.json's skillsFrom is the source", t => {
  const base = setup(t)
  const { system, run, read } = base
  writeFileSync(
    path.join(system, "package.json"),
    JSON.stringify({ skillsFrom: base.source }),
  )
  const result = run()
  assert.equal(result.status, 0, result.stderr)
  assert.equal(read("fresh"), managed("fresh", "new upstream"))
})

test("#96 in a created system, a skill named for the source arrives named for the system, folder and text", t => {
  const base = setup(t)
  const { system, run, read } = base
  writeFileSync(
    path.join(system, "package.json"),
    JSON.stringify({ name: "acme", skillsFrom: base.source }),
  )
  const result = run()
  assert.equal(result.status, 0, result.stderr)
  assert.match(
    result.stdout,
    /✓ added {4}\.claude\/skills\/acme-named\/SKILL\.md/,
  )
  assert.equal(
    read("acme-named"),
    managed("acme-named", "then the acme-fresh step"),
  )
  assert.ok(!existsSync(path.join(system, ".claude/skills/source-named")))
})

// The source names itself in its package.json's repository.url, as the
// template does; its package name is a different one, not the name its
// skills carry.
const SOURCE_PKG = {
  name: "create-source",
  repository: { url: "git+https://github.com/someone/source.git" },
}

test("#106 a created system updating from a source in a folder of another name maps the source's name to its own", t => {
  const { source, system, run, read } = setup(t, {
    folder: "my-fork",
    sourcePkg: SOURCE_PKG,
    pkg: { name: "acme", skillsFrom: "https://github.com/someone/source.git" },
  })
  const result = run("--from", source)
  assert.equal(result.status, 0, result.stderr)
  assert.match(
    result.stdout,
    /✓ added {4}\.claude\/skills\/acme-named\/SKILL\.md/,
  )
  assert.equal(
    read("acme-named"),
    managed("acme-named", "then the acme-fresh step"),
  )
  assert.ok(!existsSync(path.join(system, ".claude/skills/source-named")))
})

test("#106 a --from ending in the source's name and .git still maps the same way", t => {
  const { source, system, run, read } = setup(t, {
    folder: "source.git",
    sourcePkg: SOURCE_PKG,
    pkg: { name: "acme", skillsFrom: "https://github.com/someone/source.git" },
  })
  assert.equal(run("--from", source).status, 0)
  assert.equal(
    read("acme-named"),
    managed("acme-named", "then the acme-fresh step"),
  )
  assert.ok(!existsSync(path.join(system, ".claude/skills/source-named")))
})

// A repository named by npm's string shorthand, or by a full URL string,
// names the source the same way (#106).
for (const repository of [
  "github:someone/source",
  "someone/source",
  "https://github.com/someone/source.git",
])
  test(`#106 a string repository ${JSON.stringify(repository)} maps the source's name, whatever the folder`, t => {
    const { source, system, run, read } = setup(t, {
      folder: "my-fork",
      sourcePkg: { name: "create-source", repository },
      pkg: {
        name: "acme",
        skillsFrom: "https://github.com/someone/source.git",
      },
    })
    const result = run("--from", source)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(
      read("acme-named"),
      managed("acme-named", "then the acme-fresh step"),
    )
    assert.ok(!existsSync(path.join(system, ".claude/skills/source-named")))
  })

// A source package.json that names no repository falls back to --from: it
// never maps an empty name (which would write the system's name between
// every character) and never ends in a stack trace (#106).
for (const [label, text] of [
  ["an empty repository.url", JSON.stringify({ repository: { url: "" } })],
  ["a blank repository.url", JSON.stringify({ repository: { url: "  " } })],
  [
    "a repository.url of only .git",
    JSON.stringify({ repository: { url: ".git" } }),
  ],
  ["an empty string repository", JSON.stringify({ repository: "" })],
  ["a non-string repository.url", JSON.stringify({ repository: { url: 7 } })],
  ["a package.json that parses to null", "null"],
  ["a package.json that does not parse", "{ not json"],
])
  test(`#106 ${label} falls back to the last segment of --from`, t => {
    const { source, system, run, read } = setup(t, {
      sourcePkg: text,
      pkg: {
        name: "acme",
        skillsFrom: "https://github.com/someone/source.git",
      },
    })
    const result = run("--from", source)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(
      read("acme-named"),
      managed("acme-named", "then the acme-fresh step"),
    )
    assert.equal(read("fresh"), managed("fresh", "new upstream"))
    assert.deepEqual(readdirSync(path.join(system, ".claude/skills")).sort(), [
      "acme-named",
      "claimed",
      "current",
      "fresh",
      "stale",
    ])
  })

test("#96 with no skillsFrom (the source itself), names are left as they are", t => {
  const { source, system, run } = setup(t, { pkg: { name: "acme" } })
  assert.equal(run("--from", source).status, 0)
  assert.ok(
    existsSync(path.join(system, ".claude/skills/source-named/SKILL.md")),
  )
})

test("#96 a clone that fails writes nothing and exits 1", t => {
  const { system, temp, run, read } = setup(t)
  const result = run("--from", path.join(system, "no-such-repo"))
  assert.equal(result.status, 1)
  assert.match(result.stderr, /^ {2}✗ cloning .* failed; nothing was written\./)
  assert.ok(!existsSync(path.join(system, ".claude/skills/fresh")))
  assert.equal(read("stale"), managed("stale", "old"))
  assert.deepEqual(readdirSync(temp), [], "the clone is removed")
})

test("#96 an unknown argument, or --from with no value, exits 1", t => {
  const { run } = setup(t)
  for (const args of [["--form", "x"], ["--from"]]) {
    const result = run(...args)
    assert.equal(result.status, 1, args.join(" "))
    assert.match(result.stderr, /^ {2}✗ .*\n\nusage: npm run update:skills/)
  }
})

test("#96 setup removes its stand-in folder when the test ends", async t => {
  let base
  await t.test("a test that uses setup", st => {
    base = setup(st).base
    assert.ok(existsSync(base))
  })
  assert.ok(!existsSync(base), `${base} is left behind`)
})

test("#96 setup commits under a global config that signs commits and runs hooks", t => {
  // A global config with gpgsign on, a signing program that always fails and
  // a hooks path whose pre-commit refuses: setup's own -c flags must win.
  const dir = mkdtempSync(path.join(tmpdir(), "update-skills-config-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const hooks = path.join(dir, "hooks")
  write(hooks, { "pre-commit": "#!/bin/sh\nexit 1\n" })
  execFileSync("chmod", ["+x", path.join(hooks, "pre-commit")])
  const config = path.join(dir, "gitconfig")
  writeFileSync(
    config,
    `[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = false\n[core]\n\thooksPath = ${hooks}\n`,
  )
  const { source, run, read } = setup(t, {
    env: { ...process.env, GIT_CONFIG_GLOBAL: config },
  })
  const result = run("--from", source)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(read("fresh"), managed("fresh", "new upstream"))
})

test("#96 run as a script, it updates the system that holds it", t => {
  const { source, runCopy, read } = setup(t)
  const result = runCopy("--from", source)
  assert.equal(result.status, 0, result.stderr)
  assert.equal(read("fresh"), managed("fresh", "new upstream"))
})

test("#96 run as a script from this checkout, it refuses an unknown argument before reading anything", () => {
  const result = spawnSync(process.execPath, [script, "--bogus"], {
    encoding: "utf8",
    env: GIT_ENV,
  })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /^ {2}✗ unknown argument "--bogus"\n\nusage:/)
})

test("#96 --from followed by another flag has no value and exits 1", t => {
  const { run } = setup(t)
  const result = run("--from", "--quiet")
  assert.equal(result.status, 1)
  assert.match(result.stderr, /^ {2}✗ --from needs a value\n\nusage:/)
})

test("#96 with no --from and no skillsFrom, package.json's repository.url is the source, its git+ prefix dropped", t => {
  const base = setup(t)
  const { system, run, read } = base
  writeFileSync(
    path.join(system, "package.json"),
    JSON.stringify({ repository: { url: `git+${base.source}` } }),
  )
  const result = run()
  assert.equal(result.status, 0, result.stderr)
  assert.equal(read("fresh"), managed("fresh", "new upstream"))
})

for (const [label, pkg] of [
  ["no repository", {}],
  ["a repository with no url", { repository: { type: "git" } }],
])
  test(`#96 with no --from, no skillsFrom and ${label}, it exits 1 naming the missing source`, t => {
    const { system, temp, run, read } = setup(t, { pkg })
    const result = run()
    assert.equal(result.status, 1)
    assert.match(
      result.stderr,
      /^ {2}✗ no source: package\.json has no skillsFrom\n\nusage:/,
    )
    assert.ok(!existsSync(path.join(system, ".claude/skills/fresh")))
    assert.equal(read("stale"), managed("stale", "old"))
    assert.deepEqual(readdirSync(temp), [], "no clone is made")
  })

test("#96 with no git on the path, it exits 1 naming the error and writes nothing", t => {
  const { source, system, temp, runWith } = setup(t)
  const result = runWith(
    { PATH: path.join(system, "no-such-dir") },
    "--from",
    source,
  )
  assert.equal(result.status, 1)
  assert.match(
    result.stderr,
    /^ {2}✗ cloning .* failed; nothing was written\.\n.*ENOENT/,
  )
  assert.ok(!existsSync(path.join(system, ".claude/skills/fresh")))
  assert.deepEqual(readdirSync(temp), [], "the clone is removed")
})

test("#96 a source with no .claude/skills, or a skill folder with no SKILL.md, writes nothing", t => {
  const { base, system, temp, run, read } = setup(t)
  for (const [folder, files] of [
    ["bare", { "README.md": "no skills\n" }],
    ["empty-skill", { ".claude/skills/fresh/notes.md": "no SKILL.md\n" }],
  ]) {
    const source = path.join(base, folder)
    write(source, files)
    commit(source)
    const result = run("--from", source)
    assert.equal(result.status, 0, result.stderr)
    assert.equal(result.stdout, "", folder)
    assert.ok(!existsSync(path.join(system, ".claude/skills/fresh")), folder)
  }
  assert.equal(read("stale"), managed("stale", "old"))
  assert.deepEqual(readdirSync(temp), [], "the clone is removed")
})

test("#106 a source with no package.json and a --from with no name maps nothing", t => {
  // A --from of the source's .git folder ends in an empty name once `.git`
  // is dropped, so even a created system leaves every name as it is.
  const { source, system, run } = setup(t, {
    pkg: { name: "acme", skillsFrom: "https://github.com/someone/source.git" },
  })
  const result = run("--from", path.join(source, ".git"))
  assert.equal(result.status, 0, result.stderr)
  assert.match(
    result.stdout,
    /✓ added {4}\.claude\/skills\/source-named\/SKILL\.md/,
  )
  assert.ok(!existsSync(path.join(system, ".claude/skills/acme-named")))
})
