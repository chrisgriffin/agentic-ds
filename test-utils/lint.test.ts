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

const STRICT = "scale-unlimited/declaration-strict-value"

// #145 has the sizes, #217 the functions, `em` and the border widths.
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
  "font-size: 1.3em",
  "gap: 0.37em",
  "max-width: 40ch",
  "border-width: 3px",
  "border: 3px solid transparent",
  "border-top: 2px solid transparent",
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
  "animation: 350ms",
  "animation: spin 200ms",
  "animation-delay: 200ms",
])("#145 #217 Stylelint refuses %s", async declaration => {
  expect(await refused(declaration)).toContain(STRICT)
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
  "width: 100%",
  "width: fit-content",
  "height: 100dvh",
  "max-width: none",
  "inset: 0",
  "top: 50%",
  "border-radius: 50%",
  "flex: 1",
  "flex: 1 1 auto",
  `flex: 0 0 ${TOKEN}`,
  "line-height: normal",
  "opacity: 0",
  "opacity: 1",
  "z-index: auto",
  "box-shadow: none",
  `transition: color ${TOKEN} ${TOKEN}`,
  `animation: spin ${TOKEN} ${TOKEN} infinite`,
  "animation: none",
])("Stylelint allows %s", async declaration => {
  expect(await refused(declaration)).toEqual([])
})

const eslint = new ESLint({ cwd: ROOT })
const inline = async (style: string, file = "probe.tsx") => {
  const [result] = await eslint.lintText(
    `export const Probe = ({ style, size, look }) => <i style={${style}}>{size}{look}</i>\n`,
    { filePath: join(ROOT, "components/badge", file) },
  )
  return result.messages
    .filter(m => m.ruleId === "no-restricted-syntax")
    .map(m => m.message)
}

test.each([
  '{ padding: "3px" }',
  "{ padding: 3 }",
  "{ padding: size }",
  "{ padding: `${size}px` }",
  '{ color: "red" }',
  `{ color: "${TOKEN.replace(")", ", red)")}" }`,
  `{ color: "${TOKEN}", margin: "4px" }`,
  '{ "--probe-size": "3px" }',
  "{ ...look }",
  "look",
  "look as CSSProperties",
  '{ "--probe-size": size, padding: "3px" } as CSSProperties',
])("#144 ESLint refuses an inline style of %s", async style => {
  expect(await inline(style)).not.toEqual([])
})

test.each([
  `{ color: "${TOKEN}" }`,
  `{ "--probe-color": "${TOKEN}" } as CSSProperties`,
  // A value only the code knows reaches the stylesheet as a custom property.
  '{ "--probe-progress": `${size}%` } as CSSProperties',
  "style",
  `{ ...style, color: "${TOKEN}" }`,
])("#144 ESLint allows an inline style of %s", async style => {
  expect(await inline(style)).toEqual([])
})

test("#144 a story or a test may lay itself out", async () => {
  expect(await inline('{ width: "300px" }', "probe.stories.tsx")).toEqual([])
  expect(await inline('{ width: "300px" }', "probe.test.tsx")).toEqual([])
})
