#!/usr/bin/env node
// Turns a fresh copy of the template into a named design system, then deletes
// itself: `node scripts/init.mjs --name <kebab> --prefix <prefix> --owner <login>`.
import { execFileSync, execSync } from "node:child_process"
import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { authorFrom } from "../cli/defaults.mjs"
import { failure, figmaStep, header, next, rows, tick } from "../cli/ui.mjs"

const USAGE = `usage: node scripts/init.mjs --name <kebab-name> --prefix <prefix> --owner <github-username> [--author <name>] [--description <text>] [--figma-file <key>] [--fleet]

  --name        the repo name, and the package name init sets, kebab-case (today: the repo is agentic-ds, the package create-agentic-ds)
  --prefix      the custom property prefix: a lowercase letter, then lowercase letters and digits (today: ads, as in --ads-*)
  --owner       your GitHub username (today: chrisgriffin)
  --author      the copyright holder in LICENSE (default: git's user.name, else --owner)
  --description one line for package.json and the README intro (default: "The <name> design system.")
  --figma-file  a Figma file key, written to every Code Connect stub; the next steps say how to compare with the file
  --fleet       keep claude-mention.yml, which needs a private operator, and CLAUDE.md's pointer to the fleet's shared build rules

Rewrites the name, prefix and owner everywhere they appear, writes the author
and description, installs, docks the engine, runs npm run verify and builds the
Storybook, then removes itself, its CI check, the create command and its npm
publish, the template's specs/ and CHANGELOG.md release entries (the preamble
stays, and version starts at 0.0.0), this README section, every docs passage
marked <!-- init --> and workflow passage marked # init, and, without --fleet,
every docs passage marked <!-- init:fleet -->.
Nothing is committed: read the diff, then commit.`

// A value flag takes the next argument whatever it is, so free text that
// starts with "-" (an author, a description) is text, never a flag, and a
// value flag given last has no value and is refused below (#49).
const VALUE_FLAGS = new Set([
  "--name",
  "--prefix",
  "--owner",
  "--author",
  "--description",
  "--figma-file",
])
// Anything else is refused, never dropped: a misspelled --auther would
// otherwise leave the default author in silence (#52).
const SWITCHES = new Set(["--help", "-h", "--fleet", "--check"])

// The path a copy holds this script at, which it removes from the copy.
const self = "scripts/init.mjs"

// A workflow passage only the template keeps: from a `# init` line to a
// `# /init` line, the markers' own lines included (#182), whatever the line
// ending: a clone with core.autocrlf=true has CRLF ones.
export const YAML_INIT = /^[ \t]*# init\r?\n[\s\S]*?^[ \t]*# \/init\r?\n/gm

// A reference to one of the template's issues means nothing in a system (#240).
// `#111` could be an issue or a color, so what tells them apart is where each
// sits, never the text beside it. A reference is in prose: a Markdown page, a
// comment that starts its line, or the opening of a test's title. A color is in
// code, and code inside prose is in backticks. Nothing but prose is edited.
const REF = String.raw`(?:[a-z][a-z-]*#\d+|#[1-9]\d{0,2})\b`
const ONE = String.raw`(?:\[${REF}\]\([^)\s]+\)|${REF})`
// A list may wrap onto the next comment line.
const WRAP = String.raw`\s+(?:(?:\/\/|\*|#)\s+)?`
const ASIDE = String.raw`\(${ONE}(?:,${WRAP}${ONE})*\)`
const MARK = String.raw`[ \t]*(?:\/\/|\/?\*+|#)`
const PROSE = [
  // `the gate (#44, workflows#33)`, then the `, #96` that ends a longer aside.
  [RegExp(` ?${ASIDE}`, "g"), ""],
  [RegExp(String.raw`(?<=\([^()]*),${WRAP}${ONE}(?=[,;)])`, "g"), ""],
]
const COMMENT_PROSE = [
  // An aside a line opens with goes; its punctuation goes up a line, onto a
  // comment that does not end in its own.
  [
    RegExp(String.raw`((?:^|\r?\n)${MARK}) ${ASIDE}([.,:;]?)`, "g"),
    (_, opens, stop, at, text) =>
      (/[^\s.,:;!?/*#]/.test(text[at - 1] ?? " ") ? stop : "") + opens,
  ],
  // `// #150: the schema`
  [RegExp(`^(${MARK} )${REF}: `, "gm"), "$1"],
  ...PROSE,
]
// A fenced block, or a code span, which ends in its own paragraph.
const CODE = /^[ \t]*```[^]*?^[ \t]*```|(`+)(?:(?!\n[ \t]*\r?\n)[^])*?\1/gm
const COMMENT =
  /^[ \t]*(?:\/\*[^]*?\*\/|(?:\/\/|#(?=\s)).*(?:\r?\n[ \t]*(?:\/\/|#(?=\s)).*)*)/gm
// `test("#145 #217 it refuses"`, or the title after `test.each(…)(`.
const TITLE = RegExp(
  String.raw`((?:(?<![\w$.])(?:test|it|describe)|\.each\((?:(?!\)\(\s*["'\`])[^])*\))\(\s*["'\`])(?:${REF} )+`,
  "g",
)
const edit = (text, rules) => {
  const code = []
  const prose = text.replace(CODE, one => `\uE000${code.push(one) - 1}\uE000`)
  return rules
    .reduce((all, [from, to]) => all.replace(from, to), prose)
    .replace(/\uE000(\d+)\uE000/g, (_, index) => code[index])
}
/** `file` is the path `text` is from: its ending says what in it is prose. */
export const dropIssueRefs = (text, file) =>
  file.endsWith(".md")
    ? edit(text, PROSE)
    : text
        .replace(COMMENT, comment => edit(comment, COMMENT_PROSE))
        .replace(TITLE, "$1")

// The files under root that were there before the template was copied in
// (#257): those git holds unchanged, by path from root, none outside a
// repository or in a clone of the template, which holds this script unchanged.
// The first run writes them to the git folder with root and HEAD, so a run
// again after a failure, once the rewrites below have changed some, reads the
// same ones; a record for another root or HEAD is stale and ignored, and the
// run that finishes removes it.
const ownFiles = root => {
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      maxBuffer: Infinity,
      stdio: ["ignore", "pipe", "ignore"],
    })
  let record
  try {
    record = path.resolve(root, git("rev-parse", "--git-path", OWN).trim())
  } catch {
    return { own: new Set(), record: undefined }
  }
  let head = ""
  try {
    head = git("rev-parse", "--verify", "--quiet", "HEAD").trim()
  } catch {
    // A repository with no commit yet holds no files of its own.
  }
  const at = { root: path.resolve(root), head }
  const saved = existsSync(record)
    ? JSON.parse(readFileSync(record, "utf8"))
    : {}
  if (
    saved.root === at.root &&
    saved.head === at.head &&
    Array.isArray(saved.own)
  )
    return { own: new Set(saved.own), record }
  const list = (...args) => git("ls-files", "-z", ...args, ".").split("\0")
  const changed = new Set(list("--modified"))
  const files = list().filter(rel => rel && !changed.has(rel))
  const own = files.includes(self) ? [] : files
  writeFileSync(record, JSON.stringify({ ...at, own }))
  return { own: new Set(own), record }
}
const OWN = "init-own-files.json"

// Bun before 1.2 writes the binary bun.lockb, and from 1.2 the text bun.lock.
const OTHER_LOCKS = ["yarn.lock", "bun.lock", "bun.lockb"]

// Whether npm installs `root` as part of a workspace: its prefix is then the
// workspace's root, a folder above. One that Yarn or Bun installs is not npm's:
// npm would write over its lock file. An npm that cannot say fails at the
// install below, which names the command.
const inWorkspace = root => {
  try {
    const prefix = execSync("npm prefix", {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
    return (
      realpathSync(prefix) !== realpathSync(root) &&
      !OTHER_LOCKS.some(f => existsSync(path.join(prefix, f)))
    )
  } catch {
    return false
  }
}

// root is the copy to rewrite and argv its arguments. Run as a script, root is
// the folder above this one; a test runs this checkout's script on a temp copy,
// so coverage counts it (#177).
export function init(root, argv) {
  const values = {}
  const switches = new Set()
  let unknown
  for (let i = 0; i < argv.length; i++)
    if (VALUE_FLAGS.has(argv[i])) values[argv[i]] = argv[++i] ?? null
    else if (SWITCHES.has(argv[i])) switches.add(argv[i])
    else unknown ??= argv[i]
  if (switches.has("--help") || switches.has("-h")) {
    console.log(USAGE)
    process.exit(0)
  }
  // Quoted, so an empty value or a line break shows in the refusal (#56).
  const shown = JSON.stringify
  if (unknown !== undefined) {
    console.error(`unknown argument ${shown(unknown)}\n\n${USAGE}`)
    process.exit(1)
  }
  const name = values["--name"]
  const prefix = values["--prefix"]
  const owner = values["--owner"]
  const figma = values["--figma-file"]
  const fleet = switches.has("--fleet")
  // Each flag's pattern and, for the refusal, what it accepts (#56). The author
  // and description are free text, one line: they land in LICENSE, package.json
  // and the README.
  const ONE_LINE = [/^[^\n\r]*\S[^\n\r]*$/, "one line of text, not blank"]
  const RULES = {
    "--name": [
      /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/,
      "kebab-case, lowercase letters and digits in words joined by single hyphens, starting with a letter",
      true,
    ],
    "--prefix": [
      /^[a-z][a-z0-9]*$/,
      "a lowercase letter, then lowercase letters and digits",
      true,
    ],
    "--owner": [/^[A-Za-z0-9-]+$/, "letters, digits and hyphens", true],
    "--figma-file": [/^[A-Za-z0-9]+$/, "letters and digits"],
    "--author": ONE_LINE,
    "--description": ONE_LINE,
  }
  const refusals = Object.entries(RULES).flatMap(
    ([flag, [pattern, rule, required]]) => {
      const value = values[flag]
      if (value === undefined) return required ? [`${flag} is missing`] : []
      if (value === null) return [`${flag} needs a value`]
      return pattern.test(value)
        ? []
        : [`${flag} ${shown(value)} is not valid: ${rule}`]
    },
  )
  if (refusals.length) {
    console.error(`${refusals.join("\n")}\n\n${USAGE}`)
    process.exit(1)
  }
  // cli/create.mjs asks this script whether its values are valid before it
  // writes anything, so the patterns above have one home.
  if (switches.has("--check")) process.exit(0)

  const author = values["--author"] ?? authorFrom(root, owner).author
  const description = values["--description"] ?? `The ${name} design system.`
  // A node_modules means an install already ran in this copy and may have
  // re-resolved the lock (#44), so the committed one is restored before anything
  // is written; a copy with no committed lock to restore stops here, unchanged.
  // An install in a workspace never writes this lock (#250).
  const lockfile = path.join(root, "package-lock.json")
  const shared = inWorkspace(root)
  if (!shared && existsSync(path.join(root, "node_modules"))) {
    let committed
    try {
      committed = execSync("git show HEAD:./package-lock.json", {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      })
    } catch {
      console.error(
        "#44: node_modules exists, so an install may have re-resolved package-lock.json, and there is no committed lock to restore. Put back the template's package-lock.json, delete node_modules, then run this script again.",
      )
      process.exit(1)
    }
    writeFileSync(lockfile, committed)
  }
  const SKIP = new Set([
    "node_modules",
    ".git",
    ".design-delta",
    "storybook-static",
    "dist",
    "package-lock.json",
    "specs",
    "tokens/css",
  ])
  const walk = dir =>
    readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap(e => {
      const rel = dir ? `${dir}/${e.name}` : e.name
      if (SKIP.has(rel) || SKIP.has(e.name)) return []
      return e.isDirectory() ? walk(rel) : [rel]
    })

  // The template's own values. The owner is replaced only where it names this
  // repo: the shared config and the public workflows stay the dependencies they are.
  const TEMPLATE = {
    name: "agentic-ds",
    prefix: "ads",
    owner: "chrisgriffin",
    description:
      "A design system template an agent can build in and keep honest.",
  }
  const swaps = [
    [
      `github.com/${TEMPLATE.owner}/${TEMPLATE.name}`,
      `github.com/${owner}/${name}`,
    ],
    [
      `${TEMPLATE.owner}.github.io/${TEMPLATE.name}`,
      `${owner}.github.io/${name}`,
    ],
    [TEMPLATE.name, name],
    [`--${TEMPLATE.prefix}-`, `--${prefix}-`],
    [`PREFIX = "${TEMPLATE.prefix}"`, `PREFIX = "${prefix}"`],
  ]
  if (figma) swaps.push(["FIGMA_FILE_KEY", figma])

  // The dock writes this hook, whose issue numbers are the engine's; cli/ leaves
  // the copy below; a file the folder held before the template keeps its own.
  const { own, record } = ownFiles(root)
  const keepsRefs = rel =>
    rel === ".claude/hooks/design-delta-verify.mjs" ||
    rel.startsWith("cli/") ||
    own.has(rel)
  const changed = new Set()
  for (const rel of walk("")) {
    if (rel === self) continue
    const file = path.join(root, rel)
    const before = readFileSync(file, "utf8")
    let after = keepsRefs(rel) ? before : dropIssueRefs(before, rel)
    for (const [from, to] of swaps) after = after.replaceAll(from, to)
    if (after !== before) (writeFileSync(file, after), changed.add(rel))
  }

  // A skill named for the template is renamed for the system, folder and all
  // (#96): the walk above rewrote its contents, and a folder is not a content.
  const skills = path.join(root, ".claude/skills")
  for (const entry of readdirSync(skills))
    if (entry.startsWith(`${TEMPLATE.name}-`))
      renameSync(
        path.join(skills, entry),
        path.join(skills, name + entry.slice(TEMPLATE.name.length)),
      )

  // The README's intro sentence is the template's description; package.json's
  // and LICENSE's lines are set whole, so any text is safe in them.
  const readme = path.join(root, "README.md")
  const license = path.join(root, "LICENSE")
  writeFileSync(
    readme,
    readFileSync(readme, "utf8").replace(
      TEMPLATE.description,
      () => description,
    ),
  )
  writeFileSync(
    license,
    readFileSync(license, "utf8").replace(
      /^Copyright \(c\) .*$/m,
      () => `Copyright (c) ${new Date().getFullYear()} ${author}`,
    ),
  )
  changed.add("README.md").add("LICENSE")

  // knip.json declares this script as an entry point, and the script leaves the
  // copy below: its entry goes now, before the format step, or every build / ci
  // run in the copy prints Knip's "no matches" hint for it.
  const knipConfig = path.join(root, "knip.json")
  const knip = JSON.parse(readFileSync(knipConfig, "utf8"))
  knip.entry = knip.entry.filter(entry => entry !== self)
  writeFileSync(knipConfig, JSON.stringify(knip, null, 2) + "\n")
  changed.add("knip.json")

  // .github/CODEOWNERS gives the owner every path and lists what the merge lane
  // may merge without him (#161, #164), and its test holds every owned rule to the
  // owner package.json's repository names, which the walk above already rewrote:
  // each owned rule goes to the copy's owner before verify. Only a rule's owner is
  // swapped, never a comment.
  const codeowners = path.join(root, ".github/CODEOWNERS")
  if (existsSync(codeowners)) {
    writeFileSync(
      codeowners,
      readFileSync(codeowners, "utf8").replace(
        new RegExp(`^([^#\\n]*\\s)@${TEMPLATE.owner}(?=\\s|$)`, "gm"),
        `$1@${owner}`,
      ),
    )
    changed.add(".github/CODEOWNERS")
  }

  // The README section that describes this script goes with it, and so does every
  // passage marked <!-- init --> ... <!-- /init -->: the docs that name this script
  // or its check would otherwise describe files a copy no longer has. A passage
  // marked <!-- init:fleet --> ... <!-- /init:fleet --> is one only a copy in the
  // build loop needs, CLAUDE.md's pointer to the fleet's shared build rules: a
  // --fleet copy keeps it and loses only the markers, any other loses it (#115).
  writeFileSync(
    readme,
    readFileSync(readme, "utf8").replace(
      /\n## Starting your own\n[\s\S]*?(?=\n## )/,
      "",
    ),
  )
  for (const rel of walk("").filter(f => f.endsWith(".md"))) {
    const file = path.join(root, rel)
    const before = readFileSync(file, "utf8")
    const after = before
      .replace(/<!-- init -->[\s\S]*?<!-- \/init -->/g, "")
      .replace(
        /<!-- init:fleet -->([\s\S]*?)<!-- \/init:fleet -->/g,
        (_, kept) => (fleet ? kept : ""),
      )
    if (after !== before) writeFileSync(file, after)
  }
  // A workflow's template-only lines run from a `# init` line to a `# /init`
  // line, both markers' lines included: create-github-release.yml's npm
  // publish of the create command, so a copy's release stub publishes nothing.
  for (const rel of walk(".github/workflows")) {
    const file = path.join(root, rel)
    const before = readFileSync(file, "utf8")
    const after = before.replace(YAML_INIT, "")
    if (after !== before) writeFileSync(file, after)
  }

  // The create command belongs to the template, not to a system made from it:
  // its folder, its bin and its tests leave the copy, and so does everything
  // that publishes it to npm as create-agentic-ds: the package name, the files
  // list and the release stub's publish (above). A system is private until its
  // owner says otherwise.
  // The bin goes last, with the folder, so a copy whose gate failed below still
  // reads as one init has not finished: the setup skill stops where it finds a
  // bin.
  const CLI_TESTS = " cli/*.test.mjs"
  const manifest = path.join(root, "package.json")
  // Each write reads the file afresh, so no step's change is written over (#62).
  const edit = (file, change) => {
    const json = JSON.parse(readFileSync(file, "utf8"))
    change(json)
    writeFileSync(file, JSON.stringify(json, null, 2) + "\n")
  }
  // version starts at 0.0.0 with the changelog below, so a system's first
  // release is its own, not the next one in the template's line (#81).
  const { devDependencies } = JSON.parse(readFileSync(manifest, "utf8"))
  const peers = { react: `^${/\d+/.exec(devDependencies.react)[0]}.0.0` }
  edit(manifest, pkg => {
    pkg.name = name
    pkg.version = "0.0.0"
    pkg.private = true
    // What another project gets from `npm install`: dist/, built by `prepare`,
    // the one script npm runs both for a git address and before a pack (#152).
    // The template sets none of this: its package is the create command.
    pkg.files = ["dist"]
    pkg.sideEffects = ["*.css"]
    pkg.exports = {
      ".": { types: "./dist/index.d.ts", default: "./dist/index.js" },
      // Typed, so TypeScript finds what a project imports for its effect.
      "./styles.css": {
        types: "./dist/styles.css.d.ts",
        default: "./dist/styles.css",
      },
      "./tokens.css": {
        types: "./dist/tokens.css.d.ts",
        default: "./dist/tokens.css",
      },
      "./package.json": "./package.json",
    }
    pkg.peerDependencies = peers
    pkg.scripts.prepare = "npm run build:package"
    // These describe the create command and its maintainer, not a copy (#204).
    delete pkg.author
    delete pkg.homepage
    delete pkg.keywords
    pkg.description = description
    pkg.scripts.test = pkg.scripts.test.replace(CLI_TESTS, "")
    // npm run demo and demo:clean run cli/demo.mjs, which goes with cli/ below.
    delete pkg.scripts.demo
    delete pkg.scripts["demo:clean"]
    // npm run update:skills clones its managed skills from here (#96). Written
    // after the walk, so the rewrite above never reaches it: the one place a
    // system names the template, and only as the source of those skills.
    pkg.skillsFrom = `https://github.com/${TEMPLATE.owner}/${TEMPLATE.name}.git`
  })
  // The coverage bar counts every file it includes, run by a test or not, and
  // cli/ and this script are still there when verify runs below: with their
  // tests gone, the copy leaves both out of it.
  edit(path.join(root, ".c8rc.json"), c8 => {
    c8.include = c8.include.filter(glob => !glob.startsWith("cli/"))
    c8.exclude.push(self)
  })
  // The lock file is renamed here, not by an install, so it stays the template's:
  // npm install lets the local npm re-resolve it, and another npm can drop an
  // entry the npm 10 on CI's Node 22 needs (#44). npm ci below installs it and writes nothing.
  // In a workspace npm reads the lock file at the workspace's root, never this one.
  edit(lockfile, lock => {
    lock.name = lock.packages[""].name = name
    lock.version = lock.packages[""].version = "0.0.0"
    lock.packages[""].peerDependencies = peers
  })

  // specs/ is the template's build history; a system starts its own.
  const removed = [self, ".github/workflows/init-check.yml", "cli", "specs"]
  if (!fleet) removed.push(".github/workflows/claude-mention.yml")

  // CHANGELOG.md is the template's release history, which names the template and
  // its create command; a system starts its own, so only the lines above the
  // first release heading stay (#81). A minor release is written as `## x.y.z`,
  // a patch as `### [x.y.z](…)`: the release workflow finds the first entry with
  // this same pattern, so either level is a release heading.
  const RELEASE_HEADING = /^###? \[?v?[0-9]/m
  const changelog = path.join(root, "CHANGELOG.md")
  if (existsSync(changelog)) {
    const text = readFileSync(changelog, "utf8")
    const first = text.search(RELEASE_HEADING)
    if (first !== -1)
      writeFileSync(changelog, `${text.slice(0, first).trimEnd()}\n`)
  }

  // Under the create command, a failed command is handed to it on fd 3, which it
  // opens for this, and is not printed here: create's failure line names it with
  // the retry, so the run ends on one ✗ line (#88). False when fd 3 is not open.
  const handOff = cmd => {
    if (!process.env.CREATE_AGENTIC_DS) return false
    try {
      writeSync(3, cmd)
      return true
    } catch {
      return false
    }
  }

  // Each command's own output, under a header naming it; a failure is one line.
  // A quiet one prints its output only when it fails.
  const run = (cmd, stdio = "inherit") => {
    console.log(header(cmd))
    try {
      execSync(cmd, { cwd: root, stdio })
    } catch (error) {
      if (stdio === "pipe") console.log(`${error.stdout}${error.stderr}`)
      if (handOff(cmd)) process.exit(1)
      console.error(
        `\n${failure(`${cmd} failed; fix the cause, then run init again.`)}`,
      )
      process.exit(1)
    }
  }
  // npm ci refuses the lock file at a workspace's root, which cannot list a
  // system added a moment ago. npm install adds it, and shallow puts what the
  // workspace lacks in the system's own folder: npm's default would raise a
  // version the workspace has locked to share it (#250).
  run(
    `npm ${shared ? "install --install-strategy=shallow" : "ci"} --no-audit --no-fund`,
  )
  // Its closing line says the hook is not wired, which the copy's settings do.
  run("npx design-delta dock", "pipe")
  run("npx prettier --write . --log-level warn")
  run("npm run verify")
  // verify leaves the Storybook to its own check, so the copy builds it here,
  // before the removals: a failed build leaves the script for a second run.
  run("npm run build-storybook")

  // Folders are shown with a trailing /, the workflows under one entry.
  const gone = []
  const workflows = []
  for (const rel of removed) {
    const at = path.join(root, rel)
    if (!existsSync(at)) continue
    if (rel.startsWith(".github/workflows/")) workflows.push(path.basename(rel))
    else gone.push(statSync(at).isDirectory() ? `${rel}/` : rel)
    rmSync(at, { recursive: true })
  }
  if (workflows.length) gone.push(`.github/workflows/ ${workflows.join(" ")}`)

  // npm ci writes neither file and Prettier ignores both, but the dock step, or
  // a step added later, may change them, so they are read again and only bin
  // leaves (#62).
  edit(manifest, pkg => delete pkg.bin)
  edit(lockfile, lock => delete lock.packages[""].bin)
  if (record) rmSync(record, { force: true })
  console.log(`\n${tick(`${name} is ready`)}\n`)
  console.log(
    rows([
      ["Prefix", `--${prefix}-`],
      ["Owner", owner],
      ["Author", author],
      ["Figma", figma],
      ["Rewritten", `${changed.size} files`],
      ["Removed", gone.join(", ")],
      ["Checks", "npm run verify ✓  npm run build-storybook ✓"],
    ]),
  )
  // Under the create command, which prints these itself once it is done, with
  // the folder to cd to; run on its own, the last line names /setup-system (#59).
  if (!process.env.CREATE_AGENTIC_DS)
    console.log(
      next([
        "read the diff, then commit",
        ...(figma ? [figmaStep(figma)] : []),
        "run /setup-system in Claude Code here to write your own docs and brand",
      ]),
    )
}

const script = fileURLToPath(import.meta.url)
if (process.argv[1] && realpathSync(process.argv[1]) === script)
  init(path.resolve(path.dirname(script), ".."), process.argv.slice(2))
