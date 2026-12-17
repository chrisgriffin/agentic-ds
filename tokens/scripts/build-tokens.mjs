// The token build as a function: the same parse() → build() the Terrazzo CLI
// runs, over a merged token document, then every `var(--ads-primitive-*)` is
// inlined with its value and the primitive declarations are dropped, so
// primitives never ship. A component token (#120) is left as Terrazzo writes
// an alias, a var() of the semantic token it names, so it follows the theme.
// Returns the files to write; build-css.mjs writes them, and a test can build
// a fixture source without touching tokens/css/.
import { build, defineConfig, Logger, parse } from "@terrazzo/parser"

import userConfig from "../../terrazzo.config.mjs"
import { inlinePrimitives } from "./inline-primitives.mjs"

const cwd = new URL("../../", import.meta.url)

/** @returns {Promise<{ filename: string, contents: string, count: number }[]>} */
export async function buildTokensCSS(document) {
  const logger = new Logger()
  const config = defineConfig(userConfig, { cwd, logger })
  const { tokens, sources } = await parse(
    [
      {
        filename: new URL("tokens/json/tokens.json", cwd),
        src: JSON.stringify(document),
      },
    ],
    { config, logger },
  )
  const result = await build(tokens, { sources, config, logger })
  const count = Object.keys(tokens).length
  return result.outputFiles.map(({ filename, contents }) => ({
    filename: new URL(filename, config.outDir),
    contents: inlinePrimitives(String(contents)),
    count,
  }))
}
