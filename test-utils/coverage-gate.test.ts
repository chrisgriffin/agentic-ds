// @vitest-environment node

import { readdirSync, readFileSync, statSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test } from "vitest"

import config from "../vite.config.ts"

/**
 * Holds the 100% coverage bar (#177). `npm test` runs `node --test` under c8,
 * configured by `.c8rc.json`, then Vitest, configured by `vite.config.ts`; these
 * cases fail if either half stops collecting coverage, lowers its bar, lets a
 * module escape the count by never being imported, or if an ignore comment
 * hides code from it.
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const read = (file: string) => readFileSync(join(ROOT, file), "utf8")
const ALL = { statements: 100, branches: 100, functions: 100, lines: 100 }

const walk = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap(name => {
    const rel = `${dir}/${name}`
    return statSync(join(ROOT, rel)).isDirectory() ? walk(rel) : [rel]
  })

test("npm test runs node --test under c8, then Vitest", () => {
  const { scripts } = JSON.parse(read("package.json")) as {
    scripts: { test: string }
  }
  expect(scripts.test).toMatch(/^c8 node --test .* && vitest run$/)
})

test("c8 fails node --test below 100%, counting every module imported or not", () => {
  const c8 = JSON.parse(read(".c8rc.json")) as Record<string, unknown>
  expect(c8).toMatchObject({ all: true, "check-coverage": true, ...ALL })
  // A system made by init runs no cli/ tests, so it leaves cli/ and the init
  // script out of the count; the template counts them.
  const { scripts } = JSON.parse(read("package.json")) as {
    scripts: { test: string }
  }
  const template = scripts.test.includes("cli/*.test.mjs")
  expect(c8.include).toEqual([
    ...(template ? ["cli/**/*.mjs"] : []),
    "scripts/**/*.mjs",
    "tokens/scripts/**/*.mjs",
  ])
  expect(c8.exclude).toEqual([
    "**/*.test.mjs",
    ...(template ? [] : ["scripts/init.mjs"]),
  ])
})

test("Vitest fails below 100%, counting every component and helper imported or not", () => {
  const coverage = config.test?.coverage as Record<string, unknown>
  expect(coverage).toMatchObject({
    enabled: true,
    provider: "v8",
    thresholds: ALL,
  })
  expect(coverage.include).toEqual([
    "components/**/*.{ts,tsx}",
    "test-utils/**/*.ts",
  ])
  expect(coverage.exclude).toEqual([
    "**/*.test.*",
    "**/*.stories.tsx",
    "**/*.figma.tsx",
  ])
})

test("no source, script or test hides code with an ignore comment", () => {
  // A system made by init has no cli/ folder; the template walks it too.
  const { scripts } = JSON.parse(read("package.json")) as {
    scripts: { test: string }
  }
  const template = scripts.test.includes("cli/*.test.mjs")
  const offenders = [
    ...(template ? ["cli"] : []),
    "scripts",
    "tokens/scripts",
    "components",
    "test-utils",
  ]
    .flatMap(walk)
    .filter(file => /\.(m?js|tsx?)$/.test(file))
    .filter(file =>
      /(istanbul|c8|v8|node:coverage)\s+(ignore|disable)/.test(read(file)),
    )
  expect(offenders).toEqual([])
})
