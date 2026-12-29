// `node scripts/run-hook.mjs <hook>`: the edit hook design-delta generates,
// with the installed design-delta. The hook starts it through npx, which
// downloads one when none is installed, and an edit to the hook does not last
// (#255). So an npx that runs the installed one comes first on its PATH.
// chrisgriffin/design-delta#317 fixes the hook; settings.json can then run it.
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { designDelta } from "./design-delta.mjs"

const [hook] = process.argv.slice(2)

function run() {
  let command
  try {
    command = designDelta()
  } catch (error) {
    console.error(`This edit was not checked. ${error.message}`)
    return 2
  }
  const bin = mkdtempSync(path.join(tmpdir(), "design-delta-"))
  try {
    // Its first argument is the package's name.
    writeFileSync(
      path.join(bin, "npx"),
      '#!/bin/sh\nshift\nexec "$HOOK_NODE" "$HOOK_COMMAND" "$@"\n',
      { mode: 0o755 },
    )
    const { status } = spawnSync(process.execPath, [hook], {
      stdio: "inherit",
      env: {
        ...process.env,
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        HOOK_NODE: process.execPath,
        HOOK_COMMAND: command,
      },
    })
    // Only 2 stops the agent, so a hook that crashed is a 2 as well.
    return status === 0 ? 0 : 2
  } finally {
    rmSync(bin, { recursive: true })
  }
}

process.exitCode = run()
