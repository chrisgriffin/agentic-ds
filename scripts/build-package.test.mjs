import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { after, before, test } from "node:test"
import { fileURLToPath } from "node:url"

import { installed, installIn, system as copyOf } from "./test-system.mjs"

// npm run build:package (#152), this checkout's script run in a temp copy of
// the files it reads, with a component added there: nothing lists it, so its
// place in the package proves the entry is read from components/. The build is
// then installed in a project of its own, where only React is there to find.
const repo = fileURLToPath(new URL("..", import.meta.url))
const temp = mkdtempSync(path.join(tmpdir(), "build-package-test-"))
const system = installIn(path.join(temp, "system"))
const app = path.join(temp, "app")
const dist = path.join(app, "node_modules/system/dist")
const read = file => readFileSync(path.join(dist, file), "utf8")

const PROBE = {
  "index.ts": `export { Live } from "./live"\nexport { Probe, type ProbeProps } from "./probe"\n`,
  "probe.tsx": `import { Badge, type BadgeProps } from "../badge"

export type ProbeProps = BadgeProps
export const Probe = (props: ProbeProps) => <Badge {...props} />
`,
  // A component that holds state runs in the browser, and says so.
  "live.tsx": `"use client"

import { useState } from "react"

export const Live = () => <i>{useState("on")[0]}</i>
`,
  "probe.test.tsx": `throw new Error("a test is never built")\n`,
}

// The build, in \`cwd\`, under an environment that would ask React for its
// development calls.
const buildIn = cwd =>
  spawnSync(process.execPath, [path.join(repo, "scripts/build-package.mjs")], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, NODE_ENV: "development" },
  })

const READS = [
  "package.json",
  "components",
  "tokens",
  "types",
  "terrazzo.config.mjs",
  "tsconfig.json",
  "tsconfig.package.json",
]

before(() => {
  for (const entry of READS)
    cpSync(path.join(repo, entry), path.join(system, entry), {
      recursive: true,
    })
  const probe = path.join(system, "components/probe")
  mkdirSync(probe)
  for (const [file, text] of Object.entries(PROBE))
    writeFileSync(path.join(probe, file), text)
  // What git leaves of a component another branch has: a folder with no code.
  mkdirSync(path.join(system, "components/left-behind"))
  const built = buildIn(system)
  assert.equal(built.status, 0, built.stdout + built.stderr)

  mkdirSync(path.dirname(dist), { recursive: true })
  cpSync(path.join(system, "dist"), dist, { recursive: true })
  writeFileSync(
    path.join(dist, "../package.json"),
    JSON.stringify({
      name: "system",
      type: "module",
      exports: {
        ".": "./dist/index.js",
        // As scripts/init.mjs writes them.
        ...Object.fromEntries(
          ["styles.css", "tokens.css"].map(file => [
            `./${file}`,
            { types: `./dist/${file}.d.ts`, default: `./dist/${file}` },
          ]),
        ),
      },
    }),
  )
  mkdirSync(path.join(app, "node_modules/@types"))
  for (const name of [
    "react",
    "react-dom",
    "scheduler",
    "csstype",
    "@types/react",
  ])
    symlinkSync(installed(name), path.join(app, "node_modules", name))
})
after(() => rmSync(temp, { recursive: true, force: true }))

test("#152 a project imports every component, one added with no list to edit included", () => {
  const program = `
    import { createElement } from "react"
    import { renderToString } from "react-dom/server"
    import * as system from "system"
    process.stdout.write(JSON.stringify({
      names: Object.keys(system),
      html: renderToString(createElement(system.Probe, { tone: "accent" }, "New")),
    }))`
  const { names, html } = JSON.parse(
    execFileSync(process.execPath, ["--input-type=module", "-e", program], {
      cwd: app,
      encoding: "utf8",
    }),
  )
  const folders = readdirSync(path.join(system, "components"), {
    withFileTypes: true,
  }).filter(entry => entry.isDirectory() && entry.name !== "left-behind")
  for (const { name: folder } of folders) {
    const name = folder.replace(/(^|-)(.)/g, (_, __, c) => c.toUpperCase())
    assert.ok(names.includes(name), `${name} is exported`)
  }
  const [, badge, accent] = html.match(/^<span class="(\S+) (\S+)">New</)
  // The class names the code writes are the ones its stylesheet holds.
  for (const name of [badge, accent])
    assert.match(read("styles.css"), new RegExp(`\\.${name}\\b`))
})

test("#152 #240 the types resolve as Node resolves them, the stylesheets' too, and check a prop", () => {
  const check = props => {
    writeFileSync(
      path.join(app, "app.tsx"),
      `import "system/styles.css"\nimport "system/tokens.css"\nimport { Probe } from "system"\nexport const app = <Probe ${props}>x</Probe>\n`,
    )
    return spawnSync(
      process.execPath,
      [
        installed("typescript/bin/tsc"),
        ...["--noEmit", "--strict", "--jsx", "react-jsx"],
        ...["--module", "nodenext", "--types", "react", "app.tsx"],
      ],
      { cwd: app, encoding: "utf8" },
    )
  }
  const good = check('tone="accent"')
  assert.equal(good.status, 0, good.stdout)
  assert.match(check('tone="loud"').stdout, /TS2322/)
})

test("#152 the tokens ship in the one stylesheet and on their own", () => {
  for (const file of ["styles.css", "tokens.css"])
    assert.match(read(file), /--ads-color-bg-default:/, file)
  assert.doesNotMatch(read("tokens.css"), /_badge_/)
})

test('#152 a component keeps its "use client", and no other gains one', () => {
  const files = readdirSync(dist, { recursive: true })
  const marked = files.filter(
    file => file.endsWith(".js") && read(file).startsWith('"use client"'),
  )
  assert.equal(marked.length, 1, marked.join())
  assert.match(marked[0], /live/)
})

test("#152 React's development calls never ship", () => {
  for (const file of readdirSync(dist, { recursive: true }))
    if (file.endsWith(".js"))
      assert.doesNotMatch(read(file), /jsxDEV|jsx-dev-runtime/, file)
})

test("#152 two components that export one name fail the build, naming it", () => {
  const twin = path.join(system, "components/twin")
  mkdirSync(twin)
  writeFileSync(path.join(twin, "index.ts"), `export const Probe = 1\n`)
  const built = buildIn(system)
  rmSync(twin, { recursive: true })
  assert.notEqual(built.status, 0)
  assert.match(built.stderr, /"Probe" is exported by both probe and twin/)
})

test("#152 a name two components re-export from one binding builds, as `export *` keeps it", () => {
  const again = path.join(system, "components/again")
  mkdirSync(again)
  writeFileSync(
    path.join(again, "index.ts"),
    `export { Badge } from "../badge"\nexport type { BadgeProps } from "../badge"\nexport { Probe as Again } from "../probe"\n`,
  )
  const built = buildIn(system)
  rmSync(again, { recursive: true })
  assert.equal(built.status, 0, built.stdout + built.stderr)
  assert.match(
    readFileSync(path.join(system, "dist/index.d.ts"), "utf8"),
    /again/,
  )
})

test("#152 a component index.ts that is not a module fails the build, naming it", () => {
  const draft = path.join(system, "components/draft")
  mkdirSync(draft)
  writeFileSync(path.join(draft, "index.ts"), `// TODO\n`)
  const built = buildIn(system)
  rmSync(draft, { recursive: true })
  assert.notEqual(built.status, 0)
  assert.match(built.stderr, /components\/draft\/index\.ts is not a module/)
  assert.doesNotMatch(built.stderr, /TypeError|\n\s+at /)
})

test("#152 a component's default export fails the build, which ships only named ones", () => {
  const solo = path.join(system, "components/solo")
  mkdirSync(solo)
  writeFileSync(
    path.join(solo, "index.ts"),
    `const Solo = () => null\nexport default Solo\n`,
  )
  const built = buildIn(system)
  rmSync(solo, { recursive: true })
  assert.notEqual(built.status, 0)
  assert.match(built.stderr, /solo has a default export/)
  assert.doesNotMatch(built.stderr, /exported by both/)
})

test("#152 no source, story or test is built", () => {
  const files = readdirSync(dist, { recursive: true }).filter(f =>
    f.includes("."),
  )
  for (const file of files) assert.match(file, /\.(d\.ts|css|js)$/)
  assert.deepEqual(
    files.filter(file => /\.(stories|test|figma)\./.test(file)),
    [],
  )
})

test("#249 a system in a workspace, its tools installed above it, builds", t => {
  const { dir, has } = copyOf(t, READS, { workspace: true })
  const built = buildIn(dir)
  assert.equal(built.status, 0, built.stdout + built.stderr)
  for (const file of ["index.js", "index.d.ts", "styles.css"])
    assert.ok(has(`dist/${file}`), file)
})
