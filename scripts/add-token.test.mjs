import assert from "node:assert/strict"
import { test } from "node:test"

import { tokenSystem } from "./test-system.mjs"

// `npm run ds add token` (#154), over a small token source and this checkout's
// token build: which tier a value makes, where the token lands, and every refusal,
// each of which must leave the source as it was.
function setup(t) {
  const copy = tokenSystem(t)
  const add = (...args) => copy.ds(["add", "token", ...args])
  const token = (file, id) =>
    id
      .split(".")
      .reduce(
        (node, key) => node[key],
        JSON.parse(copy.read(`tokens/json/${file}`)),
      )
  return { ...copy, add, token }
}

const srgb = (...components) => ({ colorSpace: "srgb", components, alpha: 1 })

for (const [id, value, file, $type, $value] of [
  ["spacing.41", "41px", "space", "dimension", { value: 41, unit: "px" }],
  ["duration.450", "450ms", "motion", "duration", { value: 450, unit: "ms" }],
  [
    "easing.snap",
    "cubic-bezier(0, .5, 0.2, 1)",
    "motion",
    "cubicBezier",
    [0, 0.5, 0.2, 1],
  ],
  ["font-weight.450", "450", "typography", "fontWeight", 450],
  ["line-height.175", "1.75", "typography", "number", 1.75],
  [
    "font-family.serif",
    "Georgia, serif",
    "typography",
    "fontFamily",
    ["Georgia", "serif"],
  ],
  ["color.blue.600", "#1d4ed8", "color", "color", srgb(0.1137, 0.3059, 0.8471)],
  ["color.pink.500", "#f0f", "color", "color", srgb(1, 0, 1)],
  ["spacing.0-5", "0.5px", "space", "dimension", { value: 0.5, unit: "px" }],
  [
    "font-family.code",
    "'Sample Mono', \"Other Mono\", monospace",
    "typography",
    "fontFamily",
    ["Sample Mono", "Other Mono", "monospace"],
  ],
  [
    "color.scrim",
    "#00000080",
    "color",
    "color",
    { ...srgb(0, 0, 0), alpha: 0.502 },
  ],
  ["opacity.half", "0.5", "opacity", "number", 0.5],
])
  test(`${id} ${value} is a primitive in ${file}.json`, t => {
    const { add, token } = setup(t)
    const { status, stdout, stderr } = add(id, value)
    assert.equal(status, 0, stderr)
    assert.deepEqual(token(`primitives/${file}.json`, id), { $type, $value })
    assert.equal(
      stdout,
      `✓ added ${id} to tokens/json/primitives/${file}.json\n  a semantic token points at it: npm run ds add token <id> ${id}\n`,
    )
  })

test("a primitive's id makes a semantic token, built into the CSS", t => {
  const { add, token, read } = setup(t)
  const { status, stdout, stderr } = add("inset.wide", "{spacing.40}")
  assert.equal(status, 0, stderr)
  assert.deepEqual(token("semantics/space.json", "inset.wide"), {
    $type: "dimension",
    $value: "{spacing.40}",
  })
  assert.match(read("tokens/css/tokens.css"), /--ads-inset-wide: 40px;/)
  assert.match(stdout, /a stylesheet uses var\(--ads-inset-wide\)\n$/)
})

test("a semantic color gets a primitive for each theme", t => {
  const { add, token, read } = setup(t)
  const { status, stderr } = add(
    "color.fg.accent",
    "color.gray.900",
    "color.gray.100",
  )
  assert.equal(status, 0, stderr)
  assert.deepEqual(token("semantics/color.json", "color.fg.accent"), {
    $type: "color",
    $value: "{color.gray.900}",
    $extensions: {
      mode: { light: "{color.gray.900}", dark: "{color.gray.100}" },
    },
  })
  const values = [
    ...read("tokens/css/tokens.css").matchAll(/--ads-color-fg-accent: (.*);/g),
  ].map(([, value]) => value)
  assert.equal(new Set(values).size, 2)
})

test("a semantic duration stops for reduced motion", t => {
  const { add, token } = setup(t)
  const { status, stderr } = add("duration.slower", "duration.300")
  assert.equal(status, 0, stderr)
  assert.deepEqual(token("semantics/motion.json", "duration.slower"), {
    $type: "duration",
    $value: "{duration.300}",
    $extensions: { mode: { reduced: "{duration.0}" } },
  })
})

test("a new kind of value starts a file in each tier", t => {
  const { add, token } = setup(t)
  assert.equal(add("opacity.half", "0.5").status, 0)
  assert.equal(add("opacity.disabled", "opacity.half").status, 0)
  assert.equal(
    token("semantics/opacity.json", "opacity.disabled").$value,
    "{opacity.half}",
  )
})

test("a semantic token's id makes a component's own token", t => {
  const { add, token, read } = setup(t)
  const { status, stdout, stderr } = add("badge.bg", "color.bg.default")
  assert.equal(status, 0, stderr)
  assert.deepEqual(token("components/badge.json", "badge.bg"), {
    $type: "color",
    $value: "{color.bg.default}",
  })
  assert.match(
    read("tokens/css/tokens.css"),
    /--ads-badge-bg: var\(--ads-color-bg-default\);/,
  )
  assert.match(stdout, /components\/badge must use it, or the gate fails\n$/)
})

for (const [why, args, message] of [
  [
    "an id with no group",
    ["wide", "40px"],
    `"wide" is not a token id: use lower case words joined by dots, like inset.lg`,
  ],
  [
    "an id that exists",
    ["inset.sm", "spacing.40"],
    "inset.sm is already in tokens/json/semantics/space.json",
  ],
  [
    "an id that is a group, which it would replace",
    ["color.fg", "color.gray.900", "color.gray.100"],
    "color.fg is a group: it holds color.fg.default",
  ],
  [
    "an id under a token",
    ["inset.sm.wide", "spacing.40"],
    `tokens: inset.sm is a token and holds another, "wide"; a token holds no other token`,
  ],
  [
    "a value nothing can read",
    ["inset.wide", "wide"],
    `"wide" is neither a token's id nor a value like 40px, 250ms, 1.5, 'cubic-bezier(0, 0, 0.2, 1)', '#1d4ed8'`,
  ],
  [
    "a value nothing can read, in a new group",
    ["blur.wide", "wide"],
    `"wide" is neither a token's id nor a value like 40px, 250ms, 1.5, 'cubic-bezier(0, 0, 0.2, 1)', '#1d4ed8'`,
  ],
  [
    "an id that points at no token, naming its neighbors",
    ["inset.wide", "spacing.9"],
    "no token spacing.9; the nearest are spacing.4, spacing.8, spacing.40",
  ],
  [
    "an id that points at no group",
    ["inset.wide", "nothing.here"],
    "no token nothing.here",
  ],
  [
    "a raw value for a semantic token, naming the primitive that holds it",
    ["inset.wide", "40px"],
    "inset.wide is a semantic token, which points at a primitive, never a value. spacing.40 is 40px: npm run ds add token inset.wide spacing.40",
  ],
  [
    "a raw value for a semantic token that no primitive holds",
    ["inset.wide", "41px"],
    "inset.wide is a semantic token, which points at a primitive, never a value. Add the primitive first: npm run ds add token <primitive id> 41px",
  ],
  [
    "a raw value for a component token",
    ["badge.gap", "4px"],
    "badge.gap is a component token, which points at a semantic token, never a value",
  ],
  [
    "a primitive for a component token",
    ["badge.gap", "spacing.4"],
    "badge.gap is a component token, which points at a semantic token; spacing.4 is a primitive",
  ],
  [
    "a semantic token for one that belongs to no component",
    ["nothing.gap", "inset.sm"],
    "inset.sm is a semantic token, which only a component's own token points at, and there is no components/nothing",
  ],
  [
    "a primitive not named for its value",
    ["spacing.wide", "41px"],
    "a primitive in spacing is named for its value: npm run ds add token spacing.41 41px",
  ],
  [
    "a fraction not named for its value, with a name an id can have",
    ["spacing.half", "0.5px"],
    "a primitive in spacing is named for its value: npm run ds add token spacing.0-5 0.5px",
  ],
  [
    "a unit its group does not use",
    ["duration.1000", "1s"],
    "duration is in ms, and 1s is not",
  ],
  [
    "a font list with a name missing",
    ["font-family.code", "Sample Mono,"],
    `"Sample Mono," is neither a token's id nor a value like 40px, 250ms, 1.5, 'cubic-bezier(0, 0, 0.2, 1)', '#1d4ed8'`,
  ],
  [
    "a raw color for a semantic token, quoted as a shell needs it",
    ["color.fg.accent", "#1d4ed8"],
    "color.fg.accent is a semantic token, which points at a primitive, never a value. Add the primitive first: npm run ds add token <primitive id> '#1d4ed8'",
  ],
  [
    "a semantic token in a group only primitives use",
    ["spacing.wide", "spacing.40"],
    "spacing holds primitives; a semantic token is named for its purpose, like color.fg.muted",
  ],
  [
    "a semantic token among primitives",
    ["color.gray.brand", "color.gray.900", "color.gray.100"],
    "color.gray holds primitives; a semantic token is named for its purpose, like color.fg.muted",
  ],
  [
    "a value of another type than its group",
    ["spacing.41", "#fff"],
    "#fff is a color, and spacing holds a dimension, like 40px",
  ],
  [
    "a primitive of another type than the group",
    ["inset.wide", "duration.300"],
    "duration.300 is a duration, and inset holds a dimension, like 40px",
  ],
  [
    "a semantic color with no dark value",
    ["color.fg.accent", "color.gray.900"],
    "a semantic color points at a primitive color for each theme: npm run ds add token color.fg.accent color.gray.900 <dark color>",
  ],
  [
    "a dark value that is not a primitive color",
    ["color.fg.accent", "color.gray.900", "spacing.4"],
    "a semantic color points at a primitive color for each theme: npm run ds add token color.fg.accent color.gray.900 <dark color>",
  ],
  [
    "a dark value for a token with one value",
    ["inset.wide", "spacing.40", "spacing.4"],
    "only a semantic color takes a dark value",
  ],
])
  test(`refuses ${why}`, t => {
    const { add, read } = setup(t)
    const files = ["primitives", "semantics"].flatMap(tier =>
      ["color", "space", "motion"].map(
        name => `tokens/json/${tier}/${name}.json`,
      ),
    )
    const before = files.map(read)
    const { status, stderr } = add(...args)
    assert.equal(stderr, `✗ ${message}\n`)
    assert.equal(status, 1)
    assert.deepEqual(files.map(read), before)
  })

test("refuses a component token that points at another", t => {
  const { add } = setup(t)
  assert.equal(add("badge.gap", "inset.sm").status, 0)
  assert.equal(
    add("badge.space", "badge.gap").stderr,
    "✗ badge.gap is a component token, which no other token points at\n",
  )
})

test("a neighbor written by hand, with no alias, is no obstacle", t => {
  const { add, edit } = setup(t)
  edit(
    "tokens/json/semantics/space.json",
    '"inset": {',
    '"shadow": { "raised": { "$type": "shadow", "$value": { "blur": "{spacing.4}" } } }, "inset": {',
  )
  assert.match(
    add("shadow.overlay", "4px").stderr,
    /^✗ shadow\.overlay is a semantic token, .* npm run ds add token <primitive id> 4px\n$/,
  )
  assert.equal(
    add("shadow.overlay", "spacing.4").stderr,
    "✗ spacing.4 is a dimension, and shadow holds a shadow\n",
  )
})

test("a token the build refuses is taken back out, its new file with it", t => {
  const { add, write, has, read } = setup(t)
  const space = read("tokens/json/semantics/space.json")
  write("tokens/scripts/build-css.mjs", 'throw new Error("no build")')
  for (const args of [
    ["inset.wide", "spacing.40"],
    ["opacity.half", "0.5"],
  ]) {
    const { status, stderr } = add(...args)
    assert.equal(status, 1)
    assert.match(stderr, /no build/)
  }
  assert.equal(read("tokens/json/semantics/space.json"), space)
  assert.ok(!has("tokens/json/primitives/opacity.json"))
})
