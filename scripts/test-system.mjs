// A temp copy of the parts of this checkout a command reads, for its test: the
// commands work on the folder they run in, so none writes into this checkout.
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
  cpSync,
  mkdirSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { stripVTControlCharacters } from "node:util"

const repo = fileURLToPath(new URL("..", import.meta.url))

// Each node_modules this checkout finds packages in, its own first. In a
// workspace the shared ones are in a folder above, and a version only this
// system wants is in its own (#249).
const installs = []
for (let at = repo; at !== path.dirname(at); at = path.dirname(at))
  installs.push(path.join(at, "node_modules"))

/** Where this checkout finds `file`, a path inside a node_modules. */
export const installed = file =>
  installs.map(one => path.join(one, file)).find(existsSync)

/**
 * Copies this checkout's design-delta.json to `to` without its `design` block.
 * A copy holds no design snapshots, so a block there fails `verify` on the
 * design side; the tests that copy the config check the code side (#258).
 */
export function copyConfig(to) {
  const text = readFileSync(path.join(repo, "design-delta.json"), "utf8")
  const config = JSON.parse(text.replace(/^\uFEFF/, ""))
  delete config.design
  writeFileSync(to, `${JSON.stringify(config, null, 2)}\n`)
}

/** A new folder under `root` that finds the packages this checkout does. */
export function installIn(root) {
  let dir = root
  for (const one of installs.filter(existsSync).reverse()) {
    dir = path.join(dir, "in")
    mkdirSync(dir, { recursive: true })
    symlinkSync(one, path.join(dir, "node_modules"))
  }
  return dir
}

/**
 * `t` is the running test: the copy is removed when it ends. `workspace` puts
 * the copy where a workspace holds a package, its tools installed two folders up.
 */
export function system(t, entries, { workspace = false } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "ds-test-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const home = installIn(root)
  const dir = workspace ? path.join(home, "packages/system") : home
  mkdirSync(dir, { recursive: true })
  for (const entry of entries)
    if (entry === "design-delta.json") copyConfig(path.join(dir, entry))
    else
      cpSync(path.join(repo, entry), path.join(dir, entry), { recursive: true })
  const at = file => path.join(dir, file)
  return {
    dir,
    at,
    has: file => existsSync(at(file)),
    /** Takes the packages away: the links, never what they point at. */
    uninstall: () => {
      for (let one = home; one !== root; one = path.dirname(one))
        rmSync(path.join(one, "node_modules"))
    },
    read: file => readFileSync(at(file), "utf8"),
    write: (file, text) => writeFileSync(at(file), text),
    edit: (file, from, to) => {
      const before = readFileSync(at(file), "utf8")
      const after = before.replace(from, to)
      assert.notEqual(after, before, `${file} has no ${from}`)
      writeFileSync(at(file), after)
    },
    /**
     * The PATH with an npx first that never downloads: it leaves `npx-ran`
     * behind and answers as a design-delta that found nothing would.
     */
    fakeNpx: () => {
      mkdirSync(at("bin"))
      writeFileSync(
        at("bin/npx"),
        `#!/bin/sh\ntouch "${at("npx-ran")}"\necho '{"findings":{"gating":[]}}'\n`,
        { mode: 0o755 },
      )
      return `${at("bin")}${path.delimiter}${process.env.PATH}`
    },
    /** This checkout's `npm run ds`, in the copy. */
    ds: (args, env) =>
      spawnSync(
        process.execPath,
        [path.join(repo, "scripts/ds.mjs"), ...args],
        {
          cwd: dir,
          encoding: "utf8",
          env: { ...process.env, ...env },
        },
      ),
  }
}

/**
 * Runs each `[passed, command, ...args]` in `dir`, a copy: it exits 0 and its
 * output matches `passed`, the count of the tests it ran.
 */
export function runsIn(dir, runs) {
  for (const [passed, command, ...args] of runs) {
    const run = spawnSync(command, args, {
      cwd: dir,
      encoding: "utf8",
      // Set, it makes a nested `node --test` skip every file and pass.
      env: { ...process.env, NODE_TEST_CONTEXT: undefined },
    })
    assert.equal(run.status, 0, run.stdout + run.stderr)
    // CI colours the output, which splits the words a pattern matches.
    assert.match(stripVTControlCharacters(run.stdout), passed)
  }
}

const px = value => ({ $type: "dimension", $value: { value, unit: "px" } })
const ms = value => ({ $type: "duration", $value: { value, unit: "ms" } })
const gray = value => ({
  $type: "color",
  $value: { colorSpace: "srgb", components: [value, value, value], alpha: 1 },
})
const to = ($type, id) => ({ $type, $value: `{${id}}` })
const themed = (light, dark) => ({
  ...to("color", light),
  $extensions: { mode: { light: `{${light}}`, dark: `{${dark}}` } },
})
const TOKENS = {
  "primitives/color": {
    color: { gray: { 100: gray(0.9), 900: gray(0.1) } },
  },
  "primitives/space": { spacing: { 4: px(4), 8: px(8), 40: px(40) } },
  "primitives/motion": {
    duration: { 0: ms(0), 300: ms(300) },
    easing: { out: { $type: "cubicBezier", $value: [0, 0, 0.2, 1] } },
  },
  "primitives/typography": {
    "font-family": {
      sans: { $type: "fontFamily", $value: ["Sample Sans", "sans-serif"] },
    },
    "font-weight": { 400: { $type: "fontWeight", $value: 400 } },
    "line-height": { 150: { $type: "number", $value: 1.5 } },
  },
  "semantics/color": {
    color: {
      bg: { default: themed("color.gray.100", "color.gray.900") },
      fg: { default: themed("color.gray.900", "color.gray.100") },
    },
  },
  "semantics/space": { inset: { sm: to("dimension", "spacing.8") } },
  "semantics/motion": {
    duration: {
      slow: {
        ...to("duration", "duration.300"),
        $extensions: { mode: { reduced: "{duration.0}" } },
      },
    },
  },
}

// This checkout's config without its contrast pairs, which name its own colors.
const CONFIG = `import { defineConfig } from "@chrisgriffinio/token-forge"

export default defineConfig({
  prefix: "ads",
  themes: {
    colorScheme: { light: "light", dark: "dark" },
    followSystem: true,
  },
  reducedMotion: true,
})
`

/**
 * A copy with this checkout's token build over a small source of its own. A
 * system changes its colors, sizes and fonts, and these tests ship with it, so
 * none may lean on a value in tokens/json.
 */
export function tokenSystem(t, options) {
  const copy = system(t, [], options)
  copy.write("tokens.config.mjs", CONFIG)
  for (const [file, tree] of Object.entries(TOKENS)) {
    mkdirSync(path.dirname(copy.at(`tokens/json/${file}`)), { recursive: true })
    copy.write(`tokens/json/${file}.json`, JSON.stringify(tree, null, 2))
  }
  mkdirSync(copy.at("components/badge"), { recursive: true })
  return copy
}

/** `copy`'s token config with a contrast pair no colors can pass. */
export function failContrast(copy) {
  copy.write("own.config.mjs", copy.read("tokens.config.mjs"))
  copy.write(
    "tokens.config.mjs",
    `import own from "./own.config.mjs"

const color = "color.fg.default"
export default { ...own, contrast: [{ foreground: color, background: color }] }
`,
  )
}
