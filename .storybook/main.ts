import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"

import type { StorybookConfig } from "@storybook/react-vite"

import { liveTokens } from "../tokens/scripts/live-tokens.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

// The installed design-delta's command, found as Node finds a package from the
// system's folder, since a workspace installs it in a folder above. Never npx,
// which downloads one when none is installed (#249).
const designDelta = () => {
  let entry
  try {
    entry = createRequire(path.join(root, "package.json")).resolve(
      "design-delta",
    )
  } catch (cause) {
    throw new Error("design-delta is not installed: run `npm install`", {
      cause,
    })
  }
  const pkg = path.resolve(entry, "../..")
  const { bin } = JSON.parse(
    readFileSync(path.join(pkg, "package.json"), "utf8"),
  )
  return path.join(pkg, bin["design-delta"])
}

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
      __DRIFT_AUDIT__: execFileSync(
        process.execPath,
        [designDelta(), "audit", "--json"],
        { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
      ),
    },
  }),
}

export default config
