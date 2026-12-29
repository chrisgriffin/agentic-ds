// The component stylesheets as rules, and the elements their contracts name,
// for the gate's checks that read what a stylesheet sets: text contrast
// (contrast.test.mjs) and the focus ring (focus-ring.test.mjs).
import { readdirSync, readFileSync } from "node:fs"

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

/** Each contract in `dir` that has code, with the stylesheet it names. */
export const builtContracts = (dir = COMPONENTS) =>
  readdirSync(dir, { recursive: true })
    .filter(file => file.endsWith(".contract.json"))
    .sort()
    .map(file => ({
      file,
      contract: JSON.parse(readFileSync(new URL(file, dir), "utf8")),
    }))
    // A contract with no code yet is a plan, not a component.
    .filter(({ contract }) => contract.sources?.code)
    .map(({ file, contract }) => {
      const { styles } = contract.sources.code
      const css = styles
        ? readFileSync(new URL(`../${styles}`, dir), "utf8")
        : ""
      return { file, contract, css }
    })

/** The trees a component renders: its anatomy, and each `$variants` override. */
export function trees({ anatomy = {} }) {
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

/** The class of `rules` the engine maps the element `name` to. */
export function classOf(name, node, rules) {
  const classes = new Set(rules.map(rule => rule.cls))
  const [only] = classes
  return node.codeClass ?? (name === "root" && classes.size === 1 ? only : name)
}
