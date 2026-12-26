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

// One tier's files merged into a tree, each passed to `check` first.
function readTier(jsonDir, tier, check = () => {}) {
  const dir = path.join(jsonDir, tier)
  const merged = {}
  const definedIn = new Map()
  for (const file of readdirSync(dir, { recursive: true })
    .filter(f => f.endsWith(".json"))
    .sort()) {
    const tree = JSON.parse(readFileSync(path.join(dir, file), "utf8"))
    check(tree, file)
    for (const id of ids(tree)) {
      if (definedIn.has(id))
        throw new Error(
          `tokens: ${id} is defined in two files, ${tier}/${definedIn.get(id)} and ${tier}/${file}`,
        )
      definedIn.set(id, file)
    }
    merge(merged, tree)
  }
  return merged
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

/** Each token in a tree, as [dot-path id, token]. */
function tokenEntries(node, trail = [], out = []) {
  if (node && typeof node === "object" && "$value" in node)
    out.push([trail.join("."), node])
  else if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node))
      if (!k.startsWith("$")) tokenEntries(v, [...trail, k], out)
  return out
}

const ids = tree => new Set(tokenEntries(tree).map(([id]) => id))

function assertDisjoint(a, aName, b, bName) {
  for (const id of b)
    if (a.has(id))
      throw new Error(`tokens: ${id} is both a ${aName} and a ${bName} token`)
}

// The component tier, one file per component: every top-level key in
// `badge.json` is `badge`, so each id starts with its component's name.
function readComponents(jsonDir, groups) {
  if (!existsSync(path.join(jsonDir, "components"))) return {}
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
    new Set([...Object.keys(primitives), ...Object.keys(semantics)]),
  )

  const primitiveIds = ids(primitives)
  const semanticIds = ids(semantics)
  const componentIds = ids(components)
  assertDisjoint(primitiveIds, "primitive", semanticIds, "semantic")
  assertDisjoint(primitiveIds, "primitive", componentIds, "component")
  assertDisjoint(semanticIds, "semantic", componentIds, "component")
  const semanticTokens = new Map(tokenEntries(semantics))
  const built = structuredClone(components)
  for (const [id, token] of tokenEntries(built)) {
    const target = ALIAS.exec(String(token.$value))?.[1]
    if (!target || typeof token.$value !== "string")
      throw new Error(
        `tokens: component token ${id} must be one alias of a semantic token, like "{color.surface.primary.default}"; its $value is ${JSON.stringify(token.$value)}`,
      )
    if (!semanticIds.has(target))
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

  return {
    semantics,
    PRIMITIVE_IDS: primitiveIds,
    COMPONENT_IDS: componentIds,
    document: merge(
      merge(structuredClone(primitives), structuredClone(semantics)),
      built,
    ),
  }
}

export const { semantics, PRIMITIVE_IDS, COMPONENT_IDS, document } =
  loadSource()
