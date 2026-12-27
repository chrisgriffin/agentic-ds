// The focus ring (#143), which no other check sees: axe reads the markup, a
// contract has no field for an outline, and Stylelint only judges a value that
// is there. Every element a contract says a keyboard can reach has a
// `:focus-visible` rule that draws an outline in a color token.
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import manifest from "./build-manifest.mjs"
import { COMPONENTS, parseRules } from "./component-rules.mjs"

const FOCUSABLE = new Set([
  "a",
  "button",
  "input",
  "select",
  "summary",
  "textarea",
])

// Every color token, a component's own (#120) included.
const COLORS = new Set(Object.keys(manifest.themes.light))

const OUTLINE = ["outline", "outline-style", "outline-color", "outline-width"]

/** True when a word of `literal` is a length of zero: `0`, `0px`, `.0rem`. */
const zeroWidth = literal =>
  literal
    .split(/\s+/)
    .some(
      word =>
        /^[+-]?(\d+\.?\d*|\.\d+)([a-z]+)?$/i.test(word) &&
        parseFloat(word) === 0,
    )

/** True when `decls` draw a ring, false when they take one away, else null. */
function ring(decls) {
  const set = OUTLINE.map(name => decls[name]).filter(Boolean)
  if (!set.length) return null
  const literal = set.join(" ").replace(/var\([^()]*\)/g, "")
  if (/\b(none|hidden|transparent)\b/.test(literal) || zeroWidth(literal))
    return false
  const names = set.join(" ").match(/--[\w-]+/g) ?? []
  const styled = /\b(auto|solid|dashed|dotted|double)\b/.test(literal)
  return (styled && names.some(name => COLORS.has(name))) || null
}

/** The trees a component renders: its anatomy, and each `$variants` override. */
function trees({ anatomy = {} }) {
  // A key that is not a node: `_comment`, `$variants`, a variant's `when`.
  const nodes = map =>
    Object.entries(map).filter(([key]) => !/^[_$]|^when$/.test(key))
  const base = Object.fromEntries(nodes(anatomy))
  return [
    base,
    ...Object.values(anatomy.$variants ?? {}).map(override => ({
      ...base,
      ...Object.fromEntries(
        nodes(override).map(([name, node]) => [
          name,
          { ...base[name], ...node },
        ]),
      ),
    })),
  ]
}

/**
 * What `css` leaves with no focus ring: each focusable element of `contract`,
 * and each class whose own state takes the ring away, as `.class`.
 */
function withoutRing(contract, css) {
  const rules = parseRules(css)
  const classes = [...new Set(rules.map(rule => rule.cls))]
  const own = new Map()
  const within = new Map()
  // In source order, so of two rules on one class the later one stands.
  for (const { cls, state, decls } of rules) {
    const drawn = ring(decls)
    if (!state || drawn === null) continue
    if (state === "focus-within") within.set(cls, drawn)
    else if (state === "focus-visible" || !drawn) own.set(cls, drawn)
  }
  // The class the engine maps an element to.
  const classOf = (name, node) =>
    node.codeClass ??
    (name === "root" && classes.length === 1 ? classes[0] : name)

  const missing = new Set()
  const elements = new Set()
  for (const tree of trees(contract)) {
    const visit = (name, ringed) => {
      const node = tree[name]
      const cls = classOf(name, node)
      elements.add(cls)
      const reached =
        FOCUSABLE.has(node.element) || node.attributes?.tabindex === "0"
      if (reached && !ringed && !own.get(cls)) missing.add(name)
      for (const child of node.children ?? [])
        visit(child, ringed || within.get(cls) === true)
    }
    const nested = new Set(
      Object.values(tree).flatMap(node => node.children ?? []),
    )
    for (const name of Object.keys(tree))
      if (!nested.has(name)) visit(name, false)
  }
  for (const [cls, drawn] of own)
    if (!drawn && !elements.has(cls)) missing.add(`.${cls}`)
  return [...missing]
}

test("#143 every focusable element of a component has a focus ring", () => {
  const missing = readdirSync(COMPONENTS, { recursive: true })
    .filter(file => file.endsWith(".contract.json"))
    .flatMap(file => {
      const contract = JSON.parse(
        readFileSync(new URL(file, COMPONENTS), "utf8"),
      )
      // A contract with no code yet is a plan, not a component.
      const code = contract.sources?.code
      if (!code) return []
      const css = code.styles
        ? readFileSync(new URL(`../${code.styles}`, COMPONENTS), "utf8")
        : ""
      return withoutRing(contract, css).map(name => `${file}: ${name}`)
    })
  assert.deepEqual(
    missing,
    [],
    "a keyboard reaches these and nothing shows it: give each class a &:focus-visible rule with an outline in a color token",
  )
})

const COLOR = "var(--ads-color-focus-ring-color)"
const RING = `&:focus-visible { outline: 2px solid ${COLOR}; }`
const NONE = "&:focus-visible { outline: none; }"

for (const [title, css, missing] of [
  ["a ring on each", `.button { ${RING} } .tab { ${RING} }`, []],
  [
    "a ring in longhands",
    `.button { &:focus-visible { outline-width: 2px; outline-style: solid; outline-color: ${COLOR}; } } .tab { ${RING} }`,
    [],
  ],
  [
    "a ring whose width has a leading zero",
    `.button { &:focus-visible { outline: 0.125rem solid ${COLOR}; } } .tab { &:focus-visible { outline: .5em solid ${COLOR}; } }`,
    [],
  ],
  [
    "a ring of zero width, in each form",
    `.button { &:focus-visible { outline: 0 solid ${COLOR}; } } .tab { &:focus-visible { outline: 0.0rem solid ${COLOR}; } } .ghost { &:focus-visible { outline-width: 0px; } }`,
    ["root", "tab", ".ghost"],
  ],
  ["no ring", `.button { color: var(--fg); } .tab { ${RING} }`, ["root"]],
  ["a ring on another class", `.icon { ${RING} }`, ["root", "tab"]],
  ["a ring set to none", `.button { ${NONE} } .tab { ${RING} }`, ["root"]],
  [
    "a ring with no style, which draws nothing",
    `.button { &:focus-visible { outline-color: ${COLOR}; } } .tab { ${RING} }`,
    ["root"],
  ],
  [
    "a transparent ring with a token's width",
    `.button { &:focus-visible { outline: var(--ads-border-width-medium) solid transparent; } } .tab { ${RING} }`,
    ["root"],
  ],
  [
    "a ring whose only token is its width",
    `.button { &:focus-visible { outline: var(--ads-border-width-medium) solid; } } .tab { ${RING} }`,
    ["root"],
  ],
  [
    "a variant that takes the ring away",
    `.button { ${RING} } .tab { ${RING} } .ghost { ${NONE} }`,
    [".ghost"],
  ],
  [
    "a later rule that takes it away",
    `.button { ${RING} &:hover { outline: none; } } .tab { ${RING} }`,
    ["root"],
  ],
  [
    ":focus cleared before :focus-visible draws",
    `.button { &:focus { outline: none; } ${RING} } .tab { ${RING} }`,
    [],
  ],
  [
    "a :focus-within ring on a wrapper covers what it holds, and only that",
    `.field { &:focus-within { outline: 2px solid ${COLOR}; } }`,
    ["root"],
  ],
])
  test(`#143 focus ring: ${title}`, () => {
    const contract = {
      anatomy: {
        _comment: "a comment",
        root: { element: "button", codeClass: "button" },
        icon: { element: "span", codeClass: "icon" },
        field: { element: "div", codeClass: "field", children: ["tab"] },
        tab: { element: "div", attributes: { tabindex: "0" } },
      },
    }
    assert.deepEqual(withoutRing(contract, css), missing)
  })

test("#143 focus ring: every tree a component renders, by the class each maps to", () => {
  const contract = {
    anatomy: {
      root: { element: "div" },
      $variants: { asLink: { when: "href is set", root: { element: "a" } } },
    },
  }
  assert.deepEqual(withoutRing(contract, ".chip { color: red; }"), ["root"])
  assert.deepEqual(withoutRing(contract, `.chip { ${RING} }`), [])
  assert.deepEqual(withoutRing({}, ""), [])
})
