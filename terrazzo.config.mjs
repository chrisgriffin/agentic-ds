// How the DTCG source becomes CSS. tokens/scripts/build-css.mjs hands Terrazzo
// the merged document and writes what the plugin emits to tokens/css/.
//
//   tokens/css/tokens.css   :root                            every token, light colors
//                           @media prefers-color-scheme      dark colors on a dark machine
//                           [data-theme="dark"]              dark colors, whatever the machine
//                           [data-theme="light"]             light colors, the same way
//                           @media prefers-reduced-motion    every duration at zero
//
// Each theme block sets `color-scheme` too, so scrollbars and form controls
// follow it.
// A semantic token is `--ads-<id>`; a primitive is `--ads-primitive-<id>` only
// so build-css.mjs can find it, inline it and drop it. Primitives never ship.
// The prefix is one constant, in tokens/scripts/source.mjs.
import { RECOMMENDED_CONFIG } from "@terrazzo/parser"
import css from "@terrazzo/plugin-css"

import {
  document,
  idsOfType,
  PREFIX,
  PRIMITIVE_IDS,
  semantics,
} from "./tokens/scripts/source.mjs"

const SEMANTIC_COLORS = Object.keys(semantics.color).map(g => `color.${g}.**`)
const DURATIONS = idsOfType(semantics, "duration", document)
const variableName = token =>
  `--${PREFIX}-${PRIMITIVE_IDS.has(token.id) ? "primitive-" : ""}${token.id.replaceAll(".", "-")}`

/** @type {import("@terrazzo/parser").Config} */
export default {
  outDir: "./tokens/css/",
  lint: {
    rules: {
      ...RECOMMENDED_CONFIG,
      "core/consistent-naming": "error",
      "core/colorspace": ["error", { colorSpace: "srgb" }],
      "core/required-modes": [
        "error",
        {
          matches: [
            { match: SEMANTIC_COLORS, modes: ["light", "dark"] },
            ...DURATIONS.map(id => ({ match: [id], modes: ["reduced"] })),
          ],
        },
      ],
    },
  },
  plugins: [
    css({
      filename: "tokens.css",
      baseSelector: ":root",
      baseScheme: "light",
      variableName,
      modeSelectors: [
        {
          mode: "dark",
          tokens: SEMANTIC_COLORS,
          selectors: [
            "@media (prefers-color-scheme: dark)",
            '[data-theme="dark"]',
          ],
          scheme: "dark",
        },
        {
          mode: "light",
          tokens: SEMANTIC_COLORS,
          selectors: ['[data-theme="light"]'],
          scheme: "light",
        },
        {
          mode: "reduced",
          tokens: DURATIONS,
          selectors: ["@media (prefers-reduced-motion: reduce)"],
        },
      ],
    }),
  ],
}
