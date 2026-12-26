// The focus ring (#143), which no other check sees: axe reads the markup, a
// contract has no field for an outline, and Stylelint only judges a value that
// is there. Every element a contract says a keyboard can reach has a
// `:focus-visible` rule that draws an outline from a token.
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { COMPONENTS, parseRules } from "./component-rules.mjs"

const FOCUSABLE = new Set([
  "a",
  "button",
  "input",
  "select",
  "summary",
  "textarea",
])

const DRAWN = /\b(auto|solid|dashed|dotted|double)\b/

/** The names of `contract`'s focusable elements `css` gives no focus ring. */
function withoutRing(contract, css) {
  const ringed = new Set()
  for (const { cls, state, decls } of parseRules(css)) {
    const {
      outline = "",
      "outline-style": style = outline,
      "outline-color": color = outline,
    } = decls
    if (!color.includes("var(") || !DRAWN.test(style)) continue
    // A wrapper that shows its field's focus rings every element inside it.
    if (state === "focus-within") return []
    if (state === "focus-visible") ringed.add(cls)
  }
  return Object.entries(contract.anatomy ?? {})
    .filter(
      ([, node]) =>
        FOCUSABLE.has(node.element) || node.attributes?.tabindex === "0",
    )
    .filter(([name, node]) => !ringed.has(node.codeClass ?? name))
    .map(([name]) => name)
}

test("#143 every focusable element of a component has a focus ring", () => {
  const missing = readdirSync(COMPONENTS, { recursive: true })
    .filter(file => file.endsWith(".contract.json"))
    .flatMap(file => {
      const contract = JSON.parse(
        readFileSync(new URL(file, COMPONENTS), "utf8"),
      )
      const { styles } = contract.sources.code
      const css = styles
        ? readFileSync(new URL(`../${styles}`, COMPONENTS), "utf8")
        : ""
      return withoutRing(contract, css).map(name => `${file}: ${name}`)
    })
  assert.deepEqual(
    missing,
    [],
    "a keyboard reaches these and nothing shows it: give each class a &:focus-visible rule with an outline from a token",
  )
})

test("#143 a ring removed, set to none, or on another class is missing", () => {
  const contract = {
    anatomy: {
      root: { element: "button", codeClass: "button" },
      icon: { element: "span", codeClass: "icon" },
      tab: { element: "div", attributes: { tabindex: "0" } },
    },
  }
  const ring = "&:focus-visible { outline: 2px solid var(--ring); }"
  const rings = css => withoutRing(contract, css)
  assert.deepEqual(rings(`.button { ${ring} } .tab { ${ring} }`), [])
  assert.deepEqual(rings(`.button { color: var(--fg); } .tab { ${ring} }`), [
    "root",
  ])
  assert.deepEqual(rings(`.icon { ${ring} }`), ["root", "tab"])
  assert.deepEqual(
    rings(`.button { &:focus-visible { outline: none; } } .tab { ${ring} }`),
    ["root"],
  )
  // A color with no style draws nothing: `outline-style` starts as `none`.
  assert.deepEqual(
    rings(".tab { &:focus-within { outline-color: var(--ring); } }"),
    ["root", "tab"],
  )
  assert.deepEqual(
    rings(
      ".tab { &:focus-within { outline-style: solid; outline-color: var(--ring); } }",
    ),
    [],
  )
  assert.deepEqual(withoutRing({}, ""), [])
})
