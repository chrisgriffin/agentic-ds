// The gate's check on the component tier (#120): a component token exists
// only for its component, so one that no component stylesheet uses is an
// error. Primitive and semantic tokens are not checked here; the design-delta
// audit reports those.
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { PREFIX } from "./source.mjs"

const COMPONENTS_DIR = fileURLToPath(
  new URL("../../components/", import.meta.url),
)

/** Every `components/**\/*.css` stylesheet, concatenated. */
export function componentStylesheets(dir = COMPONENTS_DIR) {
  return readdirSync(dir, { recursive: true })
    .filter(f => f.endsWith(".css"))
    .sort()
    .map(f => readFileSync(path.join(dir, f), "utf8"))
    .join("\n")
}

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * The ids in `ids` whose `var(--<prefix>-<id>)` appears nowhere in `css`
 * outside a comment, sorted.
 */
export function unusedComponentTokens(ids, css) {
  const code = css.replace(/\/\*[\s\S]*?\*\//g, "")
  return [...ids]
    .filter(id => {
      const name = escape(`--${PREFIX}-${id.replaceAll(".", "-")}`)
      return !new RegExp(`var\\(\\s*${name}\\s*[,)]`).test(code)
    })
    .sort()
}
