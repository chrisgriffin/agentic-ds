import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const NAME = "design-delta"

/**
 * The installed design-delta's command, found as Node finds a package from the
 * system's folder, since a workspace installs it in a folder above. Never npx,
 * which downloads one when none is installed (#249, #255).
 */
export function designDelta(system = process.cwd()) {
  const { resolve } = createRequire(path.join(system, "package.json"))
  try {
    const entry = resolve(NAME)
    let dir = entry
    while (dir !== path.dirname(dir)) {
      dir = path.dirname(dir)
      const file = path.join(dir, "package.json")
      if (!existsSync(file)) continue
      const { name, bin } = JSON.parse(readFileSync(file, "utf8"))
      if (name === NAME)
        return path.join(dir, typeof bin === "string" ? bin : bin[NAME])
    }
    throw new Error(`no package.json above ${entry} is named ${NAME}`)
  } catch (cause) {
    const installed = resolve
      .paths(NAME)
      .some(folder => existsSync(path.join(folder, NAME)))
    throw new Error(
      installed
        ? `the installed ${NAME} cannot run: ${cause.message.split("\n")[0]}`
        : `${NAME} is not installed: run \`npm install\``,
      { cause },
    )
  }
}
