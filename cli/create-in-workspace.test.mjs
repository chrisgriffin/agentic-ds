import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { after, before, test } from "node:test"
import { Worker } from "node:worker_threads"

import { runInit } from "./run-init.mjs"
import { ROOT, tempDirEach } from "./test-folders.mjs"

// A system created in a folder an npm workspace includes (#250), set up to the
// end by the real npm. The packages are stand-ins from a registry this file
// serves, so it needs no network; the real ones are the init check's in CI.
const json = file => JSON.parse(readFileSync(file, "utf8"))
const write = (file, value) => writeFileSync(file, JSON.stringify(value))
const { devDependencies } = json(path.join(ROOT, "package.json"))

// What init itself needs installed, at the lowest version the template takes,
// and an older React for a workspace to have locked.
const NEEDED = ["react", "prettier", "design-delta"]
const OLD_REACT = `${devDependencies.react.match(/\d+/)[0]}.0.0`
const versionsOf = name => [
  ...(name === "react" ? [OLD_REACT] : []),
  devDependencies[name].replace(/^\D/, ""),
]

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
    workerData: Object.fromEntries(NEEDED.map(n => [n, versionsOf(n)])),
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

// Creates packages/sample-system in a workspace with `dependencies`, and
// returns the lock file its root is left with. `locked` installs first, at the
// versions `dependencies` starts with, then widens each range.
const createIn = (dependencies, { locked }) => {
  const root = path.join(dir, "workspace")
  const system = path.join(root, "packages/sample-system")
  const manifest = path.join(root, "package.json")
  const workspace = { private: true, workspaces: ["packages/*"] }
  mkdirSync(root)
  write(manifest, { ...workspace, dependencies })
  if (locked) {
    const npm = spawnSync("npm", ["install"], {
      cwd: root,
      encoding: "utf8",
      env: npmEnv(),
    })
    assert.equal(npm.status, 0, npm.stderr)
    const ranges = Object.entries(dependencies).map(([n, v]) => [n, `^${v}`])
    write(manifest, { ...workspace, dependencies: Object.fromEntries(ranges) })
  }

  const values = ["--prefix", "sds", "--owner", "sample-owner"]
  const create = spawnSync(
    process.execPath,
    [
      path.join(ROOT, "cli/create.mjs"),
      ...values,
      "--from",
      ROOT,
      "--no-init",
      "--dir",
      system,
    ],
    { encoding: "utf8" },
  )
  assert.equal(create.status, 0, create.stderr)
  // The stand-ins are all the registry has, and they build and check nothing.
  const file = path.join(system, "package.json")
  const pkg = json(file)
  pkg.devDependencies = Object.fromEntries(
    NEEDED.map(name => [name, devDependencies[name]]),
  )
  for (const script of ["verify", "build:package", "build-storybook"])
    pkg.scripts[script] = "node --version"
  write(file, pkg)

  const init = runInit(system, ["--name", "sample-system", ...values], {
    env: npmEnv(),
  })
  assert.equal(init.status, 0, init.stdout + init.stderr)
  assert.match(init.stdout, /✓ sample-system is ready/)
  const { packages } = json(path.join(root, "package-lock.json"))
  assert.ok(packages["packages/sample-system"], "the root does not list it")
  return packages
}

test("#250 a system is created in a workspace with no lock file", () => {
  createIn({}, { locked: false })
})

test("#250 a system is created in a workspace with a lock file, whose versions stay", () => {
  const packages = createIn({ react: OLD_REACT }, { locked: true })
  assert.equal(packages["node_modules/react"].version, OLD_REACT)
})
