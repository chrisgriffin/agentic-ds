// The token source, read once for the CSS build and the manifest: the JSON
// files under tokens/json/{primitives,semantics,components}/, in any folders
// below each tier, deep-merged into the single DTCG document Terrazzo parses.
// Two files that define one token throw, naming both (#210). Primitives are
// the values a component never uses directly (a literal, or an alias of
// another primitive, resolved at build); semantics alias them and ship as
// CSS. Components is optional (#120): each token belongs to one component,
// is exactly one alias of a semantic token, and ships as a var() of it. The
// loader gives it its target's modes, each the same alias, so Terrazzo
// redeclares it under every mode selector and it follows a theme set on any
// element, not only the root.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const PREFIX = "ads"

const JSON_DIR = fileURLToPath(new URL("../json/", import.meta.url))
const ALIAS = /^\{([^{}]+)\}$/

// One tier's files merged into a tree, each passed to `check` first, and the
// file each token id comes from.
function readTier(jsonDir, tier, check = () => {}) {
  const dir = path.join(jsonDir, tier)
  const tree = {}
  const files = new Map()
  for (const file of readdirSync(dir, { recursive: true })
    .filter(f => f.endsWith(".json"))
    .sort()) {
    const from = JSON.parse(readFileSync(path.join(dir, file), "utf8"))
    check(from, file)
    for (const [id] of tokenEntries(from)) {
      if (files.has(id))
        throw new Error(
          `tokens: ${id} is defined in two files, ${files.get(id)} and ${tier}/${file}`,
        )
      files.set(id, `${tier}/${file}`)
    }
    merge(tree, from)
  }
  return { tree, files }
}

function merge(into, from) {
  for (const [k, v] of Object.entries(from)) {
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      into[k] &&
      typeof into[k] === "object"
    )
      merge(into[k], v)
    else into[k] = v
  }
  return into
}

/**
 * Each token in a tree, as [dot-path id, token]. A token that holds another
 * throws: the one inside would never be found (#210).
 */
function tokenEntries(node, trail = [], out = []) {
  if (node && typeof node === "object" && "$value" in node) {
    const id = trail.join(".")
    const inside = Object.keys(node).find(k => !k.startsWith("$"))
    if (inside)
      throw new Error(
        `tokens: ${id} is a token and holds another, "${inside}"; a token holds no other token`,
      )
    out.push([id, node])
  } else if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node))
      if (!k.startsWith("$")) tokenEntries(v, [...trail, k], out)
  return out
}

/** The `$type` of the token `id` in `tree`: its own, or its nearest group's. */
export function typeOf(tree, id) {
  let node = tree
  let found = node.$type
  for (const key of id.split(".")) {
    node = node[key]
    found = node.$type ?? found
  }
  return found
}

/**
 * The ids in `tree` of tokens whose type is `type`, in DTCG's order: the
 * token's own `$type`, else its alias target's type, found in `lookup` (the
 * whole document, so a semantic token aliasing a primitive is typed), else a
 * group's `$type`.
 */
export function idsOfType(tree, type, lookup = tree) {
  const typeOf = (root, id, seen) => {
    const keys = id.split(".")
    let node = root
    let group = root.$type
    for (const key of keys.slice(0, -1)) {
      node = node?.[key]
      group = node?.$type ?? group
    }
    node = node?.[keys.at(-1)]
    if (!node || typeof node !== "object") return undefined
    if (node.$type) return node.$type
    const target =
      typeof node.$value === "string" && ALIAS.exec(node.$value)?.[1]
    if (target && !seen.has(target))
      return typeOf(lookup, target, seen.add(id)) ?? group
    return group
  }
  return tokenEntries(tree)
    .map(([id]) => id)
    .filter(id => typeOf(tree, id, new Set()) === type)
}

function assertDisjoint(a, aName, b, bName) {
  for (const [id, file] of b)
    if (a.has(id))
      throw new Error(
        `tokens: ${id} is both a ${aName} and a ${bName} token, in ${a.get(id)} and ${file}`,
      )
}

// The component tier, one file per component: every top-level key in
// `badge.json` is `badge`, so each id starts with its component's name.
function readComponents(jsonDir, groups) {
  if (!existsSync(path.join(jsonDir, "components")))
    return { tree: {}, files: new Map() }
  return readTier(jsonDir, "components", (tree, file) => {
    const name = path.basename(file, ".json")
    for (const key of Object.keys(tree).filter(k => !k.startsWith("$")))
      if (key !== name)
        throw new Error(
          `tokens: components/${file} holds "${key}"; a component file holds only ids that start with its component's name ("${name}.…")`,
        )
    if (name in tree && groups.has(name))
      throw new Error(
        `tokens: components/${file} uses "${name}", a primitive or semantic group; a component token's id starts with its component's name, never a group of another tier`,
      )
  })
}

/** The three tiers under `jsonDir`, checked and merged into one document. */
export function loadSource(jsonDir = JSON_DIR) {
  const primitives = readTier(jsonDir, "primitives")
  const semantics = readTier(jsonDir, "semantics")
  const components = readComponents(
    jsonDir,
    new Set([...Object.keys(primitives.tree), ...Object.keys(semantics.tree)]),
  )

  assertDisjoint(primitives.files, "primitive", semantics.files, "semantic")
  assertDisjoint(primitives.files, "primitive", components.files, "component")
  assertDisjoint(semantics.files, "semantic", components.files, "component")
  const semanticTokens = new Map(tokenEntries(semantics.tree))
  const built = structuredClone(components.tree)
  for (const [id, token] of tokenEntries(built)) {
    const target = ALIAS.exec(String(token.$value))?.[1]
    if (!target || typeof token.$value !== "string")
      throw new Error(
        `tokens: component token ${id} must be one alias of a semantic token, like "{color.surface.primary.default}"; its $value is ${JSON.stringify(token.$value)}`,
      )
    if (!semanticTokens.has(target))
      throw new Error(
        `tokens: component token ${id} aliases {${target}}, which is not a semantic token; a component token aliases a semantic token, never a primitive or another component token`,
      )
    if (token.$extensions?.mode)
      throw new Error(
        `tokens: component token ${id} has $extensions.mode; a component token has no modes of its own, it follows {${target}}'s`,
      )
    const modes = semanticTokens.get(target).$extensions?.mode
    if (modes)
      token.$extensions = {
        ...token.$extensions,
        mode: Object.fromEntries(
          Object.keys(modes).map(mode => [mode, token.$value]),
        ),
      }
  }

  const document = merge(
    merge(structuredClone(primitives.tree), structuredClone(semantics.tree)),
    built,
  )
  tokenEntries(document) // Throws when tiers nest one token under another.
  return {
    semantics: semantics.tree,
    PRIMITIVE_IDS: new Set(primitives.files.keys()),
    COMPONENT_IDS: new Set(components.files.keys()),
    // Each token's file, as `<tier>/<file>`, by tier.
    files: {
      primitives: primitives.files,
      semantics: semantics.files,
      components: components.files,
    },
    document,
  }
}

export const { semantics, PRIMITIVE_IDS, COMPONENT_IDS, document } =
  loadSource()
