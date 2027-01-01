// `npm run ds add token <id> <value> [<dark value>]`: one token, in the tier
// its value puts it in (#154).
//
//   spacing.40 40px                             a raw value: a primitive
//   inset.2xl spacing.40                        a primitive: a semantic token
//   color.fg.link color.blue.600 color.blue.300  the same, a color for each theme
//   badge.bg color.surface.primary.default      a semantic token: a component's own
//
// It writes the one file, then the token build judges the result: a token the
// build refuses is taken back out.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"
import { isDeepStrictEqual } from "node:util"

import { buildManifest } from "@chrisgriffinio/token-forge"

import { draftConfig, writeTokens } from "../tokens/scripts/live-tokens.mjs"
import { format } from "./format.mjs"

const JSON_DIR = "tokens/json"
const COMMAND = "npm run ds add token"
// npm takes a word that starts with a minus as its own flag, unless a -- comes first.
const commandFor = raw =>
  raw.startsWith("-") ? "npm run ds -- add token" : COMMAND
const ID = /^[a-z][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)+$/
const refuse = message => {
  throw new Error(message)
}

const NUMBER = String.raw`-?(?:\d+\.?\d*|\.\d+)`
const measure = (_, value, unit) => ({ value: Number(value), unit })
// Each way to write a raw value, the type it is, and its DTCG form.
const RAW = [
  ["dimension", RegExp(`^(${NUMBER})(px|rem)$`), measure],
  ["duration", RegExp(`^(${NUMBER})(ms|s)$`), measure],
  ["number", RegExp(`^(${NUMBER})$`), (_, value) => Number(value)],
  [
    "cubicBezier",
    RegExp(`^cubic-bezier\\((${NUMBER}(?:\\s*,\\s*${NUMBER}){3})\\)$`),
    (_, points) => points.split(",").map(Number),
  ],
  [
    "color",
    /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i,
    hex => {
      const digits = hex.length < 6 ? hex.replace(/[^#]/g, "$&$&") : hex
      const [r, g, b, alpha = 1] = digits
        .match(/[^#]{2}/g)
        .map(pair => Number((parseInt(pair, 16) / 255).toFixed(4)))
      return { colorSpace: "srgb", components: [r, g, b], alpha }
    },
  ],
]
const EXAMPLE = {
  dimension: "40px",
  duration: "250ms",
  number: "1.5",
  cubicBezier: "'cubic-bezier(0, 0, 0.2, 1)'",
  color: "'#1d4ed8'",
  fontWeight: "450",
  fontFamily: "'Inter, sans-serif'",
}

// A raw value as `{ $type, $value }`. A weight reads as a number and a family
// as anything at all, so the tokens already in the group say which it is.
function parse(raw, groupType) {
  for (const [type, form, value] of RAW) {
    const match = form.exec(raw)
    if (!match) continue
    const weight = type === "number" && groupType === "fontWeight"
    return { $type: weight ? groupType : type, $value: value(...match) }
  }
  if (groupType === "fontFamily") {
    const names = raw
      .split(",")
      .map(name => name.trim().replace(/^(["'])(.*)\1$/, "$2"))
    if (names.every(Boolean)) return { $type: groupType, $value: names }
  }
}

const group = id => id.slice(0, id.lastIndexOf("."))
// What a primitive named for its value is called: a dot would start a group,
// and an id's word never starts with a minus, so -4 is n4.
const nameOf = number => String(number).replace("-", "n").replace(".", "-")
// A raw number, as a scalar or a measure's value.
const numberOf = value =>
  typeof value === "number" ? value : value?.unit && value.value
// What a primitive of this value is called among `siblings` ([name, value]
// pairs), when each is named for its value times one power of ten
// (font-weight.400 is 400, line-height.150 is 1.5); undefined when they are
// named some other way, or the value is no number. The first in a group sets
// the power, and only a fraction with no unit has a choice (opacity.5 or
// opacity.50): `name` when it is one of them, else the usual one.
function namedFor(value, siblings, name) {
  const number = numberOf(value)
  if (typeof number !== "number") return
  const at = (power, of = number) =>
    nameOf(Number((of * 10 ** power).toPrecision(12)))
  const powers = [0, 1, 2, 3]
  if (!siblings.length) {
    if (value.unit || Number.isInteger(number)) return at(0)
    return powers.some(power => at(power) === name) ? name : at(2)
  }
  const power = powers.find(power =>
    siblings.every(
      ([name, held]) =>
        typeof numberOf(held) === "number" &&
        name === at(power, numberOf(held)),
    ),
  )
  return power === undefined ? undefined : at(power)
}
// A value as a shell needs it typed.
const typed = raw => (/[^\w.-]/.test(raw) ? `'${raw}'` : raw)
const last = id => id.slice(id.lastIndexOf(".") + 1)

// The ids in `all` that share the most leading words with `id`, and how many.
function nearest(all, id) {
  const words = id.split(".")
  const shared = other => {
    const at = other.split(".").findIndex((word, i) => word !== words[i])
    return at === -1 ? words.length : at
  }
  const depth = Math.max(0, ...all.map(shared))
  return { depth, ids: depth ? all.filter(one => shared(one) === depth) : [] }
}

const TIERS = ["primitives", "semantics", "components"]

// Each token in a tree as [id, $type, $value]: a token takes its group's
// $type when it has none.
function* entries(node, type, trail = []) {
  if (!node || typeof node !== "object") return
  const held = node.$type ?? type
  if ("$value" in node) return yield [trail.join("."), held, node.$value]
  for (const [key, child] of Object.entries(node))
    if (!key.startsWith("$")) yield* entries(child, held, [...trail, key])
}

// The token source as the questions a new token asks of it, from the files
// alone: the build after the write judges the result, so a source the build
// refuses now, like a hand-written alias to a primitive not yet added, can
// still take the token that repairs it.
function read() {
  const tokens = new Map()
  for (const file of readdirSync(JSON_DIR, { recursive: true }).sort()) {
    const [tier] = file.split(path.sep)
    if (!TIERS.includes(tier) || !file.endsWith(".json")) continue
    const tree = JSON.parse(readFileSync(path.join(JSON_DIR, file), "utf8"))
    for (const [id, type, value] of entries(tree))
      tokens.set(id, { tier, file, type, value })
  }
  // An alias with no $type is the type of the token it names.
  const typeOf = (id, seen = new Set()) => {
    const token = tokens.get(id)
    if (!token || token.type || seen.has(id)) return token?.type
    const alias = /^\{(.*)\}$/.exec(String(token.value))?.[1]
    return alias && typeOf(alias, seen.add(id))
  }
  for (const [id, token] of tokens) token.type ??= typeOf(id)
  const ids = tier =>
    [...tokens.keys()].filter(id => tokens.get(id).tier === tier)
  return {
    tokens,
    ids,
    tierOf: id => tokens.get(id)?.tier,
    type: id => tokens.get(id)?.type,
    value: id => tokens.get(id)?.value,
    // The id of the token `given` names, or undefined for a raw value.
    target(given) {
      const id = given.replace(/^\{(.*)\}$/, "$1")
      if (tokens.has(id)) return id
      if (!ID.test(id)) return
      const near = nearest(TIERS.flatMap(ids), id).ids
      refuse(
        `no token ${id}${near.length ? `; the nearest are ${near.slice(0, 12).join(", ")}` : ""}`,
      )
    },
  }
}

// A group holds one type: a size never lands among colors.
function sameType(source, given, found, neighbor) {
  const held = neighbor && source.type(neighbor)
  if (neighbor && found !== held)
    refuse(
      `${given} is a ${found}, and ${group(neighbor)} holds a ${held}${EXAMPLE[held] ? `, like ${EXAMPLE[held]}` : ""}`,
    )
}

function primitive(source, id, raw, near) {
  const [neighbor] = near.primitives.ids
  const token = parse(raw, neighbor && source.type(neighbor))
  if (!token)
    refuse(
      `"${raw}" is neither a token's id nor a value like ${Object.values(EXAMPLE).slice(0, 5).join(", ")}`,
    )
  if (near.component)
    refuse(
      `${id} is a component token, which points at a semantic token, never a value`,
    )
  // A primitive is named for its value where its neighbors are (spacing.24),
  // which holds only while they share a unit, and so is the first in a group.
  const siblings = near.primitives.ids
    .filter(one => group(one) === group(id))
    .map(one => [last(one), source.value(one)])
  const named = namedFor(token.$value, siblings, last(id))
  const { unit } = token.$value
  const held = siblings[0]?.[1].unit
  if (named && held && token.$type === source.type(neighbor) && unit !== held)
    refuse(`${group(id)} is in ${held}, and ${raw} is not`)
  // A group both tiers hold (font-weight.400, font-weight.bold), or neither
  // yet: a name that is not its value's is a purpose, so the token is a
  // semantic one. A name that reads as a number is a primitive's, at the
  // wrong power of ten.
  const shared = near.semantics.depth === near.primitives.depth
  const purpose = !/^n?\d+(-\d+)?$/.test(last(id))
  if (
    near.semantics.depth > near.primitives.depth ||
    (shared && named && purpose && last(id) !== named)
  ) {
    // The primitive with this value, from a group its neighbors point into.
    const groups = near.semantics.ids.map(one =>
      group(String(source.value(one)).slice(1, -1)),
    )
    const same = source
      .ids("primitives")
      .find(
        one =>
          groups.includes(group(one)) &&
          isDeepStrictEqual(source.value(one), token.$value),
      )
    // A new subgroup's primitive goes where its neighbors point
    // (font-weight.800 for font-weight.alt.heavy): one beside it would make
    // its group a primitive one, which no semantic token then joins.
    const into = siblings.length || !groups.length ? group(id) : groups[0]
    const name = namedFor(
      token.$value,
      source
        .ids("primitives")
        .filter(one => group(one) === into)
        .map(one => [last(one), source.value(one)]),
    )
    const add = `${commandFor(raw)} ${shared && name ? `${into}.${name}` : "<primitive id>"} ${typed(raw)}`
    refuse(
      `${id} is a semantic token, which points at a primitive, never a value. ${
        same
          ? `${same} is ${raw}: ${COMMAND} ${id} ${same}`
          : `Add the primitive first: ${add}`
      }`,
    )
  }
  sameType(source, raw, token.$type, neighbor)
  if (named && last(id) !== named)
    refuse(
      `a primitive in ${group(id)} is named for its value: ${commandFor(raw)} ${group(id)}.${named} ${typed(raw)}`,
    )
  return token
}

function semantic(source, id, to, dark, near) {
  if (near.component)
    refuse(
      `${id} is a component token, which points at a semantic token; ${to} is a primitive`,
    )
  // A group of primitives that semantic tokens elsewhere point at, like spacing.
  const [neighbor] = near.primitives.ids
  const pointedAt = () =>
    source
      .ids("semantics")
      .some(one => String(source.value(one)).startsWith(`{${group(neighbor)}.`))
  if (
    near.primitives.depth > near.semantics.depth &&
    (near.semantics.depth || pointedAt())
  )
    refuse(
      `${group(neighbor)} holds primitives; a semantic token is named for its purpose, like color.fg.muted`,
    )
  const token = { $type: source.type(to), $value: `{${to}}` }
  sameType(source, to, token.$type, near.semantics.ids[0])
  if (token.$type === "color") {
    const night = dark && source.target(dark)
    if (source.tierOf(night) !== "primitives" || source.type(night) !== "color")
      refuse(
        `a semantic color points at a primitive color for each theme: ${COMMAND} ${id} ${to} <dark color>`,
      )
    token.$extensions = { mode: { light: token.$value, dark: `{${night}}` } }
  }
  // What it becomes for a person who asked for less motion.
  if (token.$type === "duration")
    token.$extensions = { mode: { reduced: "{duration.0}" } }
  return token
}

function component(source, id, to, near) {
  if (source.tierOf(to) === "components")
    refuse(`${to} is a component token, which no other token points at`)
  if (!near.component)
    refuse(
      `${to} is a semantic token, which only a component's own token points at, and there is no components/${id.split(".")[0]}`,
    )
  return { $type: source.type(to), $value: `{${to}}` }
}

export async function addToken(id, value, dark) {
  const config = await draftConfig()
  const source = read()
  if (!ID.test(id))
    refuse(
      `"${id}" is not a token id: use lower case words joined by dots, like inset.lg`,
    )
  const [name] = id.split(".")
  const near = {
    primitives: nearest(source.ids("primitives"), id),
    semantics: nearest(source.ids("semantics"), id),
    component: existsSync(path.join("components", name)),
  }
  const to = source.target(value)
  const tier = !to
    ? "primitives"
    : source.tierOf(to) === "primitives"
      ? "semantics"
      : "components"

  for (const [other, { file }] of source.tokens)
    if (other === id) refuse(`${id} is already in ${JSON_DIR}/${file}`)
    else if (other.startsWith(`${id}.`))
      refuse(`${id} is a group: it holds ${other}`)
  const token = {
    primitives: () => primitive(source, id, value, near),
    semantics: () => semantic(source, id, to, dark, near),
    components: () => component(source, id, to, near),
  }[tier]()
  if (dark && !token.$extensions?.mode.dark)
    refuse("only a semantic color takes a dark value")

  // Its nearest neighbor's file, or for a new group one named for it.
  const home =
    source.tokens.get(near[tier]?.ids[0])?.file ?? `${tier}/${name}.json`
  const file = path.join(JSON_DIR, home)
  const before = existsSync(file) && readFileSync(file, "utf8")
  const tree = before ? JSON.parse(before) : {}
  const keys = id.split(".")
  let node = tree
  for (const key of keys.slice(0, -1)) node = node[key] ??= {}
  node[keys.at(-1)] = token

  mkdirSync(path.dirname(file), { recursive: true })
  try {
    writeFileSync(file, JSON.stringify(tree, null, 2))
    format(file, { encoding: "utf8", stdio: "pipe" })
    await writeTokens(undefined, config)
  } catch (error) {
    if (before) writeFileSync(file, before)
    else rmSync(file)
    throw error
  }
  console.log(`✓ added ${id} to ${file}`)
  if (tier === "primitives")
    return console.log(`  a semantic token points at it: ${COMMAND} <id> ${id}`)
  const { name: property } = (await buildManifest({ config })).find(
    t => t.id === id,
  )
  console.log(
    property
      ? `  a stylesheet uses var(${property})`
      : `  it does not ship on its own: a token that does, like a text style, points at it in ${JSON_DIR}/semantics`,
  )
  if (tier === "components")
    console.log(`  components/${name} must use it, or the gate fails`)
}
