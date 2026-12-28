import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

import type { StorybookConfig } from "@storybook/react-vite"

import { liveTokens } from "../tokens/scripts/live-tokens.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  core: { disableTelemetry: true },
  stories: ["./pages/**/*.stories.tsx", "../components/**/*.stories.tsx"],
  addons: [
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
    "@storybook/addon-themes",
  ],
  // The tokens, built as Storybook starts and on each edit to their source, and
  // the engine's own audit, run once per start and inlined for the Design Drift
  // page: the same verdict CI gates on, never a second comparison.
  viteFinal: config => ({
    ...config,
    plugins: [...(config.plugins ?? []), liveTokens()],
    define: {
      ...config.define,
      // npx finds it in a folder above, where a workspace installs it (#249).
      __DRIFT_AUDIT__: execFileSync(
        "npx",
        ["design-delta", "audit", "--json"],
        { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
      ),
    },
  }),
}

export default config
