// The Vite plugin that keeps Storybook on the token source (#242): it builds
// tokens/css/ and the manifest before anything reads them, and again on each
// edit under tokens/json/ while Storybook runs. Vite sends the new stylesheet
// to the page on its own; the manifest is a module, `virtual:token-manifest`,
// that this reloads.
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { buildCss, buildManifest } from "@chrisgriffinio/token-forge"

const MODULE = "virtual:token-manifest"
const RESOLVED = `\0${MODULE}`

/**
 * The token config with no contrast pairs, for what shows or changes a token: a
 * pair that fails is fixed with these. `build:tokens` and the gate judge them.
 */
export async function draftConfig(cwd = process.cwd()) {
  const file = pathToFileURL(path.join(cwd, "tokens.config.mjs"))
  return { ...(await import(file)).default, contrast: [] }
}

/**
 * What `npm run build:tokens` writes, for code that builds as it runs. `config`
 * is the project's own when left out.
 */
export async function writeTokens(cwd = process.cwd(), config) {
  const css = await buildCss({ cwd, config })
  const file = path.join(cwd, "tokens/css/tokens.css")
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, css)
}

export function liveTokens(cwd) {
  const jsonDir = path.join(cwd, "tokens/json")
  let manifest
  const build = async () => {
    const config = await draftConfig(cwd)
    const built = await buildManifest({ cwd, config })
    await writeTokens(cwd, config)
    manifest = built
  }
  return {
    name: "live-tokens",
    buildStart: build,
    resolveId: id => (id === MODULE ? RESOLVED : undefined),
    load: id =>
      id === RESOLVED
        ? `export default ${JSON.stringify(manifest)}`
        : undefined,
    configureServer(server) {
      server.watcher.add(jsonDir)
      let last = Promise.resolve()
      const rebuild = async () => {
        try {
          await build()
          const loaded = server.moduleGraph.getModuleById(RESOLVED)
          if (loaded) await server.reloadModule(loaded)
        } catch (error) {
          // The page keeps the last tokens that built.
          server.config.logger.error(`tokens: not rebuilt. ${error.message}`)
        }
      }
      server.watcher.on("all", (_, file) => {
        if (file.startsWith(path.join(jsonDir, "/")) && file.endsWith(".json"))
          last = last.then(rebuild)
      })
    },
  }
}
