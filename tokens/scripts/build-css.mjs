// `npm run build:tokens`: tokens/css/tokens.css from the token source. Terrazzo
// over the merged document, primitives inlined and dropped, so only semantic and
// component tokens ship (build-tokens.mjs).
import { writeTokensCSS } from "./build-tokens.mjs"
import { document } from "./source.mjs"

console.log(`✔︎ Built ${await writeTokensCSS(document)} tokens into tokens/css/`)
