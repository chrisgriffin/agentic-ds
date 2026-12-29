import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { after, before, test } from "node:test"
import { Worker } from "node:worker_threads"

import { runInit } from "./run-init.mjs"
import { ROOT, tempDirEach } from "./test-folders.mjs"

// A system created in a folder an npm workspace includes (#250), set up to the
// end by the real npm. The packages are stand-ins from a registry this file
// serves, so it needs no network and proves the install, not the gate.
const json = file => JSON.parse(readFileSync(file, "utf8"))
const write = (file, value) => writeFileSync(file, JSON.stringify(value))
const { devDependencies } = json(path.join(ROOT, "package.json"))

// What init itself needs installed, at the lowest version the template takes,
// and a package the system wants newer than the workspace has locked.
const NEEDED = Object.fromEntries(
  ["react", "prettier", "design-delta"].map(n => [n, devDependencies[n]]),
)
const VERSIONS = {
  ...Object.fromEntries(
    Object.entries(NEEDED).map(([n, range]) => [n, [range.replace(/^\D/, "")]]),
  ),
  shared: ["1.0.0", "1.1.0"],
}

// A thread of its own: the tests block this one while npm runs.
const REGISTRY = `
const { execFileSync } = require("node:child_process")
const fs = require("node:fs"), http = require("node:http"), os = require("node:os"), path = require("node:path")
const { parentPort, workerData } = require("node:worker_threads")
const tarball = (name, version) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "registry-"))
  fs.mkdirSync(path.join(dir, "package"))
  fs.writeFileSync(path.join(dir, "package/package.json"), JSON.stringify({ name, version, bin: "bin.js" }))
  fs.writeFileSync(path.join(dir, "package/bin.js"), "#!/usr/bin/env node\\n")
  const file = execFileSync("tar", ["-cz", "-C", dir, "package"])
  fs.rmSync(dir, { recursive: true })
  return file
}
const server = http.createServer((req, res) => {
  const [, name, version] = req.url.split("/")
  if (version) return res.end(tarball(name, version))
  const versions = workerData[name]
  if (!versions) return res.writeHead(404).end("{}")
  const at = "http://" + req.headers.host + "/" + name + "/"
  res.end(JSON.stringify({
    name,
    "dist-tags": { latest: versions.at(-1) },
    versions: Object.fromEntries(versions.map(version =>
      [version, { name, version, bin: { [name]: "bin.js" }, dist: { tarball: at + version } }])),
  }))
}).listen(0, "127.0.0.1", () => parentPort.postMessage(server.address().port))
`
let registry
let port
before(async () => {
  registry = new Worker(REGISTRY, {
    eval: true,
    workerData: VERSIONS,
  })
  port = await new Promise((resolve, reject) =>
    registry.once("message", resolve).once("error", reject),
  )
})
after(() => registry.terminate())

let dir
tempDirEach("create-in-workspace-", made => (dir = made))

const npmEnv = () => ({
  ...process.env,
  npm_config_registry: `http://127.0.0.1:${port}`,
  npm_config_cache: path.join(dir, "cache"),
  npm_config_userconfig: path.join(dir, "npmrc"),
})

const npmInstall = cwd => {
  const npm = spawnSync("npm", ["install"], {
    cwd,
    encoding: "utf8",
    env: npmEnv(),
  })
  assert.equal(npm.status, 0, npm.stderr)
}

const VALUES = ["--prefix", "sds", "--owner", "sample-owner"]
const NODE = "node --version"

// packages/sample-system, copied into a new workspace that `before` prepares,
// and init in it. The stand-ins are all the registry has, and they build and
// check nothing, so its scripts are stood in for too.
const systemIn = (before = () => {}) => {
  const root = path.join(dir, "workspace")
  const system = path.join(root, "packages/sample-system")
  const manifest = path.join(system, "package.json")
  mkdirSync(root)
  const workspace = (dependencies = {}) =>
    write(path.join(root, "package.json"), {
      private: true,
      workspaces: ["packages/*"],
      dependencies,
    })
  workspace()
  before(root, workspace)
  const create = spawnSync(
    process.execPath,
    [
      path.join(ROOT, "cli/create.mjs"),
      ...VALUES,
      "--from",
      ROOT,
      "--no-init",
      "--dir",
      system,
    ],
    { encoding: "utf8" },
  )
  assert.equal(create.status, 0, create.stderr)
  const script = scripts => {
    const pkg = json(manifest)
    write(manifest, { ...pkg, scripts: { ...pkg.scripts, ...scripts } })
  }
  script({ verify: NODE, "build:package": NODE, "build-storybook": NODE })
  write(manifest, {
    ...json(manifest),
    devDependencies: { ...NEEDED, shared: "^1.1.0" },
  })
  return {
    root,
    script,
    init: () =>
      runInit(system, ["--name", "sample-system", ...VALUES], {
        env: npmEnv(),
      }),
  }
}

// The lock file the root is left with, once init is through.
const lockedAfter = ({ root, init }) => {
  const run = init()
  assert.equal(run.status, 0, run.stdout + run.stderr)
  assert.match(run.stdout, /✓ sample-system is ready/)
  const { packages } = json(path.join(root, "package-lock.json"))
  assert.ok(packages["packages/sample-system"], "the root does not list it")
  return packages
}

test("#250 a system is created in a workspace with no lock file", () => {
  lockedAfter(systemIn())
})

test("#250 a system is created in a workspace with a lock file, whose versions stay", () => {
  const system = systemIn((root, workspace) => {
    workspace({ shared: "1.0.0" })
    npmInstall(root)
    // A range the system's newer version is in too, so npm could raise it.
    workspace({ shared: "^1.0.0" })
  })
  const packages = lockedAfter(system)
  assert.equal(packages["node_modules/shared"].version, "1.0.0")
})

test("#250 in a workspace, init runs again after a step past the install failed", () => {
  const system = systemIn()
  system.script({ verify: "exit 1" })
  assert.match(system.init().stderr, /npm run verify failed/)
  system.script({ verify: NODE })
  lockedAfter(system)
})

// npm would write its own lock file over the one another manager keeps there.
for (const [lock, text] of [
  ["yarn.lock", "# yarn lockfile v1\n"],
  ["bun.lock", "{}\n"],
  ["bun.lockb", "bun-lockfile-format-v0\n"],
])
  test(`#250 a workspace with a ${lock} is left as it was`, () => {
    const { root, init } = systemIn(root =>
      writeFileSync(path.join(root, lock), text),
    )
    assert.equal(init().status, 1)
    assert.equal(readFileSync(path.join(root, lock), "utf8"), text)
    assert.ok(!existsSync(path.join(root, "package-lock.json")))
  })
