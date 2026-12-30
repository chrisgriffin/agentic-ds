// Storybook follows the token source (#242): the plugin on a Vite server, over
// a copy of this repo's source.
import assert from "node:assert/strict"
import { realpathSync } from "node:fs"
import { test } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"

import { buildManifest } from "@chrisgriffinio/token-forge"
import { createServer } from "vite"

import { failContrast, system } from "../../scripts/test-system.mjs"
import { liveTokens } from "./live-tokens.mjs"

const CSS = "tokens/css/tokens.css"
const PROBE = "tokens/json/semantics/probe.json"

async function serve(t, change = () => {}) {
  const copy = system(t, ["tokens/json", "tokens.config.mjs"])
  change(copy)
  // A token file of the test's own, so no value this system chose is leant on.
  copy.write(PROBE, "{}")
  const errors = []
  const root = realpathSync(copy.dir)
  const server = await createServer({
    root,
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    plugins: [liveTokens(root)],
  })
  server.config.logger.error = message => errors.push(message)
  t.after(() => server.close())
  await server.pluginContainer.buildStart({})
  const manifest = async () =>
    (await server.ssrLoadModule("virtual:token-manifest")).default
  // Saves the file until `seen`: again each half second, since a save the
  // watcher was still starting for is not an event.
  const edit = async (text, seen) => {
    for (let i = 0; i < 200 && !(await seen()); i++) {
      if (i % 10 === 0) copy.write(PROBE, text)
      await sleep(50)
    }
    assert.ok(await seen(), "nothing changed in ten seconds")
  }
  const load = id => server.pluginContainer.load(id)
  return { css: () => copy.read(CSS), errors, load, manifest, edit }
}

const tokens = await buildManifest()
const { id: SIZE } = tokens.find(({ id }) => id.startsWith("spacing."))
const NAME = "--ads-probe-size"
const probe = id =>
  JSON.stringify({
    probe: { size: { $type: "dimension", $value: `{${id}}` } },
  })
const probed = manifest => manifest.some(({ name }) => name === NAME)

test("#242 an edit to the token source reaches the stylesheet and the manifest", async t => {
  const { css, load, manifest, edit } = await serve(t)
  // Any other module is left to Vite.
  assert.equal(await load("\0virtual:other"), null)
  // Built before anything read it.
  assert.match(css(), /^:root \{/m)
  assert.equal(probed(await manifest()), false)
  await edit(probe(SIZE), async () => probed(await manifest()))
  assert.ok(css().includes(`${NAME}: `))
})

test("#242 a token file the build refuses is named, and the last tokens stay", async t => {
  const { css, errors, manifest, edit } = await serve(t)
  const built = css()
  const last = () => errors.at(-1) ?? ""
  await edit("{", () => last().includes("probe.json is not valid JSON"))
  assert.match(last(), /^tokens: not rebuilt\. /)
  await edit(probe("spacing.none"), () => last().includes("spacing.none"))
  assert.equal(css(), built)
  // The next good edit builds, whether or not a page has read the manifest.
  await edit(probe(SIZE), () => css() !== built)
  assert.ok(probed(await manifest()))
})

test("#266 Storybook starts while a contrast pair fails, to show the colors being fixed", async t => {
  const { css, manifest } = await serve(t, failContrast)
  assert.match(css(), /^:root \{/m)
  assert.ok((await manifest()).length > 0)
})
