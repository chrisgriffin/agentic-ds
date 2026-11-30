#!/bin/sh
# PreToolUse guard for the Bash tool — the enforcement layer behind the
# prompt-level rules in CLAUDE.md ("agents open PRs only, never push to main").
# Receives the tool call as JSON on stdin; exit 2 blocks the call and feeds
# stderr back to the agent. Success is silent.
#
# Ratchet rules (each traces to a guardrail in CLAUDE.md):
#   1. No force pushes — agents never need them.
#   2. No direct pushes to main — main only moves via the release PR.
#   3. No `git reset --hard` / `git clean -f` while on main or develop.
#   4. No `rm -rf` aimed at /, ~, $HOME, or a parent path (..).
#
# The command is read as shell words, never by regex over its text (ops#2651,
# as guards/hooks/pre-bash-guard.mjs does since ops#1969/ops#2151): a quoted
# string is one word, so `git commit -m "never git push -f"` or a PR body
# that mentions a force push is prose, and a heredoc body is dropped. A
# string a shell or `eval` runs (`bash -c '…'`) is read as commands again.
# Standalone on purpose: a repo that keeps a byte copy runs it as is.

# A function, not js=$(cat <<'JS' …): bash 3.2, macOS's /bin/sh, misparses
# quotes inside a heredoc in a command substitution (ops#2653).
js() {
  cat <<'JS'
const { execFileSync } = require("child_process")
let s = ""
process.stdin.on("data", d => (s += d)).on("end", () => {
  let input = {}
  try { input = JSON.parse(s) } catch { return }
  const cmd = String(input.tool_input?.command || "")
  const cwd = input.cwd || process.cwd()
  const why = check(cmd.replace(HEREDOC, ""), cwd, 0)
  if (why) {
    process.stderr.write(`BLOCKED by bash-guard.sh: ${why}\n`)
    process.exitCode = 2
  }
})

const HEREDOC = /<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2[ \t]*(?=\n|$)/g
const OPS = [";;", "&&", "||", "|&", ";", "&", "|", "\n", "(", ")", "`"]
const REDIRECT = /^\d*(?:<<<|<<-?|<>|<&|>>|>\||>&|&>>?|<|>)/

/** Each simple command in `s` as its words, quotes resolved. */
function commands(s) {
  const out = []
  let words = []
  let word = null
  let skipNext = false
  const end = () => {
    if (word !== null) {
      if (skipNext) skipNext = false
      else if (REDIRECT.test(word)) {
        // `>` alone takes the next word as its file; `2>&1` or `>x` does not.
        if (word.replace(REDIRECT, "") === "" && !/&\d*$/.test(word)) skipNext = true
      } else words.push(word)
    }
    word = null
  }
  const flush = () => {
    end()
    if (words.length) out.push(words)
    words = []
  }
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === "\\") {
      if (s[i + 1] === "\n") i++
      else word = (word ?? "") + (s[++i] ?? "")
    } else if (c === "'") {
      const j = s.indexOf("'", i + 1)
      const k = j < 0 ? s.length : j
      word = (word ?? "") + s.slice(i + 1, k)
      i = k
    } else if (c === '"') {
      let w = ""
      for (i++; i < s.length && s[i] !== '"'; i++) {
        if (s[i] === "\\" && /["\\$`\n]/.test(s[i + 1] ?? "")) w += s[++i]
        else w += s[i]
      }
      word = (word ?? "") + w
    } else if (c === "#" && word === null) {
      while (i < s.length && s[i] !== "\n") i++
      flush()
    } else if (c === " " || c === "\t") end()
    else if (c === "$" && s[i + 1] === "(") {
      flush()
      i++
    } else {
      const op = OPS.find(o => s.startsWith(o, i))
      if (op && !(op[0] === "&" && word !== null && /[<>]$/.test(word)) &&
          !(op === "&" && s[i + 1] === ">")) {
        flush()
        i += op.length - 1
      } else word = (word ?? "") + c
    }
  }
  flush()
  return out
}

const base = w => w.replace(/^.*\//, "")
const SHELLS = /^(?:(?:ba|z|da|k|mk)?sh|ash)$/
const WRAPPERS = new Set(["sudo", "doas", "env", "command", "builtin", "exec",
  "nice", "nohup", "time", "timeout", "xargs", "if", "elif", "then", "while",
  "until", "do", "else", "!", "{"])

/** Why the command must be refused, or null. */
function check(s, cwd, depth) {
  if (depth > 8) return null
  for (let words of commands(s)) {
    while (words.length && /^[A-Za-z_]\w*=/.test(words[0])) words = words.slice(1)
    while (words.length && WRAPPERS.has(base(words[0]))) {
      words = words.slice(1)
      while (words.length && (/^-/.test(words[0]) || /^[A-Za-z_]\w*=/.test(words[0]) ||
             /^\d+[smhd]?$/.test(words[0]))) words = words.slice(1)
    }
    if (!words.length) continue
    const head = base(words[0])
    const args = words.slice(1)
    if (SHELLS.test(head)) {
      const k = args.findIndex(a => /^-[a-zA-Z]*c[a-zA-Z]*$/.test(a))
      const why = k >= 0 && args[k + 1] !== undefined ? check(args[k + 1], cwd, depth + 1) : null
      if (why) return why
    } else if (head === "eval") {
      const why = check(args.join(" "), cwd, depth + 1)
      if (why) return why
    } else if (head === "git") {
      const why = checkGit(args, cwd)
      if (why) return why
    } else if (head === "rm") {
      const why = checkRm(args)
      if (why) return why
    }
  }
  return null
}

const GIT_VALUED = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace",
  "--config-env", "--exec-path", "--super-prefix"])

function checkGit(args, cwd) {
  const dirs = []
  let k = 0
  for (; k < args.length && args[k].startsWith("-"); k++) {
    if (args[k] === "-C") dirs.push(args[k + 1])
    if (GIT_VALUED.has(args[k])) k++
  }
  const verb = args[k]
  const rest = args.slice(k + 1)
  if (verb === "push") {
    const PUSH_VALUED = new Set(["-o", "--push-option", "--receive-pack", "--exec", "--repo"])
    const positional = []
    let force = false
    for (let i = 0; i < rest.length; i++) {
      const a = rest[i]
      if (a === "--") { positional.push(...rest.slice(i + 1)); break }
      if (PUSH_VALUED.has(a)) { i++; continue }
      if (/^--force(?:-with-lease)?(?:=|$)/.test(a)) force = true
      else if (/^-[a-zA-Z]+$/.test(a) && a.includes("f")) force = true
      else if (!a.startsWith("-")) positional.push(a)
    }
    const refspecs = positional.slice(1)
    if (force || refspecs.some(r => r.startsWith("+")))
      return "force push. Agents never force-push; rework the branch instead."
    const dst = r => {
      const spec = r.replace(/^\+/, "")
      return spec.includes(":") ? spec.slice(spec.lastIndexOf(":") + 1) : spec
    }
    if (refspecs.some(r => /^(?:refs\/heads\/)?main$/.test(dst(r))))
      return "push to main. Work lands on develop via PR; main only moves via the release PR."
  }
  const hard = verb === "reset" && rest.includes("--hard")
  const clean = verb === "clean" &&
    rest.some(a => a === "--force" || (/^-[a-zA-Z]+$/.test(a) && a.includes("f")))
  if (hard || clean) {
    let dir = cwd
    for (const d of dirs) if (d) dir = require("path").resolve(dir, d)
    let branch = ""
    try {
      branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
        cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
      }).trim()
    } catch {}
    if (branch === "main" || branch === "develop")
      return `git reset --hard / git clean -f on '${branch}'. Switch to a work branch first.`
  }
  return null
}

function checkRm(args) {
  let r = false
  let f = false
  const targets = []
  let opts = true
  for (const a of args) {
    if (opts && a === "--") { opts = false; continue }
    if (opts && /^--/.test(a)) {
      if (a === "--recursive") r = true
      if (a === "--force") f = true
    } else if (opts && /^-[a-zA-Z]+$/.test(a)) {
      if (/[rR]/.test(a)) r = true
      if (a.includes("f")) f = true
    } else targets.push(a)
  }
  if (!r || !f) return null
  const bad = t =>
    /^\/+\*?$/.test(t) || t.startsWith("~") || /^\$\{?HOME\b/.test(t) ||
    t.split("/").includes("..")
  return targets.some(bad)
    ? "rm -rf targeting /, ~, $HOME, or a parent directory. Use a repo-relative path."
    : null
}
JS
}

node -e "$(js)"
