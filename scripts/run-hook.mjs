// `node scripts/run-hook.mjs <hook>`: the edit hook design-delta generates,
// with the installed design-delta. The hook starts it through npx, which
// downloads one when none is installed, and an edit to the hook does not last
// (#255). So the npx in hook-bin/, which runs the installed one, comes first.
// chrisgriffin/design-delta#317 fixes the hook; settings.json can then run it.
import { spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { designDelta } from "./design-delta.mjs"

const run = () => {
  let command
  try {
    command = designDelta()
  } catch (error) {
    console.error(`This edit was not checked. ${error.message}`)
    return 2
  }
  const bin = fileURLToPath(new URL("hook-bin", import.meta.url))
  const { status } = spawnSync(process.execPath, process.argv.slice(2), {
    stdio: "inherit",
    env: {
      ...process.env,
      PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      DESIGN_DELTA_NODE: process.execPath,
      DESIGN_DELTA_COMMAND: command,
    },
  })
  // Only 2 stops the agent, so a hook that crashed is a 2 as well.
  return status === 0 ? 0 : 2
}

process.exitCode = run()
