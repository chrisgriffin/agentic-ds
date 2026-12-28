// The component stylesheets as rules, for the gate's checks that read what a
// stylesheet sets: text contrast (contrast.test.mjs) and the focus ring
// (focus-ring.test.mjs).
import { readdirSync } from "node:fs"

export const COMPONENTS = new URL("../../components/", import.meta.url)

/** Every `components/**\/*.module.css`, by its path below `components/`. */
export const stylesheets = readdirSync(COMPONENTS, { recursive: true })
  .filter(f => f.endsWith(".module.css"))
  .sort()

/** The state of a `&::placeholder` rule (#241): the text an empty field shows. */
export const PLACEHOLDER = ":placeholder"

// A component stylesheet as rules: a top-level `.class`, and its nested
// `&:state` and `&::placeholder` blocks. Anything else throws, so a selector
// this reader does not model fails loudly instead of leaving its rules
// unchecked.
export function parseRules(css) {
  const rules = []
  const stack = []
  let text = ""
  const declare = () => {
    const decl = text.trim()
    text = ""
    if (!decl) return
    const at = decl.indexOf(":")
    const rule = stack.at(-1)
    if (!rule || at < 0)
      throw new Error(`component-rules: cannot read "${decl}"`)
    rule.decls[decl.slice(0, at).trim()] = decl.slice(at + 1).trim()
  }
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (ch === "{") {
      const selector = text.trim()
      text = ""
      const parent = stack.at(-1)
      const decls = {}
      // A nested list (`&:hover, &:active`) is one rule per state, sharing
      // its declarations.
      const group = (parent ? selector.split(",") : [selector]).map(s => {
        const top = !parent && /^\.([\w-]+)$/.exec(s.trim())
        const nested =
          parent && !parent.state && /^&:([\w-]+|:placeholder)$/.exec(s.trim())
        if (!top && !nested)
          throw new Error(
            `component-rules: cannot model selector "${selector}"`,
          )
        return top
          ? { cls: top[1], state: null, decls }
          : { cls: parent.cls, state: nested[1], decls }
      })
      rules.push(...group)
      stack.push(group[0])
    } else if (ch === ";") declare()
    else if (ch === "}") {
      declare()
      stack.pop()
    } else text += ch
  }
  return rules
}
