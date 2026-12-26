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
