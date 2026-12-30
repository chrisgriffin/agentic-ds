import assert from "node:assert/strict"
import { test } from "node:test"

import { failContrast, tokenSystem } from "./test-system.mjs"

// `npm run ds add token` (#154), over a small token source and this checkout's
// token build: which tier a value makes, where the token lands, and every refusal,
// each of which must leave the source as it was.
function setup(t, options) {
  const copy = tokenSystem(t, options)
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
  ["opacity.50", "0.5", "opacity", "number", 0.5],
  ["z-index.100", "100", "z-index", "number", 100],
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

test("#242 a system in a workspace, its tools installed above it, gets the same file", t => {
  const file = "tokens/json/primitives/space.json"
  const [alone, inWorkspace] = [false, true].map(workspace => {
    const { add, read } = setup(t, { workspace })
    const { status, stderr } = add("spacing.41", "41px")
    assert.equal(status, 0, stderr)
    return read(file)
  })
  assert.equal(inWorkspace, alone)
})

test("a primitive's id makes a semantic token, built into the CSS", t => {
  const { add, token, read } = setup(t)
  const { status, stdout, stderr } = add("inset.wide", "{spacing.40}")
  assert.equal(status, 0, stderr)
  assert.deepEqual(token("semantics/space.json", "inset.wide"), {
    $type: "dimension",
    $value: "{spacing.40}",
  })
  assert.match(read("tokens/css/tokens.css"), /--ads-inset-wide: 2\.5rem;/)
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
  assert.equal(add("opacity.50", "0.5").status, 0)
  assert.equal(add("opacity.disabled", "opacity.50").status, 0)
  assert.equal(
    token("semantics/opacity.json", "opacity.disabled").$value,
    "{opacity.50}",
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
    `tokens: inset.sm is a token and holds another, "wide"; a token holds no other token (semantics/space.json)`,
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
    '"shadow": { "raised": { "$type": "shadow", "$value": { "color": "{color.gray.900}", "offsetX": "{spacing.4}", "offsetY": "{spacing.4}", "blur": "{spacing.4}", "spread": "{spacing.4}" } } }, "inset": {',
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
  const { add, has, read } = setup(t)
  const before = read("tokens/json/semantics/color.json")
  // Each makes the property color.bg.default already has.
  for (const id of ["color.bg-default", "color-bg.default"]) {
    const { status, stderr } = add(id, "color.gray.100", "color.gray.900")
    assert.equal(status, 1)
    assert.match(stderr, /are both --ads-color-bg-default; rename one/)
  }
  assert.equal(read("tokens/json/semantics/color.json"), before)
  assert.ok(!has("tokens/json/semantics/color-bg.json"))
})

test("#266 a font size does not ship, and the command says what uses it", t => {
  const { add, read } = setup(t)
  assert.equal(add("font-size.14", "14px").status, 0)
  const { status, stdout, stderr } = add("font-size.sm", "font-size.14")
  assert.equal(status, 0, stderr)
  assert.doesNotMatch(read("tokens/css/tokens.css"), /font-size/)
  assert.match(
    stdout,
    /it does not ship on its own: a token that does, like a text style, points at it in tokens\/json\/semantics\n$/,
  )
})

// Font weights and line heights share their group's name in both tiers
// (font-weight.400, font-weight.bold), so the name says which tier.
function shared(t) {
  const copy = setup(t)
  copy.write(
    "tokens/json/semantics/typography.json",
    JSON.stringify({
      "font-weight": {
        bold: { $type: "fontWeight", $value: "{font-weight.400}" },
      },
      "line-height": { body: { $type: "number", $value: "{line-height.150}" } },
    }),
  )
  return copy
}

const SEMANTIC =
  "is a semantic token, which points at a primitive, never a value."
for (const [args, message] of [
  [
    ["font-weight.black", "900"],
    `font-weight.black ${SEMANTIC} Add the primitive first: npm run ds add token font-weight.900 900`,
  ],
  [
    ["line-height.loose", "1.75"],
    `line-height.loose ${SEMANTIC} Add the primitive first: npm run ds add token line-height.175 1.75`,
  ],
  [
    ["font-weight.strong", "400"],
    `font-weight.strong ${SEMANTIC} font-weight.400 is 400: npm run ds add token font-weight.strong font-weight.400`,
  ],
  [
    ["duration.slower", "500ms"],
    `duration.slower ${SEMANTIC} Add the primitive first: npm run ds add token duration.500 500ms`,
  ],
])
  test(`refuses ${args.join(" ")}, a raw value named for a purpose in a group both tiers hold`, t => {
    const { add, read } = shared(t)
    const file = "tokens/json/primitives/typography.json"
    const before = read(file)
    const { status, stderr } = add(...args)
    assert.equal(stderr, `✗ ${message}\n`)
    assert.equal(status, 1)
    assert.equal(read(file), before)
  })

test("a raw value named for its value in a group both tiers hold is a primitive", t => {
  const { add, token } = shared(t)
  assert.equal(add("font-weight.900", "900").status, 0)
  assert.equal(add("line-height.175", "1.75").status, 0)
  assert.deepEqual(token("primitives/typography.json", "font-weight.900"), {
    $type: "fontWeight",
    $value: 900,
  })
})

for (const [args, message] of [
  [
    ["font-weight.black", "900"],
    "a primitive in font-weight is named for its value: npm run ds add token font-weight.900 900",
  ],
  [
    ["line-height.loose", "1.75"],
    "a primitive in line-height is named for its value: npm run ds add token line-height.175 1.75",
  ],
  [
    ["spacing.minus", "-4px"],
    "a primitive in spacing is named for its value: npm run ds -- add token spacing.n4 -4px",
  ],
  [
    ["spacing.hairline", "-0.5px"],
    "a primitive in spacing is named for its value: npm run ds -- add token spacing.n0-5 -0.5px",
  ],
])
  test(`refuses ${args.join(" ")}, a number not named for its value`, t => {
    const { add } = setup(t)
    assert.equal(add(...args).stderr, `✗ ${message}\n`)
  })

// With no neighbor to be named like, a purpose once went in as a primitive.
for (const [args, primitive] of [
  [["z-index.modal", "100"], "z-index.100 100"],
  [["opacity.disabled", "0.5"], "opacity.50 0.5"],
  [["breakpoint.wide", "1200px"], "breakpoint.1200 1200px"],
  [["blur.soft", "0.5px"], "blur.0-5 0.5px"],
])
  test(`#242 refuses ${args.join(" ")}, a purpose in a new group, and takes it once its primitive is there`, t => {
    const { add, has } = setup(t)
    const [name] = args[0].split(".")
    const { status, stderr } = add(...args)
    assert.equal(
      stderr,
      `✗ ${args[0]} ${SEMANTIC} Add the primitive first: npm run ds add token ${primitive}\n`,
    )
    assert.equal(status, 1)
    assert.equal(has(`tokens/json/primitives/${name}.json`), false)
    assert.equal(add(...primitive.split(" ")).status, 0)
    assert.equal(add(args[0], primitive.split(" ")[0]).status, 0)
  })

// A new subgroup of a group both tiers hold: its primitive goes beside the
// ones its neighbors point at, so the semantic token can then be added.
test("#242 refuses a purpose in a new subgroup of a shared group, and takes it once its primitive is there", t => {
  const { add, token } = shared(t)
  assert.equal(
    add("font-weight.alt.heavy", "800").stderr,
    `✗ font-weight.alt.heavy ${SEMANTIC} Add the primitive first: npm run ds add token font-weight.800 800\n`,
  )
  assert.equal(add("font-weight.800", "800").status, 0)
  const { status, stderr } = add("font-weight.alt.heavy", "font-weight.800")
  assert.equal(status, 0, stderr)
  assert.equal(
    token("semantics/typography.json", "font-weight.alt.heavy").$value,
    "{font-weight.800}",
  )
})

// The first number in a new group is its value's name: a power of ten is a
// choice only for a fraction with no unit (opacity.5 or opacity.50).
for (const [args, primitive] of [
  [["z-index.1000", "100"], "z-index.100 100"],
  [["z-index.10", "100"], "z-index.100 100"],
  [["blur.5", "0.5px"], "blur.0-5 0.5px"],
  [["breakpoint.120", "1200px"], "breakpoint.1200 1200px"],
])
  test(`#242 refuses ${args.join(" ")}, the first in a new group at another power of ten`, t => {
    const { add, has } = setup(t)
    const { status, stderr } = add(...args)
    assert.equal(
      stderr,
      `✗ a primitive in ${args[0].split(".")[0]} is named for its value: npm run ds add token ${primitive}\n`,
    )
    assert.equal(status, 1)
    assert.equal(
      has(`tokens/json/primitives/${args[0].split(".")[0]}.json`),
      false,
    )
  })

test("#242 a first number named for its value sets the group's scale", t => {
  const { add } = setup(t)
  assert.equal(add("z-index.100", "100").status, 0)
  const { status, stderr } = add("z-index.200", "200")
  assert.equal(status, 0, stderr)
  assert.equal(add("opacity.5", "0.5").status, 0)
})

test("#242 a new group below one that holds tokens names its first for its value, in any unit", t => {
  const { add } = setup(t)
  assert.equal(
    add("spacing.fluid.wide", "2rem").stderr,
    "✗ a primitive in spacing.fluid is named for its value: npm run ds add token spacing.fluid.2 2rem\n",
  )
  const { status, stderr } = add("spacing.fluid.2", "2rem")
  assert.equal(status, 0, stderr)
})

test("a group whose primitives are named by hand takes another such name", t => {
  const { add, write } = setup(t)
  const small = { $type: "dimension", $value: { value: 640, unit: "px" } }
  write(
    "tokens/json/primitives/breakpoint.json",
    JSON.stringify({ breakpoint: { small } }),
  )
  const { status, stderr } = add("breakpoint.wide", "1200px")
  assert.equal(status, 0, stderr)
})

test("#242 a color in a group of numbers is refused for its type", t => {
  const { add } = shared(t)
  assert.equal(
    add("font-weight.black", "#fff").stderr,
    "✗ #fff is a color, and font-weight holds a fontWeight, like 450\n",
  )
})

test("a negative value is a primitive named with an n", t => {
  const { add, token } = setup(t)
  const { status, stderr } = add("spacing.n4", "-4px")
  assert.equal(status, 0, stderr)
  assert.deepEqual(token("primitives/space.json", "spacing.n4"), {
    $type: "dimension",
    $value: { value: -4, unit: "px" },
  })
})

test("a neighbor with no $type is typed by the token it points at", t => {
  const { add, token, write } = setup(t)
  write(
    "tokens/json/semantics/space.json",
    JSON.stringify({ inset: { sm: { $value: "{spacing.8}" } } }),
  )
  const wide = add("inset.wide", "spacing.40")
  assert.equal(wide.status, 0, wide.stderr)
  assert.equal(
    add("inset.late", "duration.300").stderr,
    "✗ duration.300 is a duration, and inset holds a dimension, like 40px\n",
  )
  const gap = add("badge.gap", "inset.sm")
  assert.equal(gap.status, 0, gap.stderr)
  assert.deepEqual(token("components/badge.json", "badge.gap"), {
    $type: "dimension",
    $value: "{inset.sm}",
  })
})

test("#266 a token is added while a contrast pair fails, since it may be the fix", t => {
  const copy = setup(t)
  failContrast(copy)
  const { status, stderr } = copy.add("spacing.41", "41px")
  assert.equal(status, 0, stderr)
  assert.ok(copy.token("primitives/space.json", "spacing.41"))
})

test("#266 a primitive a hand-written alias already names can be added", t => {
  const { add, edit, token } = setup(t)
  edit(
    "tokens/json/semantics/space.json",
    '"inset": {',
    '"inset": { "huge": { "$type": "dimension", "$value": "{spacing.44}" },',
  )
  const { status, stderr } = add("spacing.44", "44px")
  assert.equal(status, 0, stderr)
  assert.deepEqual(token("primitives/space.json", "spacing.44"), {
    $type: "dimension",
    $value: { value: 44, unit: "px" },
  })
})

test("#266 a source the build refuses for its shape stops the token after the write", t => {
  const { add, edit, read } = setup(t)
  edit(
    "tokens/json/semantics/space.json",
    '"inset": {',
    '"stray": 1, "inset": {',
  )
  const before = read("tokens/json/primitives/space.json")
  const { status, stderr } = add("spacing.41", "41px")
  assert.equal(status, 1)
  assert.match(stderr, /stray is not a token or a group of them/)
  assert.equal(read("tokens/json/primitives/space.json"), before)
})
