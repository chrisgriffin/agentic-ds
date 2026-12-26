import type { Preview } from "@storybook/react-vite"
import { withThemeByDataAttribute } from "@storybook/addon-themes"

import "../tokens/css/tokens.css"
import "./docs.css"
import { DocsContainer } from "./docs-container"

const preview: Preview = {
  decorators: [
    // The tokens key off [data-theme] on the root (terrazzo.config.mjs); the
    // toolbar toggle sets that attribute and nothing else.
    withThemeByDataAttribute({
      themes: { light: "light", dark: "dark" },
      defaultTheme: "light",
      attributeName: "data-theme",
    }),
  ],
  parameters: {
    docs: { container: DocsContainer },
    options: {
      storySort: { order: ["Tokens", "Design Drift", "Components"] },
    },
  },
}

export default preview
