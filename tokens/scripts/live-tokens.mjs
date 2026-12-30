// The Vite plugin that keeps Storybook on the token source (#242): it builds
// tokens/css/ and the manifest before anything reads them, and again on each
// edit under tokens/json/ while Storybook runs. Vite sends the new stylesheet
// to the page on its own; the manifest is a module, `virtual:token-manifest`,
// that this reloads.
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

import { buildCss, buildManifest } from "@chrisgriffinio/token-forge"

const MODULE = "virtual:token-manifest"
const RESOLVED = `\0${MODULE}`

/** What `npm run build:tokens` writes, for code that builds as it runs. */
export async function writeTokens(cwd = process.cwd()) {
  const css = await buildCss({ cwd })
  const file = path.join(cwd, "tokens/css/tokens.css")
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, css)
}

export function liveTokens(cwd) {
  const jsonDir = path.join(cwd, "tokens/json")
  let manifest
  const build = async () => {
    const built = await buildManifest({ cwd })
    await writeTokens(cwd)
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
