// What tokens.config.mjs asks of the build, on this repo's own tokens. How a
// token file is read, checked and written is @chrisgriffinio/token-forge's, and
// tested there.
import assert from "node:assert/strict"
import { test } from "node:test"

import {
  buildCss,
  buildManifest,
  unusedComponentTokens,
} from "@chrisgriffinio/token-forge"

import { system } from "../../scripts/test-system.mjs"

const cwd = new URL("../../", import.meta.url)
const css = await buildCss({ cwd })
const manifest = await buildManifest({ cwd })

test("both themes are present and differ", () => {
  const { themes } = manifest.find(({ id }) => id === "color.bg.default")
  assert.deepEqual(Object.keys(themes), ["light", "dark"])
  assert.notEqual(themes.light, themes.dark)
})

test("#266 a primitive or a raw font size never ships, and a text style does", () => {
  const shipped = id => manifest.find(token => token.id === id).name
  for (const { id, tier, name } of manifest)
    if (tier === "primitive" || id.startsWith("font-size."))
      assert.equal(name, null, id)
  assert.equal(shipped("typography.body.md"), "--ads-typography-body-md")
})

// #148: a role's tint is paler in light than in dark. `contrast`
// in tokens.config.mjs holds the role's text on it.
test("#148 each role has a subtle surface that follows the theme", () => {
  const lightness = value =>
    value.match(/[\d.]+(?=%)/g).reduce((sum, part) => sum + Number(part), 0) / 3
  for (const role of ["primary", "error", "success"]) {
    const id = `color.surface.${role}.subtle`
    const { light, dark } = manifest.find(token => token.id === id).themes
    assert.ok(lightness(light) > lightness(dark), `${id} follows the theme`)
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

test("#153 a duration with no reduced value fails the build, naming it", async t => {
  const copy = system(t, ["tokens/json", "tokens.config.mjs"])
  const file = "tokens/json/semantics/motion.json"
  const motion = JSON.parse(copy.read(file))
  delete motion.duration.fast.$extensions
  copy.write(file, JSON.stringify(motion))
  await assert.rejects(buildCss({ cwd: copy.dir }), /duration\.fast/)
})

test("#120 every component token is used by a component stylesheet", async () => {
  assert.deepEqual(
    await unusedComponentTokens({ cwd }),
    [],
    "a component token exists only for its component: use it in that component's stylesheet, or delete it from tokens/json/components/ (README § Tokens)",
  )
})
