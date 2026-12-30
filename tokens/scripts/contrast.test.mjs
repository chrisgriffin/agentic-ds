// Text contrast, which axe cannot measure in jsdom (#60): every text pair a
// component stylesheet sets reaches WCAG 2.1 AA's 4.5:1 in both themes. The
// pairs are read from the stylesheets, not listed here, so a new component or
// variant is checked with no edit to this file; the colors are the build
// manifest's, the values the CSS ships.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { buildCss, buildManifest } from "@chrisgriffinio/token-forge"

import {
  builtContracts,
  classOf,
  COMPONENTS,
  parseRules,
  PLACEHOLDER,
  stylesheets,
  trees,
} from "./component-rules.mjs"

const MIN = 4.5
const PAGE = "--ads-color-bg-default"
const CARD = "--ads-color-surface-elevation-1-default"
const SURFACES = [PAGE, CARD]
// The brand color, by any of its roles: used as text, it is checked on the
// surfaces too, where an outline or ghost control sets it.
const BRAND = /^--ads-color-(fg|surface|border)-primary-/

// Every color the CSS ships, by custom property, in each theme.
const cwd = new URL("../../", import.meta.url)
const shipped = (await buildManifest({ cwd })).filter(
  ({ name, type }) => name && type === "color",
)
const THEMES = Object.fromEntries(
  ["light", "dark"].map(theme => [
    theme,
    Object.fromEntries(
      shipped.map(({ name, value, themes }) => [
        name,
        themes?.[theme] ?? value,
      ]),
    ),
  ]),
)

// A component token (#120) as the semantic token it aliases, which the CSS
// writes as a var() of it, so the brand check below sees `--ads-link-fg` as
// the brand color it is.
const SEMANTIC_OF = new Map(
  [
    ...(await buildCss({ cwd })).matchAll(
      /^\s*(--[\w-]+): var\((--[\w-]+)\);$/gm,
    ),
  ].map(([, name, target]) => [name, target]),
)

// `undefined` is no background of its own.
const token = value => {
  if (value === "transparent") return undefined
  const m = /^var\((--[\w-]+)\)$/.exec(value)
  if (!m) throw new Error(`contrast: cannot resolve "${value}"`)
  return m[1]
}

// The text pairs one stylesheet sets. The first class is the component's
// root, and each other class a modifier applied on top of it. The cascade is
// followed as the browser does for these selectors: root, then modifier,
// then the root's `:state` (one class plus a pseudo-class outranks a lone
// modifier), then the modifier's `:state`. Text with no background of its own
// is checked on the page and on a Card, the two surfaces a component sits on,
// and so is a brand token used as text, or a component token aliasing one.
function textPairs(css, semanticOf = SEMANTIC_OF) {
  const rules = parseRules(css)
  if (!rules.length) return []
  const root = rules[0].cls
  // A class or state written in more than one block is every block, merged
  // in source order, as the browser's cascade does.
  const find = (cls, state) => {
    const matches = rules.filter(r => r.cls === cls && r.state === state)
    return matches.length
      ? Object.assign({}, ...matches.map(r => r.decls))
      : undefined
  }
  const modifiers = [null, ...new Set(rules.map(r => r.cls))].filter(
    c => c !== root,
  )
  // Each state a rule is written for; and a placeholder, whose own color sits
  // on the background the field has at rest and in each of its states.
  const written = [...new Set(rules.map(r => r.state).filter(Boolean))]
  const own = [[], ...written.filter(s => s !== PLACEHOLDER).map(s => [s])]
  const states = written.includes(PLACEHOLDER)
    ? [...own, ...own.map(state => [...state, PLACEHOLDER])]
    : own
  const pairs = new Map()
  const add = (fg, bg, where) => {
    const key = `${fg} on ${bg}`
    if (!pairs.has(key)) pairs.set(key, { fg, bg, where })
  }
  for (const mod of modifiers)
    for (const parts of states) {
      const state = parts.join(":")
      const layers = [null, ...parts].flatMap(s => [
        find(root, s),
        mod && find(mod, s),
      ])
      let fg, bg
      for (const decls of layers.filter(Boolean)) {
        if (decls.color) fg = token(decls.color)
        const background = decls.background ?? decls["background-color"]
        if (background) bg = token(background)
      }
      if (!fg) continue
      const where = `.${root}${mod ? `.${mod}` : ""}${state ? `:${state}` : ""}`
      if (bg) add(fg, bg, where)
      if (!bg || BRAND.test(semanticOf.get(fg) ?? fg))
        for (const surface of SURFACES) add(fg, surface, where)
    }
  return [...pairs.values()]
}

// Opacity dims everything an element holds, another component's text among it,
// which no stylesheet shows. So a rule that sets any but all or nothing is
// refused, not measured (#248): a color token says what a person will see.
const WHOLE = /^(0|1|0%|100%|inherit|initial|unset)$/
const dimmed = css =>
  parseRules(css).flatMap(({ cls, state, decls }) =>
    Object.entries(decls)
      .filter(([name, value]) =>
        name === "opacity" ? !WHOLE.test(value) : /\bopacity\(/.test(value),
      )
      .map(
        ([name, value]) =>
          `.${cls}${state ? `:${state}` : ""}: ${name}: ${value}`,
      ),
  )

// What a browser shows no placeholder in. An input with no `type`, or one the
// contract does not say, is a text field.
const NO_PLACEHOLDER = new Set(
  "button checkbox color date datetime-local file hidden image month radio range reset submit time week".split(
    " ",
  ),
)

// The fields of `contract` whose placeholder `css` leaves in the browser's own
// gray, which follows no theme (#248), by the class each needs a rule on. A
// modifier's rule covers only the fields that have the modifier.
function plainPlaceholders(contract, css) {
  const rules = parseRules(css)
  const colored = new Set(
    rules
      .filter(rule => rule.state === PLACEHOLDER && rule.decls.color)
      .map(rule => rule.cls),
  )
  const fields = trees(contract)
    .flatMap(Object.entries)
    .filter(
      ([, { element, attributes }]) =>
        element === "textarea" ||
        (element === "input" && !NO_PLACEHOLDER.has(attributes?.type)),
    )
    .map(([name, node]) => classOf(name, node, rules))
  return [...new Set(fields)].filter(cls => !colored.has(cls))
}

// A built color's red, green and blue as linear light.
const linear = rgb => {
  const m = /^rgb\(([\d.]+)% ([\d.]+)% ([\d.]+)%\)$/.exec(rgb)
  if (!m) throw new Error(`contrast: cannot read color "${rgb}"`)
  return m
    .slice(1)
    .map(p => Number(p) / 100)
    .map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
}

const luminance = rgb => {
  const [r, g, b] = linear(rgb)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

test("#60 every component text pair reaches 4.5:1 in both themes", () => {
  const failures = []
  let checked = 0
  for (const file of stylesheets) {
    const css = readFileSync(new URL(file, COMPONENTS), "utf8")
    for (const { fg, bg, where } of textPairs(css))
      for (const [theme, colors] of Object.entries(THEMES)) {
        for (const name of [fg, bg])
          assert.ok(colors[name], `${file}: ${name} is not a color token`)
        const r = ratio(colors[fg], colors[bg])
        checked++
        if (r < MIN)
          failures.push(
            `${file} ${where}: ${fg} on ${bg} is ${r.toFixed(2)}:1 in ${theme}, needs ${MIN}:1`,
          )
      }
  }
  assert.ok(checked > 0, "no text pairs found in components/")
  assert.deepEqual(failures, [])
})

test("#248 no component dims text with opacity, which hides its contrast", () => {
  const found = stylesheets.flatMap(file =>
    dimmed(readFileSync(new URL(file, COMPONENTS), "utf8")).map(
      rule => `${file} ${rule}`,
    ),
  )
  assert.deepEqual(
    found,
    [],
    "opacity dims everything the element holds, and nothing can check that text: set the color a person should see, from a token",
  )
})

test("#248 every field that can show a placeholder sets its color", () => {
  const found = builtContracts().flatMap(({ file, contract, css }) =>
    plainPlaceholders(contract, css).map(cls => `${file}: .${cls}`),
  )
  assert.deepEqual(
    found,
    [],
    "the browser's own gray is too faint in dark: give each class a &::placeholder rule with a color token, or name the type that shows no placeholder in the contract (attributes: { type: checkbox })",
  )
})

// No component stylesheet need set these yet, so they are listed.
test("#148 a role's text reaches 4.5:1 on the role's subtle surface", () => {
  for (const [theme, colors] of Object.entries(THEMES))
    for (const role of ["primary", "error", "success"]) {
      const found = ratio(
        colors[`--ads-color-fg-${role}-default`],
        colors[`--ads-color-surface-${role}-subtle`],
      )
      assert.ok(found >= MIN, `${theme} ${role}: ${found.toFixed(2)}`)
    }
})

// How far apart two colors look: the distance between them in OKLab, which sees
// a tint of the same lightness that a contrast ratio calls equal. About 0.02 is
// the least a person can tell apart.
const distance = (a, b) => {
  const [p, q] = [a, b].map(rgb => {
    const [r, g, b] = linear(rgb)
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ]
  })
  return Math.hypot(...p.map((v, i) => v - q[i]))
}

// Text alone does not make a badge: in dark, three tones once had the Card's own
// color behind them.
test("#231 every Badge tone's pill shows on the page and on a Card in both themes", () => {
  const css = readFileSync(new URL("badge/badge.module.css", COMPONENTS))
  const [root, ...tones] = parseRules(String(css))
  const failures = []
  for (const { cls, decls } of [root, ...tones]) {
    const pill = token(decls.background ?? root.decls.background)
    for (const [theme, colors] of Object.entries(THEMES))
      for (const surface of SURFACES)
        if (distance(colors[pill], colors[surface]) < 0.025)
          failures.push(`.${cls}: ${pill} on ${surface} in ${theme}`)
  }
  assert.deepEqual(failures, [])
})

test("#60 the pair reader follows the cascade a browser does", () => {
  const css = `
    .root {
      background: var(--ads-color-surface-primary-default);
      color: var(--ads-color-fg-on-primary);
      &:active { background: var(--ads-color-surface-primary-active); }
    }
    .ghost {
      background: transparent;
      color: var(--ads-color-fg-primary-default);
    }
  `
  const pairs = textPairs(css).map(p => `${p.where} ${p.fg} on ${p.bg}`)
  assert.deepEqual(pairs, [
    ".root --ads-color-fg-on-primary on --ads-color-surface-primary-default",
    ".root:active --ads-color-fg-on-primary on --ads-color-surface-primary-active",
    ".root.ghost --ads-color-fg-primary-default on --ads-color-bg-default",
    ".root.ghost --ads-color-fg-primary-default on --ads-color-surface-elevation-1-default",
    ".root.ghost:active --ads-color-fg-primary-default on --ads-color-surface-primary-active",
  ])
  const listed = css.replace(
    /background: transparent;/,
    "$&\n&:hover, &:active { background: var(--ads-color-surface-primary-subtle); }",
  )
  assert.deepEqual(
    textPairs(listed)
      .filter(p => p.where.startsWith(".root.ghost:"))
      .map(p => `${p.where} ${p.bg}`),
    [".root.ghost:active --ads-color-surface-primary-subtle"],
  )
  // A class or state repeated in a later block is merged in, not dropped:
  // a second modifier block, a second root block and a second state block.
  const repeated = `${css}
    .ghost { color: var(--ads-color-fg-muted); }
    .root { color: var(--ads-color-fg-default); }
    .root { &:active { color: var(--ads-color-fg-subtle); } }
  `
  assert.deepEqual(
    textPairs(repeated).map(p => `${p.where} ${p.fg} on ${p.bg}`),
    [
      ".root --ads-color-fg-default on --ads-color-surface-primary-default",
      ".root:active --ads-color-fg-subtle on --ads-color-surface-primary-active",
      ".root.ghost --ads-color-fg-muted on --ads-color-bg-default",
      ".root.ghost --ads-color-fg-muted on --ads-color-surface-elevation-1-default",
    ],
  )
  // A component token aliasing the brand color is checked on the page too.
  const component = `.root {
    background: var(--ads-color-surface-primary-subtle);
    color: var(--ads-link-fg);
  }`
  assert.deepEqual(
    textPairs(
      component,
      new Map([["--ads-link-fg", "--ads-color-fg-primary-default"]]),
    ).map(p => `${p.fg} on ${p.bg}`),
    [
      "--ads-link-fg on --ads-color-surface-primary-subtle",
      "--ads-link-fg on --ads-color-bg-default",
      "--ads-link-fg on --ads-color-surface-elevation-1-default",
    ],
  )
  assert.throws(() => textPairs(".a .b { color: red; }"), /cannot model/)
  assert.throws(() => textPairs(".a { color: red; }"), /cannot resolve/)
})

test("#60 the ratio is WCAG 2.1's", () => {
  assert.equal(
    ratio("rgb(100% 100% 100%)", "rgb(0% 0% 0%)").toFixed(2),
    "21.00",
  )
  assert.equal(
    ratio("rgb(100% 100% 100%)", "rgb(40% 55% 95%)").toFixed(2),
    "3.17",
  )
})

test("#241 a placeholder's text is checked on each background its field takes", () => {
  const css = `
    .field {
      background: var(--ads-color-surface-subtle);
      color: var(--ads-color-fg-default);
      &::placeholder { color: var(--ads-color-fg-muted); }
      &:disabled { background: var(--ads-color-surface-muted); }
    }
    .quiet { &::placeholder { color: var(--ads-color-border-strong); } }
  `
  assert.deepEqual(
    textPairs(css)
      .map(p => `${p.where} ${p.fg} on ${p.bg}`)
      .filter(pair => pair.includes("::placeholder")),
    [
      ".field::placeholder --ads-color-fg-muted on --ads-color-surface-subtle",
      ".field:disabled::placeholder --ads-color-fg-muted on --ads-color-surface-muted",
      ".field.quiet::placeholder --ads-color-border-strong on --ads-color-surface-subtle",
      ".field.quiet:disabled::placeholder --ads-color-border-strong on --ads-color-surface-muted",
    ],
  )
})

const MUTED = "color: var(--ads-color-fg-muted);"
for (const [title, css, fields] of [
  ["no color", ".field { color: var(--fg); }", ["field"]],
  [
    "a color only in a modifier",
    `.field { color: var(--fg); } .quiet { &::placeholder { ${MUTED} } }`,
    ["field"],
  ],
  [
    "a rule that sets no color",
    ".field { &::placeholder { font-style: italic; } }",
    ["field"],
  ],
  ["a color at rest", `.field { &::placeholder { ${MUTED} } }`, []],
])
  test(`#248 a field's placeholder: ${title}`, () => {
    const root = { element: "input", codeClass: "field" }
    const contract = { anatomy: { root } }
    assert.deepEqual(plainPlaceholders(contract, css), fields)
  })

test("#248 the fields asked for a placeholder color are those that can show one", () => {
  const field = (element, type) => ({
    element,
    codeClass: type ?? element,
    ...(type && { attributes: { type } }),
  })
  const contract = {
    anatomy: {
      root: { element: "div", codeClass: "root", children: ["text"] },
      bare: field("input"),
      area: field("textarea"),
      search: field("input", "search"),
      checkbox: field("input", "checkbox"),
      range: field("input", "range"),
      select: field("select"),
      $variants: {
        long: { when: "multiline is set", root: field("textarea", "long") },
      },
    },
  }
  assert.deepEqual(plainPlaceholders(contract, "").sort(), [
    "input",
    "long",
    "search",
    "textarea",
  ])
})

test("#248 a rule that dims with opacity is named, and one that shows all or nothing is not", () => {
  const css = `
    .field {
      opacity: 1;
      transition-property: opacity;
      &::placeholder { ${MUTED} opacity: var(--ads-opacity-faint); }
      &:disabled { opacity: 50%; }
    }
    .hidden { opacity: 0; }
    .faint { filter: opacity(50%); }
  `
  assert.deepEqual(dimmed(css), [
    ".field::placeholder: opacity: var(--ads-opacity-faint)",
    ".field:disabled: opacity: 50%",
    ".faint: filter: opacity(50%)",
  ])
})

// WCAG 2.1's 1.4.11: what shows where a control is, or that it has the focus.
// `color.border.default` is left out: it divides, and marks no control alone.
test("#241 the borders a control takes, and the focus ring, reach 3:1 on the page and on a Card", () => {
  const failures = []
  for (const [theme, colors] of Object.entries(THEMES))
    for (const name of [
      "--ads-color-border-strong",
      "--ads-color-border-primary-default",
      "--ads-color-border-error-default",
      "--ads-color-focus-ring-color",
    ])
      for (const surface of SURFACES) {
        assert.ok(colors[name], `${name} is not a color token`)
        const found = ratio(colors[name], colors[surface])
        if (found < 3)
          failures.push(
            `${name} on ${surface} is ${found.toFixed(2)}:1 in ${theme}, needs 3:1`,
          )
      }
  assert.deepEqual(failures, [])
})
