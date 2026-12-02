// The component tier (#120): optional, each token one alias of a semantic
// token, built into the CSS as a var() of it, and an error when no component
// stylesheet uses it. The first test is the gate's check on this repo's own
// tokens; the rest prove the tier on fixture sources.
import assert from "node:assert/strict"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { after, test } from "node:test"
import { fileURLToPath } from "node:url"

import { buildManifest } from "./build-manifest.mjs"
import { buildTokensCSS } from "./build-tokens.mjs"
import {
  componentStylesheets,
  unusedComponentTokens,
} from "./component-tokens.mjs"
import { COMPONENT_IDS, loadSource } from "./source.mjs"

const JSON_DIR = fileURLToPath(new URL("../json/", import.meta.url))
const fixtures = []
after(() => {
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true })
})

// A copy of this repo's primitives and semantics, plus the given component
// files ({ "button.json": {...} }), or no components folder at all.
function fixture(components) {
  const dir = mkdtempSync(path.join(tmpdir(), "ads-tokens-"))
  fixtures.push(dir)
  for (const tier of ["primitives", "semantics"])
    cpSync(path.join(JSON_DIR, tier), path.join(dir, tier), { recursive: true })
  if (components) {
    mkdirSync(path.join(dir, "components"))
    for (const [file, tokens] of Object.entries(components))
      writeFileSync(path.join(dir, "components", file), JSON.stringify(tokens))
  }
  return dir
}

const button = extra => ({
  "button.json": {
    button: {
      bg: { $type: "color", $value: "{color.accent.default}" },
      ...extra,
    },
  },
})

test("every component token is used by a component stylesheet", () => {
  const unused = unusedComponentTokens(COMPONENT_IDS, componentStylesheets())
  assert.deepEqual(
    unused,
    [],
    `component tokens no component stylesheet uses: ${unused.join(", ")}. A component token exists only for its component: use it in that component's stylesheet, or delete it from tokens/json/components/ (README § Tokens).`,
  )
})

test("a component token no stylesheet uses is reported, and a used one is not", () => {
  const ids = new Set(["button.bg", "button.fg", "card.gap"])
  const css = [
    ".root { background: var(--ads-button-bg); }",
    ".root { gap: var( --ads-card-gap , 0 ); }",
    "/* --ads-button-fg */ .root { color: var(--ads-button-fg-muted); }",
  ].join("\n")
  assert.deepEqual(unusedComponentTokens(ids, css), ["button.fg"])
})

test("a source with no components folder loads as one with an empty tier", () => {
  const none = loadSource(fixture())
  const empty = loadSource(fixture({}))
  assert.equal(none.COMPONENT_IDS.size, 0)
  assert.deepEqual(none.document, empty.document)
})

for (const [what, value, message] of [
  ["a literal", "#ff0000", /button\.fg.*one alias of a semantic token/],
  [
    "a primitive",
    "{color.blue.600}",
    /button\.fg.*color\.blue\.600.*not a semantic token/,
  ],
  [
    "another component token",
    "{button.bg}",
    /button\.fg.*button\.bg.*not a semantic token/,
  ],
  [
    "two aliases",
    "{color.fg.default} {color.bg.canvas}",
    /button\.fg.*one alias/,
  ],
])
  test(`a component token aliasing ${what} stops the build`, () => {
    const dir = fixture(button({ fg: { $type: "color", $value: value } }))
    assert.throws(() => loadSource(dir), message)
  })

test("a component token with an id another tier holds stops the build", () => {
  const dir = fixture({
    "color.json": {
      color: {
        fg: { default: { $type: "color", $value: "{color.fg.muted}" } },
      },
    },
  })
  assert.throws(
    () => loadSource(dir),
    /color\.fg\.default is both a semantic and a component token/,
  )
})

test("a component token ships as a var() of its semantic token and follows the theme", async () => {
  const source = loadSource(fixture(button()))
  const [{ contents }] = await buildTokensCSS(source.document)
  assert.match(
    contents,
    /^\s*--ads-button-bg: var\(--ads-color-accent-default\);$/m,
  )
  assert.doesNotMatch(contents, /--ads-primitive-/)
})

test("the manifest gives a component token its semantic token's value in each theme", async () => {
  const manifest = await buildManifest(
    loadSource(
      fixture(button({ gap: { $type: "dimension", $value: "{inline.sm}" } })),
    ),
  )
  for (const theme of ["light", "dark"])
    assert.equal(
      manifest.themes[theme]["--ads-button-bg"],
      manifest.themes[theme]["--ads-color-accent-default"],
      theme,
    )
  assert.notEqual(
    manifest.themes.light["--ads-button-bg"],
    manifest.themes.dark["--ads-button-bg"],
  )
  const gap = manifest.semantic.find(t => t.name === "--ads-button-gap")
  const inline = manifest.semantic.find(t => t.name === "--ads-inline-sm")
  assert.deepEqual(
    { category: gap.category, type: gap.type, value: gap.value },
    { category: "button", type: inline.type, value: inline.value },
  )
})
