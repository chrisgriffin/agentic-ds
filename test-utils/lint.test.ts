// @vitest-environment node
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { ESLint } from "eslint"
import stylelint from "stylelint"
import { expect, test } from "vitest"

/**
 * CLAUDE.md invariant 1, "Token-first styling": a literal where a token belongs
 * fails the gate, in a stylesheet (Stylelint) and in an inline style (ESLint).
 * Each case runs this project's own config, so a property dropped from the list
 * or a value added to the ignored ones fails here.
 */
const ROOT = join(import.meta.dirname, "..")

/** The built custom properties, so no case leans on a token a copy renames. */
const NAMES = readFileSync(join(ROOT, "tokens/css/tokens.css"), "utf8").match(
  /--[\w-]+(?=:)/g,
)
const TOKEN = `var(${NAMES?.[0]})`

const refused = async (declaration: string) => {
  const { results } = await stylelint.lint({
    code: `.a {\n  ${declaration};\n}\n`,
    codeFilename: join(ROOT, "components/probe/probe.module.css"),
    cwd: ROOT,
  })
  return results.flatMap(result => result.warnings.map(w => w.rule))
}

// Every position of a value is read, not just a shorthand's first item.
// The sizes (#145), then the functions, `em` and the border widths (#217).
test.each([
  "color: rgb(255 0 0)",
  "background-color: hsl(0deg 50% 50%)",
  "background: rgb(1 2 3)",
  "border: 1px solid rgb(1 2 3)",
  "color: color-mix(in srgb, red, blue)",
  "padding: calc(3px + 4px)",
  `padding: calc(${TOKEN} + 3px)`,
  "font-size: clamp(1rem, 2vw, 3rem)",
  "width: min(100%, 300px)",
  "color: var(--probe, #f00)",
  "background: linear-gradient(#f00, #00f)",
  "transform: translateY(2px)",
  "z-index: calc(999)",
  "font-weight: 700",
  "line-height: 1.3",
  "font-size: 1.3em",
  "gap: 0.37em",
  "max-width: 40ch",
  "border-width: 3px",
  "border: 3px solid transparent",
  "border-top: 2px solid transparent",
  `border-block: 3px solid ${TOKEN}`,
  "border-inline-end: 1px solid #f00",
  "outline: 5px solid transparent",
  "outline-offset: 7px",
  "margin: -8px",
  "inset: 4px",
  "top: 13px",
  "height: 3rem",
  "width: 12px",
  "min-inline-size: 12px",
  "flex-basis: 200px",
  "flex: 1 1 200px",
  "letter-spacing: 0.05rem",
  "text-indent: 3px",
  "opacity: 0.5",
  "opacity: 50%",
  "z-index: 10",
  "box-shadow: 0 1px 2px red",
  "text-shadow: 0 1px 2px #000",
  "transition: color 200ms",
  `transition: color ${TOKEN} cubic-bezier(0.1, 0, 0, 1)`,
  `transition: color ${TOKEN} ${TOKEN}, opacity 200ms ${TOKEN}`,
  `transition: color ${TOKEN} ${TOKEN}, opacity ${TOKEN} ease-out`,
  "animation: 350ms",
  "animation: spin 200ms",
  "animation-delay: 200ms",
  `transition: color ${TOKEN} ${TOKEN}, opacity ${TOKEN} linear`,
  "transition-timing-function: steps(4)",
  "transition-timing-function: step-start",
  "transition-timing-function: linear",
  `transition: color ${TOKEN} ${TOKEN}, opacity ${TOKEN} linear(0, 0.5, 1)`,
  `animation: spin ${TOKEN} step-end infinite`,
  "animation-timing-function: ease",
  "border-width: medium",
  "border: thin solid transparent",
  `border-top: thick solid ${TOKEN}`,
  "outline: medium solid transparent",
  "outline-width: thin",
])("#145 #217 Stylelint refuses %s", async declaration => {
  expect(await refused(declaration)).not.toEqual([])
})

test.each([
  `color: ${TOKEN}`,
  "color: inherit",
  "border-color: currentcolor",
  "background: transparent",
  "background: none",
  `border: ${TOKEN} solid ${TOKEN}`,
  "border: 0",
  `outline: ${TOKEN} solid ${TOKEN}`,
  "margin: 0 auto",
  `margin: calc(${TOKEN} * -1)`,
  `width: calc(100% - ${TOKEN})`,
  `width: calc(\n    100% - ${TOKEN} -\n    ${TOKEN}\n  )`,
  `width: min(100%, ${TOKEN})`,
  `padding: max(${TOKEN}, env(safe-area-inset-top))`,
  `color: color-mix(in srgb, ${TOKEN}, transparent 20%)`,
  "width: 100%",
  "width: fit-content",
  "height: 100dvh",
  "max-width: none",
  "inset: 0",
  "top: 50%",
  "border-radius: 50%",
  "flex: 1",
  "flex: 1 1 auto",
  "flex: 0 0 50%",
  "grid-template-columns: 1fr auto",
  "transform: rotate(45deg)",
  `flex: 0 0 ${TOKEN}`,
  "line-height: normal",
  "opacity: 0",
  "opacity: 1",
  "z-index: auto",
  "box-shadow: none",
  `box-shadow: 0 0 0 ${TOKEN} ${TOKEN}, 0 0 0 ${TOKEN} ${TOKEN}`,
  "transition-delay: 0s",
  "content: '3px #fff'",
  `transition: color ${TOKEN} ${TOKEN}`,
  `animation: spin ${TOKEN} ${TOKEN} infinite`,
  "animation: none",
  `background: linear-gradient(${TOKEN}, ${TOKEN})`,
  "border-style: solid",
])("Stylelint allows %s", async declaration => {
  expect(await refused(declaration)).toEqual([])
})

const eslint = new ESLint({ cwd: ROOT })
const restricted = async (code: string, file = "probe.tsx") => {
  const [result] = await eslint.lintText(code, {
    filePath: join(ROOT, "components/badge", file),
  })
  return result.messages
    .filter(m => m.ruleId === "no-restricted-syntax")
    .map(m => m.message)
}
const inline = (style: string, file?: string) =>
  restricted(
    `export const Probe = ({ style, size, look }) => <i style={${style}}>{size}{look}</i>\n`,
    file,
  )

test.each([
  '{ padding: "3px" }',
  "{ padding: 3 }",
  "{ padding: size }",
  "{ padding: `${size}px` }",
  '{ color: "red" }',
  `{ color: "${TOKEN.replace(")", ", red)")}" }`,
  `{ color: "${TOKEN}", margin: "4px" }`,
  '{ "--probe-size": "3px" }',
  '{ "--probe-size": "3px" as string }',
  '{ "--probe-size": `3px` }',
  '{ "--probe-size": -3 }',
  '{ "--probe-size": size ? "3px" : "4px" }',
  '{ "--probe-color": size ? "#f00" : "rgb(1 2 3)" }',
  "{ ...look }",
  "look",
  "look as CSSProperties",
  '{ "--probe-size": size, padding: "3px" } as CSSProperties',
  '{ color: "var(--probe-nope)" }',
  '{ "--probe-color": "var(--probe-nope)" }',
  '{ "--probe-color": size ? "red" : "blue" }',
  '{ "--probe-color": size && "red" }',
  '{ "--probe-border": `${size}px solid red` }',
  '{ "--probe-border": `solid ${size}px` }',
  '{ "--probe-color": `${size}red` }',
  `{ "--probe-color": size ? "${TOKEN}" : "red" }`,
  // A raw string is refused in every form that can reach the value.
  '{ "--probe-border": size + "px solid red" }',
  '{ "--probe-border": "red" + size }',
  '{ "--probe-border": size + "px" + " solid red" }',
  '{ "--probe-color": "red".trim() }',
  '{ "--probe-color": String("red") }',
  '{ "--probe-color": `${"red"}` }',
  '{ "--probe-color": ["red"][0] }',
  '{ "--probe-color": size.toString().concat(" solid red") }',
  '{ "--probe-color": "red"[0] }',
])("#144 ESLint refuses an inline style of %s", async style => {
  expect(await inline(style)).not.toEqual([])
})

test.each([
  `{ color: "${TOKEN}" }`,
  `{ "--probe-color": "${TOKEN}" } as CSSProperties`,
  // A value only the code knows reaches the stylesheet as a custom property.
  '{ "--probe-progress": `${size * 100}%` } as CSSProperties',
  "style",
  `{ ...style, color: "${TOKEN}" }`,
  `{ "--probe-color": size ? "${TOKEN}" : "${TOKEN}" }`,
  '{ "--probe-inset": `${size}px ${size * 2}px` }',
  '{ "--probe-ratio": look === "wide" ? size * 2 : size }',
  '{ "--probe-label": String(size) }',
  '{ "--probe-size": size + "px" }',
  '{ "--probe-ratio": look !== "wide" ? size : size * 2 }',
  '{ "--probe-size": `${look === "wide" ? size * 2 : size}px` }',
  '{ "--probe-size": look["wide"] }',
])("#144 ESLint allows an inline style of %s", async style => {
  expect(await inline(style)).toEqual([])
})

test.each([
  'export function Probe() { const style = { padding: "3px" }; return <i style={style} /> }',
  'export const Probe = ({ style = { padding: "3px" } }) => <i style={style} />',
  'const BASE = { padding: "3px" }\nexport const Probe = ({ style = BASE }) => <i style={style} />',
  'export const Probe = ({ style }) => { style = { padding: "3px" }; return <i style={style} /> }',
  'export const Probe = () => <i {...{ style: { padding: "3px" } }} />',
  'const props = { "style": { padding: "3px" } }\nexport const Probe = () => <i {...props} />',
  'export const Probe = () => createElement("i", { style: { padding: "3px" } })',
])(
  "#144 a `style` built in the component is not the caller's: %s",
  async code => {
    expect(await restricted(code)).not.toEqual([])
  },
)

test("#144 the caller's `style` may be handed on", async () => {
  expect(
    await restricted(
      "export const Probe = ({ style, ...rest }) => <i {...rest} {...{ style }} />",
    ),
  ).toEqual([])
})

test("#144 a story or a test may lay itself out", async () => {
  expect(await inline('{ width: "300px" }', "probe.stories.tsx")).toEqual([])
  expect(await inline('{ width: "300px" }', "probe.test.tsx")).toEqual([])
})
