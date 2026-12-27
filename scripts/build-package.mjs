#!/usr/bin/env node
// `npm run build:package`: dist/, what another project installs. One module
// that exports every component, read from components/ rather than listed, its
// types beside it, and one stylesheet: the tokens, then the components' own.
// A system's package.json runs it before npm packs or installs it (#152).
import { execFileSync } from "node:child_process"
import {
  copyFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"

import react from "@vitejs/plugin-react"
import ts from "typescript"
import { build } from "vite"

const OUT = "dist"
const TYPES = path.join(OUT, "types")
const node = (...args) =>
  execFileSync(process.execPath, args, { stdio: "inherit" })

const names = readdirSync("components")
  .filter(name => existsSync(path.join("components", name, "index.ts")))
  .sort()
const exportAll = to =>
  names.map(name => `export * from "${to(name)}"\n`).join("")

rmSync(OUT, { recursive: true, force: true })
node("tokens/scripts/build-css.mjs")

// The types, first: they show which names each component exports.
node(
  "node_modules/typescript/bin/tsc",
  ...["--project", "tsconfig.package.json", "--outDir", TYPES],
)
// tsc keeps `./badge` as written; a project on Node's own module resolution
// finds a type only by its full file name.
for (const file of readdirSync(TYPES, { recursive: true })) {
  const at = path.join(TYPES, file)
  if (!at.endsWith(".d.ts")) continue
  const full = to =>
    existsSync(path.join(path.dirname(at), `${to}.d.ts`))
      ? `${to}.js`
      : `${to}/index.js`
  writeFileSync(
    at,
    readFileSync(at, "utf8").replace(
      /(from |import\()"(\.[^"]+)"/g,
      (_, start, to) => `${start}"${full(to)}"`,
    ),
  )
}
writeFileSync(
  path.join(OUT, "index.d.ts"),
  exportAll(name => `./types/${name}/index.js`),
)

// `export *` leaves out a name two modules both export, and says nothing.
const program = ts.createProgram(
  names.map(name => path.join(TYPES, name, "index.d.ts")),
  { noLib: true, types: [] },
)
const checker = program.getTypeChecker()
const owner = new Map()
for (const name of names) {
  const file = program.getSourceFile(path.join(TYPES, name, "index.d.ts"))
  const symbol = checker.getSymbolAtLocation(file)
  for (const { name: exported } of checker.getExportsOfModule(symbol)) {
    // `export *` never re-exports a default, so the package would drop it.
    if (exported === "default") {
      console.error(
        `build:package: ${name} has a default export, which the package leaves out; export it by name from components/${name}/index.ts`,
      )
      process.exit(1)
    }
    if (owner.has(exported)) {
      console.error(
        `build:package: "${exported}" is exported by both ${owner.get(exported)} and ${name}; the package exports each name once`,
      )
      process.exit(1)
    }
    owner.set(exported, name)
  }
}

// Vite keeps a NODE_ENV it is given, and any but this one builds React's
// development calls in, which its production build does not have.
process.env.NODE_ENV = "production"
// The entry is a module no file holds, so none can fall behind components/.
const ENTRY = path.resolve("components/index.ts")
await build({
  configFile: false,
  logLevel: "warn",
  plugins: [
    react(),
    {
      name: "components",
      enforce: "pre",
      resolveId: id => (path.resolve(id) === ENTRY ? ENTRY : null),
      load: id =>
        id === ENTRY
          ? `import "../tokens/css/tokens.css"\n${exportAll(name => `./${name}`)}`
          : null,
    },
  ],
  build: {
    outDir: OUT,
    emptyOutDir: false,
    minify: false,
    lib: { entry: ENTRY, formats: ["es"], cssFileName: "styles" },
    rolldownOptions: {
      // A package a component imports is the installing project's to provide.
      external: id => !/^[.\0]/.test(id) && !path.isAbsolute(id),
      // A file per module, so a "use client" stays on the one that has it.
      output: {
        preserveModules: true,
        preserveModulesRoot: path.resolve("components"),
        entryFileNames: "[name].js",
      },
    },
  },
})
copyFileSync("tokens/css/tokens.css", path.join(OUT, "tokens.css"))
console.log(`built ${OUT}/: ${names.length} components, their types and styles`)
