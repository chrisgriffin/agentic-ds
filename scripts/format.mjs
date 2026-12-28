import { execFileSync } from "node:child_process"
import { createRequire } from "node:module"
import path from "node:path"

/**
 * Prettier over what a command wrote. Found as Node finds a package from the
 * system's folder, since a workspace installs it in a folder above, and run
 * directly: npx takes a second to find it (#242).
 */
export function format(at, options) {
  const { resolve } = createRequire(path.resolve("package.json"))
  const prettier = resolve("prettier/bin/prettier.cjs")
  execFileSync(process.execPath, [prettier, "--write", at], options)
}
