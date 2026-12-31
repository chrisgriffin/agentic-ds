import assert from "node:assert/strict"
import { readdirSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { installed } from "./test-system.mjs"

// Code Connect asks for glob 14, and the override in package.json gives it 15
// (#276). glob 11 once made its file discovery match nothing (#43), so this
// holds it to finding every component's .figma.tsx with the glob installed.
const repo = fileURLToPath(new URL("..", import.meta.url))
const require = createRequire(import.meta.url)

test("#276 Code Connect finds every component's .figma.tsx with the installed glob", async () => {
  const project = require(
    installed("@figma/code-connect/dist/connect/project.js"),
  )
  const { files } = await project.getProjectInfoFromConfig(repo, {
    parser: "react",
  })
  const components = readdirSync(path.join(repo, "components"), {
    withFileTypes: true,
  }).filter(entry => entry.isDirectory())
  assert.ok(components.length > 0)
  for (const { name } of components) {
    const file = path.join(repo, "components", name, `${name}.figma.tsx`)
    assert.ok(files.includes(file), `Code Connect does not find ${file}`)
  }
})
