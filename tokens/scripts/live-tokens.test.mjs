// Storybook follows the token source (#242): the plugin on a Vite server, over
// a copy of this repo's source, with the built CSS kept in memory.
import assert from "node:assert/strict"
import {
  cpSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"

import { createServer } from "vite"

import { buildTokensCSS } from "./build-tokens.mjs"
import { liveTokens } from "./live-tokens.mjs"
import { JSON_DIR, PREFIX, PRIMITIVE_IDS } from "./source.mjs"

async function serve(t) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "live-tokens-")))
  const jsonDir = path.join(root, "json")
  cpSync(JSON_DIR, jsonDir, { recursive: true })
  // A token file of the test's own, so no value this system chose is leant on.
  const file = path.join(jsonDir, "semantics/probe.json")
  writeFileSync(file, "{}")
  const css = []
  const errors = []
  const server = await createServer({
    root,
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [
      liveTokens({
        jsonDir,
        write: async document =>
          css.push((await buildTokensCSS(document))[0].contents),
      }),
    ],
  })
  server.config.logger.error = message => errors.push(message)
  t.after(async () => {
    await server.close()
    rmSync(root, { recursive: true, force: true })
  })
  await server.pluginContainer.buildStart({})
  const manifest = async () =>
    (await server.ssrLoadModule("virtual:token-manifest")).default
  // Saves the file until `seen`: again each half second, since a save the
  // watcher was still starting for is not an event.
  const edit = async (text, seen) => {
    for (let i = 0; i < 200 && !(await seen()); i++) {
      if (i % 10 === 0) writeFileSync(file, text)
      await sleep(50)
    }
    assert.ok(await seen(), "nothing changed in ten seconds")
  }
  const load = id => server.pluginContainer.load(id)
  return { css, errors, load, manifest, edit }
}

const NAME = `--${PREFIX}-probe-size`
const [SIZE] = [...PRIMITIVE_IDS].filter(id => id.startsWith("spacing."))
const probe = id =>
  JSON.stringify({
    probe: { size: { $type: "dimension", $value: `{${id}}` } },
  })
const probed = ({ semantic }) => semantic.some(({ name }) => name === NAME)

test("#242 an edit to the token source reaches the stylesheet and the manifest", async t => {
  const { css, load, manifest, edit } = await serve(t)
  // Any other module is left to Vite.
  assert.equal(await load("\0virtual:other"), null)
  // Built before anything read it.
  assert.equal(css.length, 1)
  assert.equal(probed(await manifest()), false)
  await edit(probe(SIZE), async () => probed(await manifest()))
  assert.ok(css.at(-1).includes(`${NAME}: `))
})

test("#242 a token file the build refuses is named, and the last tokens stay", async t => {
  const { css, errors, manifest, edit } = await serve(t)
  const last = () => errors.at(-1) ?? ""
  await edit("{", () => last().includes("semantics/probe.json does not parse"))
  assert.match(last(), /^tokens: not rebuilt\. /)
  await edit(probe("spacing.none"), () => last().includes("spacing.none"))
  assert.equal(css.length, 1)
  // The next good edit builds, whether or not a page has read the manifest.
  await edit(probe(SIZE), () => css.length > 1)
  assert.ok(probed(await manifest()))
})
