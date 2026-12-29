import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import path from "node:path"

/**
 * A package's file, found as Node finds a package from the system's folder,
 * since a workspace installs it in a folder above (#242, #249).
 */
export const packageFile = file =>
  createRequire(path.resolve("package.json")).resolve(file)

/**
 * Prettier over what a command wrote, run directly: npx takes a second to find
 * it (#242).
 */
export const format = (at, options) =>
  execFileSync(
    process.execPath,
    [packageFile("prettier/bin/prettier.cjs"), "--write", at],
    options,
  )
