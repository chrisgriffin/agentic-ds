// `npm run ds doctor`: what is wrong with this checkout, one line each with
// its fix (#154). It changes nothing, runs with nothing installed, and looks
// only where the gate does not: the machine, the install, and the couplings
// CLAUDE.md § Architecture lists as ones the gate misses.
import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const read = file => readFileSync(file, "utf8")
const json = file => JSON.parse(read(file))
const load = file => import(pathToFileURL(path.resolve(file)).href)
const filesIn = (dir, form) =>
  readdirSync(dir, { recursive: true })
    .filter(file => form.test(file))
    .map(file => path.join(dir, file))
const CONFIG = "tokens.config.mjs"
const CSS = "tokens/css/tokens.css"
const HEAD = ".storybook/preview-head.html"
const LOOKS = /\.(css|html|tsx?)$/
// Families a browser or every machine has, which nothing needs to load.
const BUILT_IN =
  /^(system-ui|ui-.+|-apple-system|(sans-)?serif|monospace|arial|helvetica|verdana|georgia|times new roman|courier new)$/i
const INSTALL = "npm ci"
const CHECK = "scripts/check.mjs"
// The folder npm installs this system from: its own, or the root of the
// workspace it is in, whose lock file npm reads in place of the system's (#249).
const installRoot = () =>
  execFileSync("npm", ["prefix"], { encoding: "utf8" }).trim()

const older = (version, least) => {
  const [a, b] = [version, least].map(v => v.split(".").map(Number))
  const at = b.findIndex((n, i) => n !== a[i])
  return at !== -1 && a[at] < b[at]
}

// Imported when a check asks, so the ones that need no package run without it.
const forge = () => import("@chrisgriffinio/token-forge")
let css
const builtCss = () => (css ??= forge().then(({ buildCss }) => buildCss()))

// Whether `text` loads `family`, the whole name and not the start of a longer
// one: by a link that names it, an @font-face or a font package. A font
// service's own stylesheet does not say what is in it, so it counts as loading.
const loads = (family, text) => {
  const name = gap => family.replaceAll(" ", gap)
  return [
    `family=${name("(?:\\+|%20| )")}(?=[:&"'|]|$)`,
    `@font-face\\s*\\{[^}]*font-family:\\s*["']?${family}["']?\\s*[;}]`,
    `@fontsource(?:-variable)?/${name("-")}(?=["'/])`,
    `href="https?://[^"]+\\.css"`,
  ].some(form => new RegExp(form, "i").test(text))
}

// Each check: what holds when it passes, and a function that returns nothing,
// or `[what is wrong, how to fix it]`. `root` is `installRoot`'s.
const CHECKS = [
  [
    "Node is new enough",
    () => {
      const least = json("package.json").engines.node.replace(">=", "")
      if (older(process.versions.node, least))
        return [
          `Node ${process.versions.node} is older than ${least}`,
          `install Node ${least} or newer`,
        ]
    },
  ],
  [
    "every package is installed at its locked version",
    root => {
      const lock = path.join(root, "package-lock.json")
      const here = path.relative(root, "")
      if (here && !(existsSync(lock) && json(lock).packages[here]))
        return [
          `${path.relative("", lock)} does not list this system`,
          "npm install",
        ]
      const at = path.join(root, "node_modules/.package-lock.json")
      if (!existsSync(at)) return ["nothing is installed", INSTALL]
      const installed = json(at).packages
      const wrong = Object.entries(json(lock).packages).filter(
        ([name, { version, optional, resolved }]) =>
          name &&
          !(optional && !installed[name]) &&
          (installed[name]?.version !== version ||
            // A git package can move to a new commit under one version.
            (resolved?.startsWith("git+") &&
              installed[name].resolved !== resolved)),
      )
      if (wrong.length)
        return [
          `${wrong.length} packages differ from package-lock.json, ${wrong[0][0].replace(/.*node_modules\//, "")} among them`,
          INSTALL,
        ]
    },
  ],
  [
    "the contracts and the tokens use one prefix",
    async () => {
      const { prefix } = (await load(CONFIG)).default
      const { cssVarPrefix } = json("design-delta.json").conventions
      if (cssVarPrefix !== `--${prefix}-`)
        return [
          `tokens are built as --${prefix}-*, and contracts look for ${cssVarPrefix}*`,
          `make prefix in ${CONFIG} and conventions.cssVarPrefix in design-delta.json agree`,
        ]
    },
  ],
  [
    "the built tokens match their source",
    async () => {
      const contents = await builtCss()
      if (!existsSync(CSS) || read(CSS) !== contents)
        return [
          `${CSS} is ${existsSync(CSS) ? "older than tokens/json" : "not built"}`,
          "npm run build:tokens",
        ]
    },
  ],
  [
    "every token Storybook's own files use exists",
    async () => {
      const contents = await builtCss()
      const files = filesIn(".storybook", LOOKS).map(file => [file, read(file)])
      // Any prefix: a name left from before a prefix change is the likely one.
      const declared = [contents, ...files.map(([, text]) => text)].join("\n")
      for (const [file, text] of files)
        for (const [, name] of text.matchAll(/var\((--[\w-]+)\)/g))
          if (!declared.includes(`${name}:`))
            return [
              `${file} uses ${name}, which no token builds`,
              `fix ${file}`,
            ]
    },
  ],
  [
    "every font the tokens name is loaded",
    async () => {
      const tokens = await (await forge()).buildManifest()
      const text = filesIn(".storybook", LOOKS).map(read).join("\n")
      for (const { id, tier, type, value } of tokens) {
        if (type !== "fontFamily" || tier !== "primitive") continue
        // The first of the stack, whose name is quoted when it is not a keyword.
        const [family] = value.match(/(?<=^")[^"]+|^[^",]+/)
        if (!BUILT_IN.test(family) && !loads(family, text))
          return [
            `nothing loads ${family}, which ${id} names`,
            `add it to ${HEAD}`,
          ]
      }
    },
  ],
  [
    "every check the release docs require has a job",
    () => {
      const jobs = filesIn(".github/workflows", /\.ya?ml$/).flatMap(file =>
        [...read(file).matchAll(/^ {2}([\w-]+):$/gm)].map(([, job]) => job),
      )
      const docs = "docs/releasing.md"
      const [gone] = [...read(docs).matchAll(/`([\w-]+) \/ ci`/g)]
        .map(([, job]) => job)
        .filter(job => !jobs.includes(job))
      if (gone)
        return [
          `${docs} requires \`${gone} / ci\`, and no workflow has a job ${gone}`,
          `name the job as it is now in ${docs}, and in the branch ruleset`,
        ]
    },
  ],
  [
    // CI runs the version the shared workflow pins, and `ds check` runs KNIP:
    // a doc that restates it goes stale when the two move (#251). The row
    // reads no workflow, so matching KNIP to that pin stays a hand step.
    `no doc names Knip's version, which only ${CHECK} holds`,
    () => {
      const docs = [
        ...filesIn("docs", /\.md$/),
        ...["README.md", "CLAUDE.md"].filter(file => existsSync(file)),
      ]
      for (const file of docs) {
        const [named] = read(file).match(/knip@\d[\w.-]*/) ?? []
        if (named)
          return [
            `${file} names ${named}, which ${CHECK} holds`,
            `point ${file} at ${CHECK}`,
          ]
      }
    },
  ],
]

export async function doctor() {
  const root = installRoot()
  let wrong = 0
  for (const [name, run] of CHECKS) {
    // A check that cannot run, with no packages say, is a finding of its own.
    let found
    try {
      found = await run(root)
    } catch (error) {
      found = [
        `cannot tell whether ${name}: ${error.message.split("\n")[0]}`,
        existsSync(path.join(root, "node_modules"))
          ? "fix that first"
          : INSTALL,
      ]
    }
    console.log(found ? `✗ ${found[0]}\n  fix: ${found[1]}` : `✓ ${name}`)
    if (found) wrong++
  }
  console.log(
    wrong
      ? `\n✗ ${wrong} of ${CHECKS.length} checks found something to fix`
      : `\n✓ nothing to fix`,
  )
  return wrong
}
