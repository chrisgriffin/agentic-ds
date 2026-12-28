// The Vite plugin that keeps Storybook on the token source (#242): it builds
// tokens/css/ and the manifest before anything reads them, and again on each
// edit under tokens/json/ while Storybook runs. Vite sends the new stylesheet
// to the page on its own; the manifest is a module, `virtual:token-manifest`,
// that this reloads.
import path from "node:path"

import { buildManifest } from "./build-manifest.mjs"
import { writeTokensCSS } from "./build-tokens.mjs"
import { JSON_DIR, loadSource } from "./source.mjs"

const MODULE = "virtual:token-manifest"
const RESOLVED = `\0${MODULE}`

export function liveTokens({
  jsonDir = JSON_DIR,
  write = writeTokensCSS,
} = {}) {
  let manifest
  const build = async () => {
    const source = loadSource(jsonDir)
    const built = await buildManifest(source)
    await write(source.document)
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
