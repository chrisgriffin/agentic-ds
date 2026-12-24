import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

// The package npm publishes as create-agentic-ds (#79): what `npm create
// agentic-ds` installs is the create command and the three files beside it
// (cli/defaults.mjs, cli/ui.mjs, scripts/init.mjs), nothing else of the
// template, which it clones at run time.
const ROOT = fileURLToPath(new URL("..", import.meta.url))
const read = file => readFileSync(path.join(ROOT, file), "utf8")
const pkg = JSON.parse(read("package.json"))
const packed = JSON.parse(
  execFileSync("npm", ["pack", "--dry-run", "--json"], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }),
)[0]
  .files.map(f => f.path)
  .sort()

test("#79 the package is create-agentic-ds, with the bin npm create runs", () => {
  assert.equal(pkg.name, "create-agentic-ds")
  assert.deepEqual(pkg.bin, { "create-agentic-ds": "cli/create.mjs" })
  assert.notEqual(pkg.private, true)
  // Nothing is installed with it: the template's packages are all dev ones.
  assert.equal(pkg.dependencies, undefined)
  const lock = JSON.parse(read("package-lock.json"))
  assert.equal(lock.name, pkg.name)
  assert.equal(lock.packages[""].name, pkg.name)
  assert.deepEqual(lock.packages[""].bin, pkg.bin)
})

test("#204 the package and its README link to the project's page", () => {
  const page = "https://chrisgriffin.io/projects/agentic-ds"
  assert.equal(pkg.homepage, page)
  assert.deepEqual(pkg.author, {
    name: "Chris Griffin",
    url: "https://chrisgriffin.io",
  })
  assert.ok(pkg.keywords?.length > 0, "package.json has no keywords")
  assert.ok(read("README.md").includes(`](${page})`), "README.md has no link")
})

test("#79 npm pack holds the create command, its scripts and nothing else", () => {
  assert.deepEqual(packed, [
    "LICENSE",
    "README.md",
    "cli/create.mjs",
    "cli/defaults.mjs",
    "cli/ui.mjs",
    "package.json",
    "scripts/init.mjs",
  ])
})

test("#79 the packed files alone run the command, up to init's own refusal", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "pack-"))
  try {
    const out = path.join(dir, "package")
    for (const file of packed) {
      mkdirSync(path.dirname(path.join(out, file)), { recursive: true })
      cpSync(path.join(ROOT, file), path.join(out, file))
    }
    const run = spawnSync(
      process.execPath,
      [
        path.join(out, pkg.bin["create-agentic-ds"]),
        ...["--prefix", "Bad", "--owner", "sample-owner"],
        ...["--dir", path.join(dir, "sample-system")],
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    )
    assert.equal(run.status, 1)
    assert.match(run.stderr, /^ {2}✗ --prefix "Bad" is not valid: /)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("#79 only create-github-release.yml publishes, with NPM_TOKEN and provenance", () => {
  const dir = ".github/workflows"
  const release = read(`${dir}/create-github-release.yml`)
  // #182: the publish is the shared release body's, configured by the stub.
  assert.match(
    release,
    /^ {4}uses: chrisgriffin\/workflows\/\.github\/workflows\/_reusable-create-github-release\.yml@/m,
  )
  assert.match(
    release,
    /^ {6}npm_registry_url: https:\/\/registry\.npmjs\.org$/m,
  )
  assert.match(release, /^ {6}npm_scope: ""$/m)
  assert.match(release, /^ {6}npm_provenance: true$/m)
  assert.match(release, /^ {6}NPM_TOKEN: \$\{\{ secrets\.NPM_TOKEN \}\}$/m)
  assert.match(release, /^ {6}id-token: write$/m)
  // Run by hand on main, it publishes again: the retry for a failed publish.
  assert.match(release, /^ {2}workflow_dispatch:$/m)
  assert.match(release, /github\.event_name == 'workflow_dispatch' \|\|/)
  // Every other workflow runs no publish: none passes a publish input or the
  // token, or runs npm publish (init-check.yml names them only to refuse them
  // in a copy).
  for (const file of readdirSync(path.join(ROOT, dir)))
    if (file !== "create-github-release.yml")
      assert.doesNotMatch(
        read(`${dir}/${file}`),
        /secrets\.NPM_TOKEN|^[\s-]*(?:run:\s*)?npm publish\b|npm_registry_url:|npm_provenance:/m,
        file,
      )
})
