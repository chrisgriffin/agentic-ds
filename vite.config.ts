import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["components/**/*.test.tsx", "test-utils/**/*.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
    css: { modules: { classNameStrategy: "non-scoped" } },
    // The 100% bar (#177): every component and gate helper counts, imported by
    // a test or not; stories, Code Connect files and tests themselves do not.
    coverage: {
      enabled: true,
      provider: "v8",
      include: ["components/**/*.{ts,tsx}", "test-utils/**/*.ts"],
      exclude: ["**/*.test.*", "**/*.stories.tsx", "**/*.figma.tsx"],
      reporter: ["text-summary", "json-summary"],
      reportsDirectory: "coverage/vitest",
      thresholds: {
        statements: 100,
        branches: 100,
        functions: 100,
        lines: 100,
      },
    },
  },
})
