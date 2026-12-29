// Git as the cli/ tests drive it: in a folder under a fixed identity, and a
// stand-in git on PATH. Tests only; init removes cli/ from a created system.
import { spawnSync } from "node:child_process"
import { chmodSync, mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

// git in `cwd`, committing as a fixed author so the machine has no say.
export const gitIn = (cwd, ...args) =>
  spawnSync(
    "git",
    ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@t", ...args],
    { encoding: "utf8" },
  )

// A git in `dir`/bin that runs `script` (sh, with "$@" the arguments and $real
// the real git) before handing everything to the real one. Returns the env
// that puts it first on PATH.
export const wrappedGit = (dir, script) => {
  const real = spawnSync("sh", ["-c", "command -v git"], {
    encoding: "utf8",
  }).stdout.trim()
  const bin = path.join(dir, "bin")
  mkdirSync(bin)
  writeFileSync(
    path.join(bin, "git"),
    `#!/bin/sh\nreal="${real}"\n${script}\nexec "$real" "$@"\n`,
  )
  chmodSync(path.join(bin, "git"), 0o755)
  return { PATH: `${bin}${path.delimiter}${process.env.PATH}` }
}
