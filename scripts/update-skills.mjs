#!/usr/bin/env node
// `npm run update:skills [-- --from <url|path>]`: brings this system's managed
// agent skills up to date with the repository it was created from. A system
// starts its own history and never pulls again, so the skills come from a
// fresh shallow clone: each `.claude/skills/*/SKILL.md` there that carries the
// MANAGED line is written here, unless this system's copy has dropped the line,
// which claims the file as its own.
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const MANAGED =
  "Managed by `npm run update:skills`, which overwrites this file. Delete this line to keep your own edits: the update then leaves the file alone."

const USAGE = "usage: npm run update:skills [-- --from <url|path>]"

const fail = message => {
  console.error(`  ✗ ${message}`)
  process.exit(1)
}

// `root` is the system to update, the folder holding its package.json; run as
// a script, that is the folder above this file's own.
export function updateSkills(root, args) {
  let from
  for (let i = 0; i < args.length; i++)
    if (args[i] === "--from" && args[i + 1] && !args[i + 1].startsWith("-"))
      from = args[++i]
    else if (args[i] === "--from") fail(`--from needs a value\n\n${USAGE}`)
    else fail(`unknown argument ${JSON.stringify(args[i])}\n\n${USAGE}`)
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"))
  from ??= pkg.skillsFrom ?? pkg.repository?.url?.replace(/^git\+/, "")
  if (!from) fail(`no source: package.json has no skillsFrom\n\n${USAGE}`)

  const clone = mkdtempSync(path.join(tmpdir(), "skills-"))
  try {
    try {
      execFileSync("git", ["clone", "--quiet", "--depth", "1", from, clone], {
        stdio: ["ignore", "ignore", "pipe"],
      })
    } catch (error) {
      // Not fail(): process.exit would skip the finally that removes the clone.
      console.error(
        `  ✗ cloning ${from} failed; nothing was written.\n${String(error.stderr || error.message).trim()}`,
      )
      process.exitCode = 1
      return
    }
    // A created system's skills carry its own name where the source's carry
    // the source's (init renames them, #96), so an update maps one onto the
    // other: the source's name is its repository's, this system's is its
    // package's. The source itself, with no skillsFrom, maps nothing. The
    // source names its repository in its own package.json, so a clone in a
    // folder of any name maps the same (#106), whether as `repository.url` or
    // npm's string shorthand (`github:someone/source`). A source whose
    // package.json is missing, does not parse, or yields no name falls back to
    // the last segment of --from; a name that is still empty maps nothing.
    const upstream =
      repositoryName(path.join(clone, "package.json")) || lastSegment(from)
    const own = (pkg.skillsFrom && pkg.name) || upstream
    const mapped = text => (upstream ? text.replaceAll(upstream, own) : text)
    const skills = path.join(clone, ".claude/skills")
    const names = existsSync(skills) ? readdirSync(skills).sort() : []
    for (const name of names) {
      const source = path.join(clone, `.claude/skills/${name}/SKILL.md`)
      const rel = `.claude/skills/${mapped(name)}/SKILL.md`
      if (!existsSync(source)) continue
      const text = mapped(readFileSync(source, "utf8"))
      if (!text.includes(MANAGED)) continue
      const local = path.join(root, rel)
      const mine = existsSync(local) ? readFileSync(local, "utf8") : undefined
      if (mine === text) console.log(`  ✓ current  ${rel}`)
      else if (mine !== undefined && !mine.includes(MANAGED))
        console.log(`  - kept     ${rel} (yours: it has no managed line)`)
      else {
        mkdirSync(path.dirname(local), { recursive: true })
        writeFileSync(local, text)
        console.log(`  ✓ ${mine === undefined ? "added  " : "updated"}  ${rel}`)
      }
    }
  } finally {
    rmSync(clone, { recursive: true, force: true })
  }
}

// The last path segment of a URL, path or `host:owner/name` shorthand,
// without a trailing `.git`; "" when there is none.
const lastSegment = value =>
  (
    String(value)
      .trim()
      .split(/[/\\:]/)
      .filter(Boolean)
      .at(-1) ?? ""
  ).replace(/\.git$/, "")

// The repository name a source's package.json names, from `repository.url` or
// a string `repository`; "" when the file is missing, does not parse, or names
// none.
function repositoryName(file) {
  if (!existsSync(file)) return ""
  let repository
  try {
    repository = JSON.parse(readFileSync(file, "utf8"))?.repository
  } catch {
    return ""
  }
  const url = typeof repository === "string" ? repository : repository?.url
  return typeof url === "string" ? lastSegment(url) : ""
}

// Run, not imported (the test imports MANAGED and updateSkills); realpath,
// since a temp folder's path can run through a symlink (/var is /private/var
// on macOS).
if (realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  updateSkills(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
    process.argv.slice(2),
  )
