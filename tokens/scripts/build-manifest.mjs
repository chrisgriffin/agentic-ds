// The resolved-value token manifest, computed in memory whenever it is
// imported. The CSS is a var() chain; the Storybook token pages need literal
// values per theme, so this formats each token through Terrazzo's own CSS
// formatter with the aliases already followed by its parser. A component
// token (#120) has no modes of its own (an alias does not carry its target's),
// so it takes the resolved values of the semantic token it aliases.
// Shape: { semantic[], themes{light,dark}, primitivePalette[] }.
import { defineConfig, Logger, parse } from "@terrazzo/parser"
import { transformCSSValue } from "@terrazzo/token-tools/css"

import userConfig from "../../terrazzo.config.mjs"
import * as source from "./source.mjs"

const { PREFIX } = source
const cwd = new URL("../../", import.meta.url)

const varName = id => `--${PREFIX}-${id.replaceAll(".", "-")}`

/** The manifest of a loaded source: `loadSource()`'s result. */
export async function buildManifest({
  document,
  PRIMITIVE_IDS,
  COMPONENT_IDS,
}) {
  const logger = new Logger()
  const config = defineConfig(userConfig, { cwd, logger })
  const { tokens } = await parse(
    [
      {
        filename: new URL("tokens/json/tokens.json", cwd),
        src: JSON.stringify(document),
      },
    ],
    { config, logger },
  )

  // One token's value for a mode, as a literal: the parsed set already followed
  // every alias, so the alias fields are cleared and the formatter emits the
  // value instead of a var() chain.
  const resolve = (token, mode = ".") =>
    String(
      transformCSSValue(
        {
          ...token,
          $value: token.mode[mode].$value,
          aliasOf: undefined,
          aliasChain: undefined,
          partialAliasOf: undefined,
          mode: {},
        },
        { tokensSet: tokens, permutation: {} },
      ),
    )

  const manifest = {
    semantic: [],
    themes: { light: {}, dark: {} },
    primitivePalette: [],
  }
  const components = []
  for (const token of Object.values(tokens)) {
    if (COMPONENT_IDS.has(token.id)) {
      components.push(token)
      continue
    }
    if (PRIMITIVE_IDS.has(token.id)) {
      if (token.$type === "color") {
        const [, family, ...step] = token.id.split(".")
        manifest.primitivePalette.push({
          path: token.id,
          family,
          step: step.join(".") || family,
          value: resolve(token),
        })
      }
      continue
    }
    if (token.$type === "color") {
      for (const theme of Object.keys(manifest.themes))
        manifest.themes[theme][varName(token.id)] = resolve(
          token,
          token.mode[theme] ? theme : ".",
        )
      continue
    }
    manifest.semantic.push({
      name: varName(token.id),
      category: token.id.split(".")[0],
      type: token.$type,
      value: resolve(token),
    })
  }
  // After the loop, so every semantic token a component token names is in;
  // `aliasChain[0]` is the token it aliases directly, `aliasOf` the last one.
  for (const token of components) {
    const target = varName(token.aliasChain[0])
    if (token.$type === "color") {
      for (const theme of Object.values(manifest.themes))
        theme[varName(token.id)] = theme[target]
      continue
    }
    const semantic = manifest.semantic.find(t => t.name === target)
    manifest.semantic.push({
      ...semantic,
      name: varName(token.id),
      category: token.id.split(".")[0],
    })
  }

  return manifest
}

export default await buildManifest(source)
