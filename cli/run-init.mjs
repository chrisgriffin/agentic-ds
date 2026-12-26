import { spawnSync } from "node:child_process"

// This checkout's scripts/init.mjs, run on root, a temp copy, with args, in a
// child process: c8 counts only files under this checkout (.c8rc.json), and
// init exits the process it runs in. The tests run it this way, never the
// copy's own script, so coverage sees every line they reach (#177).
const INIT = new URL("../scripts/init.mjs", import.meta.url).href

export const runInit = (root, args, options) =>
  spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import(${JSON.stringify(INIT)}).then(m => m.init(${JSON.stringify(root)}, ${JSON.stringify(args)}))`,
    ],
    { cwd: root, encoding: "utf8", ...options },
  )
