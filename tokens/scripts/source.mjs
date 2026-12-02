// The token source, read once for the CSS build and the manifest: one JSON
// file per group under tokens/json/{primitives,semantics,components}/,
// deep-merged into the single DTCG document Terrazzo parses. Primitives are
// the values a component never uses directly (a literal, or an alias of
// another primitive, resolved at build); semantics alias them and ship as
// CSS. Components is optional (#120): each token belongs to one component,
// is exactly one alias of a semantic token, and ships as a var() of it.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const PREFIX = "ads"

const JSON_DIR = fileURLToPath(new URL("../json/", import.meta.url))
const ALIAS = /^\{([^{}]+)\}$/

function readTier(dir) {
  const merged = {}
  for (const file of readdirSync(dir)
    .filter(f => f.endsWith(".json"))
    .sort())
    merge(merged, JSON.parse(readFileSync(path.join(dir, file), "utf8")))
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

/** The three tiers under `jsonDir`, checked and merged into one document. */
export function loadSource(jsonDir = JSON_DIR) {
  const primitives = readTier(path.join(jsonDir, "primitives"))
  const semantics = readTier(path.join(jsonDir, "semantics"))
  const componentsDir = path.join(jsonDir, "components")
  const components = existsSync(componentsDir) ? readTier(componentsDir) : {}

  const primitiveIds = ids(primitives)
  const semanticIds = ids(semantics)
  const componentIds = ids(components)
  assertDisjoint(primitiveIds, "primitive", semanticIds, "semantic")
  assertDisjoint(primitiveIds, "primitive", componentIds, "component")
  assertDisjoint(semanticIds, "semantic", componentIds, "component")
  for (const [id, token] of tokenEntries(components)) {
    const target = ALIAS.exec(String(token.$value))?.[1]
    if (!target || typeof token.$value !== "string")
      throw new Error(
        `tokens: component token ${id} must be one alias of a semantic token, like "{color.accent.default}"; its $value is ${JSON.stringify(token.$value)}`,
      )
    if (!semanticIds.has(target))
      throw new Error(
        `tokens: component token ${id} aliases {${target}}, which is not a semantic token; a component token aliases a semantic token, never a primitive or another component token`,
      )
  }

  return {
    semantics,
    PRIMITIVE_IDS: primitiveIds,
    COMPONENT_IDS: componentIds,
    document: merge(merge(structuredClone(primitives), semantics), components),
  }
}

export const { semantics, PRIMITIVE_IDS, COMPONENT_IDS, document } =
  loadSource()
