// Builds tokens/css/tokens.css from the token source with buildTokensCSS
// (build-tokens.mjs): Terrazzo over the merged document, primitives inlined
// and dropped, so only semantic and component tokens ship.
import { mkdirSync, writeFileSync } from "node:fs"

import { buildTokensCSS } from "./build-tokens.mjs"
import { document } from "./source.mjs"

const files = await buildTokensCSS(document)
for (const { filename, contents } of files) {
  mkdirSync(new URL(".", filename), { recursive: true })
  writeFileSync(filename, contents)
}
console.log(`✔︎ Built ${files[0]?.count ?? 0} tokens into tokens/css/`)
