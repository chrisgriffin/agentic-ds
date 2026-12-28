// The component tier (#120): optional, each token one alias of a semantic
// token, built into the CSS as a var() of it, and an error when no component
// stylesheet uses it. The first test is the gate's check on this repo's own
// tokens; the rest prove the tier, and the loader and manifest around it, on
// fixture sources.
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

// One of this repo's own primitive colors, whichever ramps a system has: its
// brand's is renamed for its hue (#240).
const PRIMITIVE = [...loadSource(JSON_DIR).files.primitives.keys()].find(id =>
  /^color\.[\w-]+\.\d+$/.test(id),
)
const literal = id => id.replaceAll(".", "\\.")

const button = extra => ({
  "button.json": {
    button: {
      bg: { $type: "color", $value: "{color.surface.primary.default}" },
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

test("a var() inside a CSS comment is not a use", () => {
  const ids = new Set(["badge.bg"])
  for (const css of [
    "/* was: var(--ads-badge-bg) */ .root { background: none; }",
    "/*\n  .root { background: var(--ads-badge-bg); }\n*/",
  ])
    assert.deepEqual(unusedComponentTokens(ids, css), ["badge.bg"], css)
  assert.deepEqual(
    unusedComponentTokens(
      ids,
      "/* note */ .root { background: var(--ads-badge-bg); }",
    ),
    [],
  )
})

test("an id is matched literally, never as a pattern", () => {
  const css = ".root { background: var(--ads-button-bbg); }"
  assert.deepEqual(unusedComponentTokens(new Set(["button.b+g"]), css), [
    "button.b+g",
  ])
  assert.deepEqual(
    unusedComponentTokens(new Set(["button.(x"]), "var(--ads-button-(x)"),
    [],
  )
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
    `{${PRIMITIVE}}`,
    RegExp(`button\\.fg.*${literal(PRIMITIVE)}.*not a semantic token`),
  ],
  [
    "another component token",
    "{button.bg}",
    /button\.fg.*button\.bg.*not a semantic token/,
  ],
  [
    "two aliases",
    "{color.fg.default} {color.bg.default}",
    /button\.fg.*one alias/,
  ],
])
  test(`a component token aliasing ${what} stops the build`, () => {
    const dir = fixture(button({ fg: { $type: "color", $value: value } }))
    assert.throws(() => loadSource(dir), message)
  })

for (const [what, id] of [
  ["another tier holds", "default"],
  ["inside a semantic group", "badge"],
])
  test(`a component token with an id ${what} stops the build, and semantics is left as it was`, () => {
    const dir = fixture({
      "color.json": {
        color: { fg: { [id]: { $type: "color", $value: "{color.fg.muted}" } } },
      },
    })
    const before = structuredClone(loadSource(fixture()).semantics)
    assert.throws(
      () => loadSource(dir),
      /components\/color\.json uses "color", a primitive or semantic group/,
    )
    assert.deepEqual(loadSource(fixture()).semantics, before)
  })

test("a component file holds only ids that start with its component's name", () => {
  const dir = fixture({
    "badge.json": {
      button: {
        bg: { $type: "color", $value: "{color.surface.primary.default}" },
      },
    },
  })
  assert.throws(
    () => loadSource(dir),
    /components\/badge\.json holds "button".*start with its component's name \("badge\./,
  )
})

test("a component token with modes of its own stops the build", () => {
  const dir = fixture(
    button({
      fg: {
        $type: "color",
        $value: "{color.fg.default}",
        $extensions: { mode: { dark: "{color.fg.muted}" } },
      },
    }),
  )
  assert.throws(
    () => loadSource(dir),
    /button\.fg has \$extensions\.mode.*follows \{color\.fg\.default\}'s/,
  )
})

test("a semantic token with a primitive's id stops the build, naming it", () => {
  const dir = fixture()
  const [, ramp, step] = PRIMITIVE.split(".")
  writeFileSync(
    path.join(dir, "semantics", "extra.json"),
    JSON.stringify({
      color: { [ramp]: { [step]: { $type: "color", $value: "#000000" } } },
    }),
  )
  assert.throws(
    () => loadSource(dir),
    RegExp(
      `tokens: ${literal(PRIMITIVE)} is both a primitive and a semantic token, in primitives/color\\.json and semantics/extra\\.json$`,
    ),
  )
})

const token = $value => ({ $type: "dimension", $value })
const px = value => token({ value, unit: "px" })

test("#210 a tier's subfolders are read, and one group can span files", () => {
  const dir = fixture({})
  const write = (rel, tokens) => {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
    writeFileSync(path.join(dir, rel), JSON.stringify(tokens))
  }
  write("primitives/scale/space.json", { spacing: { 4321: px(4321) } })
  write("semantics/scale/deep/space.json", {
    inset: { deep: token("{spacing.4321}") },
  })
  write("components/forms/button.json", {
    button: { gap: token("{inset.deep}") },
  })
  const source = loadSource(dir)
  assert.ok(source.PRIMITIVE_IDS.has("spacing.4321"))
  assert.ok(source.PRIMITIVE_IDS.has("spacing.64"))
  assert.equal(source.semantics.inset.deep.$value, "{spacing.4321}")
  assert.equal(source.semantics.inset.xl.$value, "{spacing.32}")
  assert.deepEqual([...source.COMPONENT_IDS], ["button.gap"])
})

for (const [tier, tokens] of [
  ["primitives", { spacing: { 8: px(9) } }],
  ["semantics", { inset: { sm: token("{spacing.12}") } }],
  ["components", { button: { gap: token("{inset.sm}") } }],
])
  test(`#210 a token two ${tier} files define stops the build, naming both`, () => {
    const dir = fixture({
      "button.json": { button: { gap: token("{inset.xs}") } },
    })
    const [group] = Object.keys(tokens)
    const id = `${group}.${Object.keys(tokens[group])[0]}`
    const file = tier === "components" ? "button.json" : "space.json"
    mkdirSync(path.join(dir, tier, "more"))
    writeFileSync(path.join(dir, tier, "more", file), JSON.stringify(tokens))
    assert.throws(() => loadSource(dir), {
      message: `tokens: ${id} is defined in two files, ${[
        file,
        path.join("more", file),
      ]
        .sort()
        .map(f => `${tier}/${f}`)
        .join(" and ")}`,
    })
  })

for (const [where, rel, tokens, id] of [
  [
    "a file of its tier",
    "semantics/more.json",
    { inset: { sm: { wide: token("{spacing.12}") } } },
    "inset.sm",
  ],
  [
    "another tier",
    "primitives/more.json",
    { inset: { sm: { wide: px(12) } } },
    "inset.sm",
  ],
])
  test(`#210 a token nested under a token of ${where} stops the build`, () => {
    const dir = fixture()
    writeFileSync(path.join(dir, rel), JSON.stringify(tokens))
    assert.throws(() => loadSource(dir), {
      message: `tokens: ${id} is a token and holds another, "wide"; a token holds no other token`,
    })
  })

test("the manifest gives a semantic color with no modes one value in both themes", async () => {
  const dir = fixture()
  writeFileSync(
    path.join(dir, "semantics", "brand.json"),
    JSON.stringify({
      brand: { primary: { $type: "color", $value: `{${PRIMITIVE}}` } },
    }),
  )
  const manifest = await buildManifest(loadSource(dir))
  const { value } = manifest.primitivePalette.find(t => t.path === PRIMITIVE)
  for (const theme of ["light", "dark"])
    assert.equal(manifest.themes[theme]["--ads-brand-primary"], value, theme)
})

test("loading the components never changes the exported semantics", () => {
  const source = loadSource(fixture(button()))
  assert.deepEqual(source.semantics, loadSource(fixture()).semantics)
  assert.equal(source.semantics.button, undefined)
})

test("a component token ships as a var() of its semantic token and follows the theme", async () => {
  const source = loadSource(fixture(button()))
  const [{ contents }] = await buildTokensCSS(source.document)
  assert.match(
    contents,
    /^\s*--ads-button-bg: var\(--ads-color-surface-primary-default\);$/m,
  )
  assert.doesNotMatch(contents, /--ads-primitive-/)
  // Redeclared under each theme's selector too, so a theme set below the root
  // (`<section data-theme="dark">`) reaches the component token: a var() on
  // :root alone resolves there, and descendants inherit the root's value.
  for (const prelude of ['[data-theme="dark"]', '[data-theme="light"]'])
    assert.match(
      contents.split(`${prelude} {`)[1].split("\n}")[0],
      /^\s*--ads-button-bg: var\(--ads-color-surface-primary-default\);$/m,
      prelude,
    )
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
      manifest.themes[theme]["--ads-color-surface-primary-default"],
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
