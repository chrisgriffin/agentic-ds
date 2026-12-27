// The one check that fails if the pipeline breaks: the built CSS ships no
// primitive, in both themes, and the manifest resolves every value. The
// component tier's own checks are component-tokens.test.mjs.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { test } from "node:test"

const ROOT = new URL("../../", import.meta.url)
execFileSync(process.execPath, ["tokens/scripts/build-css.mjs"], {
  cwd: ROOT,
  stdio: "pipe",
})
const css = readFileSync(new URL("tokens/css/tokens.css", ROOT), "utf8")

test("only semantic and component --ads-* custom properties ship, with no var() chains left", async () => {
  const { COMPONENT_IDS } = await import("./source.mjs")
  const components = new Set(
    [...COMPONENT_IDS].map(id => `--ads-${id.replaceAll(".", "-")}`),
  )
  assert.doesNotMatch(css, /--ads-primitive-/)
  // The one var() left is a component token's alias of the semantic token it
  // names (#120), which source.mjs has already checked is semantic.
  for (const [, prop, value] of css.matchAll(/^\s*(--ads-[\w-]+):\s*(.+);$/gm))
    if (value.includes("var("))
      assert.ok(
        components.has(prop) && /^var\(--ads-[\w-]+\)$/.test(value),
        `${prop}: ${value} is a var() chain outside a component token`,
      )
  assert.ok((css.match(/^\s*--ads-[\w-]+:/gm) || []).length > 40)
})

test("both themes are present and differ", () => {
  const dark = css.split('[data-theme="dark"]')[1]
  assert.ok(dark, 'a [data-theme="dark"] block')
  assert.match(css, /--ads-color-bg-default: rgb\(100% 100% 100%\)/)
  assert.match(dark, /--ads-color-bg-default: rgb\(5% 5% 5%\)/)
})

// #148: a role's tint is paler in light than in dark. contrast.test.mjs holds
// the role's text on it.
test("#148 each role has a subtle surface that follows the theme", async () => {
  const { default: manifest } = await import("./build-manifest.mjs")
  const lightness = value =>
    value.match(/[\d.]+(?=%)/g).reduce((sum, part) => sum + Number(part), 0) / 3
  for (const role of ["primary", "error", "success"]) {
    const name = `--ads-color-surface-${role}-subtle`
    const { light, dark } = manifest.themes
    assert.ok(light[name], `${name} is declared`)
    assert.ok(
      lightness(light[name]) > lightness(dark[name]),
      `${name} follows the theme`,
    )
  }
})

// The declarations of the block `prelude` opens, a media query's `:root`
// included, by property.
const block = prelude => {
  const start = css.indexOf(`${prelude} {`)
  assert.notEqual(start, -1, `${prelude} is in the CSS`)
  const end = css.indexOf("\n}", start)
  return new Map(
    [...css.slice(start, end).matchAll(/^\s*([\w-]+): (.+);$/gm)].map(
      ([, name, value]) => [name, value],
    ),
  )
}
const colors = declarations =>
  Object.fromEntries(
    [...declarations].filter(([name]) => name.startsWith("--ads-color-")),
  )

test("#153 the theme follows the machine, and data-theme overrides it", () => {
  const base = block(":root")
  const machine = block("@media (prefers-color-scheme: dark)")
  const dark = block('[data-theme="dark"]')
  const light = block('[data-theme="light"]')
  assert.deepEqual(colors(machine), colors(dark))
  assert.deepEqual(colors(light), colors(base))
  // One attribute weighs what `:root` does, so the later block wins.
  const at = prelude => css.indexOf(`${prelude} {`)
  for (const theme of ["light", "dark"])
    assert.ok(
      at(`[data-theme="${theme}"]`) > at("@media (prefers-color-scheme: dark)"),
      theme,
    )
  assert.deepEqual(
    [base, machine, dark, light].map(b => b.get("color-scheme")),
    ["light", "dark", "dark", "light"],
  )
})

test("#153 every duration is zero under reduced motion", () => {
  const durations = map =>
    [...map].filter(([name]) => name.startsWith("--ads-duration-"))
  const reduced = durations(block("@media (prefers-reduced-motion: reduce)"))
  assert.deepEqual(
    reduced.map(([name]) => name),
    durations(block(":root")).map(([name]) => name),
  )
  for (const [name, value] of reduced) assert.equal(value, "0ms", name)
})

test("#153 a duration with no reduced value fails the build, naming it", async () => {
  const { buildTokensCSS } = await import("./build-tokens.mjs")
  const { document } = await import("./source.mjs")
  const source = structuredClone(document)
  delete source.duration.fast.$extensions
  await assert.rejects(buildTokensCSS(source), /duration\.fast/)
})

test("#153 a duration is found by its type, wherever it sits", async () => {
  const { idsOfType } = await import("./source.mjs")
  const $value = "{duration.200}"
  const tree = {
    duration: { overlay: { enter: { $type: "duration", $value } } },
    delay: { $type: "duration", tooltip: { $value } },
    easing: { exit: { $type: "cubicBezier", $value: "{easing.in}" } },
  }
  assert.deepEqual(idsOfType(tree, "duration"), [
    "duration.overlay.enter",
    "delay.tooltip",
  ])
  assert.deepEqual(idsOfType({}, "duration"), [])
})

test("#153 a duration typed only by its alias is found, as DTCG types it", async () => {
  const { idsOfType } = await import("./source.mjs")
  const lookup = {
    duration: { 100: { $type: "duration", $value: "1ms" } },
    motion: { $type: "duration", quick: { $value: "1ms" } },
  }
  const tree = {
    transition: {
      fade: { $value: "{duration.100}" },
      slide: { $value: "{transition.fade}" },
      grouped: { $value: "{motion.quick}" },
    },
    shadow: { $type: "shadow", lift: { $value: "{duration.100}" } },
    loop: { a: { $value: "{loop.b}" }, b: { $value: "{loop.a}" } },
    plain: { $value: "{nowhere.at.all}" },
  }
  Object.assign(lookup, tree)
  assert.deepEqual(idsOfType(tree, "duration", lookup), [
    "transition.fade",
    "transition.slide",
    "transition.grouped",
    "shadow.lift",
  ])
})

test("#153 the durations found are the ones Terrazzo types, alias-typed included", async () => {
  const { parse, defineConfig, Logger } = await import("@terrazzo/parser")
  const { document, idsOfType, semantics, PRIMITIVE_IDS } =
    await import("./source.mjs")
  const logger = new Logger()
  const config = defineConfig(
    { lint: { rules: {} } },
    { cwd: import.meta.url, logger },
  )
  const { tokens } = await parse(
    [
      {
        filename: new URL("tokens.json", import.meta.url),
        src: JSON.stringify(document),
      },
    ],
    { config, logger },
  )
  const typed = Object.values(tokens)
    .filter(t => t.$type === "duration" && !PRIMITIVE_IDS.has(t.id))
    .map(t => t.id)
    .sort()
  assert.deepEqual(idsOfType(semantics, "duration", document).sort(), typed)
})

test("the manifest resolves every semantic token to a literal", async () => {
  const { default: manifest } = await import("./build-manifest.mjs")
  assert.ok(manifest.semantic.length > 30)
  for (const t of manifest.semantic)
    assert.doesNotMatch(t.value, /[{}]|var\(/, t.name)
  for (const theme of ["light", "dark"]) {
    assert.ok(Object.keys(manifest.themes[theme]).length >= 15)
    for (const [name, v] of Object.entries(manifest.themes[theme]))
      assert.doesNotMatch(v, /[{}]|var\(/, name)
  }
  assert.notEqual(
    manifest.themes.light["--ads-color-bg-default"],
    manifest.themes.dark["--ads-color-bg-default"],
  )
  assert.ok(manifest.primitivePalette.length > 20)
})
