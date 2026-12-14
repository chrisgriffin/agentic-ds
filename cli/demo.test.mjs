import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, test } from "node:test"
import { fileURLToPath } from "node:url"

// npm run demo: the create command run against this checkout in a fresh
// demo-ds folder under the system temp folder, which TMPDIR points here.
const ROOT = fileURLToPath(new URL("..", import.meta.url))
const VALUES = ["--prefix", "dd", "--owner", "sample-owner", "--no-init"]

let dir
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "demo-"))
})
afterEach(() => {
  rmSync(dir, { recursive: true, force: true })
})

// `env` adds to the demo's environment.
const demoWith = (env, ...args) =>
  spawnSync(process.execPath, [path.join(ROOT, "cli/demo.mjs"), ...args], {
    encoding: "utf8",
    env: { ...process.env, TMPDIR: dir, ...env },
  })
const demo = (...args) => demoWith({}, ...args)
const folder = () => path.join(dir, "demo-ds")

// The closing row naming the folder the demo ends on (#88).
const endsOn = (stdout, f) =>
  stdout
    .split("\n")
    .some(
      line => line.replace(/^ {4}Demo +/, "") === f && /^ {4}Demo /.test(line),
    )

test("the demo sets up demo-ds in the temp folder and ends on its path and git status", () => {
  const run = demo(...VALUES)
  assert.equal(run.status, 0, run.stderr)
  assert.ok(existsSync(path.join(folder(), "scripts/init.mjs")))
  assert.ok(endsOn(run.stdout, folder()), run.stdout)
  // A new repository with nothing committed: every file is untracked.
  assert.match(run.stdout, /^ {4}git status {2}\d+ untracked$/m)
})

test("each run starts from a fresh folder", () => {
  assert.equal(demo(...VALUES).status, 0)
  writeFileSync(path.join(folder(), "stale.txt"), "left by the last run")
  const run = demo(...VALUES)
  assert.equal(run.status, 0, run.stderr)
  assert.ok(!existsSync(path.join(folder(), "stale.txt")))
})

test("arguments reach the create command, and its exit code is the demo's", () => {
  const run = demo("--prefix", "9", "--owner", "sample-owner", "--no-init")
  assert.equal(run.status, 1)
  assert.match(run.stderr, /--prefix "9" is not valid/)
})

// A git on PATH that runs `script` (sh, with "$@" the arguments and $real the
// real git) before handing everything to the real one.
const wrappedGit = script => {
  const real = spawnSync("sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).stdout.trim()
  const bin = path.join(dir, "bin")
  mkdirSync(bin)
  writeFileSync(
    path.join(bin, "git"),
    `#!/bin/sh\nreal="${real}"\n${script}\nexec "$real" "$@"\n`,
  )
  chmodSync(path.join(bin, "git"), 0o755)
  return { PATH: `${bin}${path.delimiter}${process.env.PATH}` }
}

// The create command clones, so an uncommitted change is not in the template
// it copies (the create command itself runs from disk). This checkout's state
// is the test's to set: its `git status` is answered from a stand-in
// repository, clean until the test writes a file into it.
const standInCheckout = () => {
  const standIn = path.join(dir, "checkout")
  mkdirSync(standIn)
  spawnSync("git", ["-C", standIn, "init", "--quiet"])
  const env = wrappedGit(
    `if [ "$1" = -C ] && [ "$2" = "${realpathSync(ROOT)}" ] && [ "$3" = status ]; then shift 2; exec "$real" -C "${standIn}" "$@"; fi`,
  )
  return { standIn, env }
}

test("a checkout with uncommitted changes is warned before the run, and a clean one is not", () => {
  const { standIn, env } = standInCheckout()
  const clean = demoWith(env, ...VALUES)
  assert.equal(clean.status, 0, clean.stderr)
  assert.doesNotMatch(clean.stderr, /uncommitted changes/)
  writeFileSync(path.join(standIn, "uncommitted.txt"), "not committed")
  const dirty = demoWith(env, ...VALUES)
  assert.equal(dirty.status, 0, dirty.stderr)
  assert.match(
    dirty.stderr,
    /uncommitted changes; the template the demo copies is its last commit/,
  )
})

// A passed-through --dir wins (FR-002), so the closing lines are about the
// folder it names, and that folder is never wiped: it is the person's.
test("a passed-through --dir is the folder the demo sets up and reports on", () => {
  writeFileSync(path.join(dir, "keep.txt"), "")
  mkdirSync(folder())
  writeFileSync(path.join(folder(), "untouched.txt"), "")
  const first = path.join(dir, "first")
  const named = path.join(dir, "named")
  const run = demo(...VALUES, "--dir", first, "--dir", named)
  assert.equal(run.status, 0, run.stderr)
  assert.ok(existsSync(path.join(named, "scripts/init.mjs")))
  assert.ok(!existsSync(first))
  assert.ok(existsSync(path.join(folder(), "untouched.txt")))
  assert.ok(endsOn(run.stdout, named), run.stdout)
  assert.match(run.stdout, /^ {4}git status {2}\d+ untracked$/m)
})

test("a --dir the create command refuses is left as it was", () => {
  const named = path.join(dir, "named")
  mkdirSync(named)
  writeFileSync(path.join(named, "mine.txt"), "")
  const run = demo(...VALUES, "--dir", named)
  assert.equal(run.status, 1)
  assert.ok(existsSync(path.join(named, "mine.txt")))
  assert.ok(endsOn(run.stdout, named), run.stdout)
  assert.doesNotMatch(run.stdout, /git status/)
})

test("--dir as another flag's value names no folder", () => {
  const run = demo(...VALUES, "--author", "--dir")
  assert.equal(run.status, 0, run.stderr)
  assert.ok(existsSync(path.join(folder(), "scripts/init.mjs")))
  assert.ok(endsOn(run.stdout, folder()), run.stdout)
})

test("a value flag left without its value reaches the create command, which refuses it", () => {
  const run = demo(...VALUES, "--author")
  assert.equal(run.status, 1)
  assert.match(run.stderr, /^ {2}✗ --author needs a value/m)
  assert.ok(endsOn(run.stdout, folder()), run.stdout)
  assert.doesNotMatch(run.stdout, /git status/)
})

test("a named folder in a clean repository the create command refuses is reported clean", () => {
  const named = path.join(dir, "named")
  mkdirSync(named)
  const git = (...args) =>
    spawnSync(
      "git",
      ["-C", named, "-c", "user.name=t", "-c", "user.email=t@t", ...args],
      { encoding: "utf8" },
    )
  git("init", "--quiet")
  writeFileSync(path.join(named, "README.md"), "mine\n")
  git("add", "-A")
  assert.equal(git("commit", "--quiet", "-m", "mine").status, 0)
  const run = demo("--prefix", "9", "--owner", "o", "--no-init", "--dir", named)
  assert.equal(run.status, 1)
  assert.ok(endsOn(run.stdout, named), run.stdout)
  assert.match(run.stdout, /^ {4}git status {2}clean$/m)
})

// The create command has no exit code when a signal ends it; the git it runs
// to clone kills it and stops there, so nothing writes after the test ends.
test("a create command killed by a signal fails the demo", () => {
  const run = demoWith(
    wrappedGit('if [ "$1" = clone ]; then kill -KILL "$PPID"; exit 1; fi'),
    ...VALUES,
  )
  assert.equal(run.status, 1)
  assert.ok(endsOn(run.stdout, folder()), run.stdout)
})

// --clean removes the demo's own folder and nothing else (#90).
test("--clean removes demo-ds and runs nothing else, and says so when nothing is there", () => {
  assert.equal(demo(...VALUES).status, 0)
  assert.ok(existsSync(folder()))
  const run = demo("--clean")
  assert.equal(run.status, 0, run.stderr)
  assert.ok(!existsSync(folder()))
  // One line and nothing else: the create command never ran.
  assert.equal(run.stdout, `  ✓ Removed   ${folder()}\n`)
  const again = demo("--clean")
  assert.equal(again.status, 0, again.stderr)
  assert.equal(again.stdout, `  ✓ Clean     nothing at ${folder()}\n`)
})

// FR-001: --clean runs nothing else, the uncommitted-changes warning included.
test("--clean in a checkout with uncommitted changes removes demo-ds without the warning", () => {
  const { standIn, env } = standInCheckout()
  writeFileSync(path.join(standIn, "uncommitted.txt"), "not committed")
  mkdirSync(folder())
  const run = demoWith(env, "--clean")
  assert.equal(run.status, 0, run.stderr)
  assert.equal(run.stderr, "")
  assert.equal(run.stdout, `  ✓ Removed   ${folder()}\n`)
  assert.ok(!existsSync(folder()))
})

// --clean is the demo's flag only in a flag's place: as a free-text flag's
// value it is that value, and the demo runs as it would with any other.
for (const flag of ["--description", "--author"])
  test(`--clean as ${flag}'s value is that value, and the demo runs`, () => {
    const run = demo(...VALUES, flag, "--clean")
    assert.equal(run.status, 0, run.stderr)
    assert.doesNotMatch(run.stderr, /--clean takes no other argument/)
    assert.ok(existsSync(path.join(folder(), "scripts/init.mjs")))
    assert.ok(endsOn(run.stdout, folder()), run.stdout)
  })

// After a flag that takes no value from a dash word, --clean is a flag again,
// as the create command reads it: refused, since it is not alone.
test("--clean after --dir is --clean, and is refused with the other argument", () => {
  mkdirSync(folder())
  const run = demo("--dir", "--clean")
  assert.equal(run.status, 1)
  assert.match(run.stderr, /^ {2}✗ --clean takes no other argument/m)
  assert.ok(existsSync(folder()))
})

test("--clean with another argument is refused and removes nothing", () => {
  const mine = path.join(dir, "mine")
  mkdirSync(mine)
  writeFileSync(path.join(mine, "keep.txt"), "the person's own")
  mkdirSync(folder())
  const run = demo("--clean", "--dir", mine)
  assert.equal(run.status, 1)
  assert.match(run.stderr, /^ {2}✗ --clean takes no other argument/m)
  assert.ok(existsSync(path.join(mine, "keep.txt")))
  assert.ok(existsSync(folder()))
})

// npm run demo:clean is npm run demo -- --clean with no -- to forget (#92).
test("npm run demo:clean removes demo-ds", () => {
  mkdirSync(folder())
  const run = spawnSync("npm", ["run", "--silent", "demo:clean"], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: dir },
  })
  assert.equal(run.status, 0, run.stderr)
  assert.ok(!existsSync(folder()))
  assert.match(run.stdout, /^ {2}✓ Removed {3}/m)
})
