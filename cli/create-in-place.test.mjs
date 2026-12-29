import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"
import { test } from "node:test"

import { runInit } from "./run-init.mjs"
import { ROOT, tempDirEach } from "./test-folders.mjs"
import { gitIn as git, wrappedGit as wrappedGitIn } from "./test-git.mjs"

// The create command sets up the folder it is run in (#75): a repo made for
// the system keeps its history and branch, and nothing git cannot give back
// is written over.
const CREATE = path.join(ROOT, "cli/create.mjs")
const VALUES = ["--prefix", "sds", "--owner", "sample-owner"]
// The create command clones the committed template, so that is what lands.
const TEMPLATE_README = spawnSync(
  "git",
  ["-C", ROOT, "show", "HEAD:README.md"],
  {
    encoding: "utf8",
  },
).stdout

let dir
let repo
tempDirEach("create-in-place-", made => {
  dir = made
  repo = path.join(dir, "sample-system")
  mkdirSync(repo)
})

// Run in `cwd`, under a git config of its own, so the machine has no say.
const createWith = (env, cwd, ...args) => {
  const gitconfig = path.join(dir, "gitconfig")
  writeFileSync(gitconfig, "[init]\n\tdefaultBranch = trunk\n")
  return spawnSync(
    process.execPath,
    [CREATE, ...VALUES, "--from", ROOT, "--no-init", ...args],
    {
      cwd,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_CONFIG_GLOBAL: gitconfig,
        GIT_CONFIG_NOSYSTEM: "1",
        ...env,
      },
    },
  )
}
const create = (cwd, ...args) => createWith({}, cwd, ...args)
const wrappedGit = script => wrappedGitIn(dir, script)
// A repo as GitHub makes one: a README and a LICENSE, one commit, on trunk.
const githubRepo = () => {
  git(repo, "init", "--quiet", "--initial-branch", "trunk")
  writeFileSync(path.join(repo, "README.md"), "# sample-system\n")
  writeFileSync(path.join(repo, "LICENSE"), "mine\n")
  git(repo, "add", "-A")
  assert.equal(git(repo, "commit", "--quiet", "-m", "Initial commit").status, 0)
}
const refusesUntouched = (run, before) => {
  assert.equal(run.status, 1)
  assert.doesNotMatch(run.stderr, /^\s+at /m)
  assert.deepEqual(readdirSync(repo).sort(), before)
}

test("#75 with no --dir it sets up the folder it is run in, named after it", () => {
  const run = create(repo)
  assert.equal(run.status, 0, run.stderr)
  assert.ok(existsSync(path.join(repo, "package.json")))
  assert.deepEqual(readdirSync(dir).sort(), ["gitconfig", "sample-system"])
  assert.match(
    run.stdout,
    / {4}1 {2}read the diff, then commit\n {4}2 {2}run \/setup-system in Claude Code here\n/,
  )
  const check = spawnSync(
    process.execPath,
    [
      path.join(repo, "scripts/init.mjs"),
      "--check",
      "--name",
      "sample-system",
      ...VALUES,
    ],
    { encoding: "utf8" },
  )
  assert.equal(check.status, 0, check.stderr)
})

test("#75 in a clean repo it keeps the history and branch and names what it replaced", () => {
  githubRepo()
  const run = create(repo)
  assert.equal(run.status, 0, run.stderr)
  assert.equal(git(repo, "log", "--format=%s").stdout, "Initial commit\n")
  assert.equal(git(repo, "symbolic-ref", "--short", "HEAD").stdout, "trunk\n")
  assert.equal(
    readFileSync(path.join(repo, "README.md"), "utf8"),
    TEMPLATE_README,
  )
  assert.match(
    run.stdout,
    /✓ Replaced {2}LICENSE, README\.md \(git diff shows what changed\)/,
  )
  assert.match(git(repo, "status", "--porcelain").stdout, /^ M README\.md$/m)
})

// init drops the template's issue references, and only the template's: a
// file the repo already held keeps its own, and a file the copy wrote over is
// the template's (#257). npm and npx stand in for the install and the gate,
// which need the network; `exit` is what each stub exits with.
const ownRepo = (own, replaced) => {
  githubRepo()
  for (const [rel, text] of Object.entries({ ...own, ...replaced })) {
    mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true })
    writeFileSync(path.join(repo, rel), text)
  }
  git(repo, "add", "-A")
  assert.equal(git(repo, "commit", "--quiet", "-m", "own").status, 0)
  assert.equal(create(repo).status, 0)
}
const initWith = exit => {
  const bin = path.join(dir, `bin-${exit}`)
  mkdirSync(bin, { recursive: true })
  for (const name of ["npm", "npx"])
    writeFileSync(path.join(bin, name), `#!/bin/sh\nexit ${exit}\n`, {
      mode: 0o755,
    })
  return runInit(repo, ["--name", "sample-system", ...VALUES], {
    env: { ...process.env, PATH: `${bin}${path.delimiter}${process.env.PATH}` },
  })
}
const OWN = {
  "docs/notes.md": "Fixed the login loop (#12).\n",
  "a.ts": "// the API drops the first call (#12).\nexport const a = 1\n",
}
const keeps = own => {
  for (const [rel, text] of Object.entries(own))
    assert.equal(readFileSync(path.join(repo, rel), "utf8"), text, rel)
}
const ISSUE = /\(#\d+[,)]/

test("#257 a repo's own files keep their issue references, and the template's lose theirs", () => {
  ownRepo(OWN, { "README.md": "Mine (#12).\n" })
  const init = initWith(0)
  assert.equal(init.status, 0, init.stderr)
  keeps(OWN)
  assert.match(TEMPLATE_README, ISSUE, "the template names its issues")
  assert.doesNotMatch(readFileSync(path.join(repo, "README.md"), "utf8"), ISSUE)
  const record = git(repo, "rev-parse", "--git-path", "init-own-files.json")
  assert.ok(!existsSync(path.join(repo, record.stdout.trim())), "it is removed")
})

test("#257 a repo that held a scripts/init.mjs of its own still keeps its references", () => {
  ownRepo(OWN, { "scripts/init.mjs": "// mine (#12).\n" })
  const init = initWith(0)
  assert.equal(init.status, 0, init.stderr)
  keeps(OWN)
})

// The first run renames the template in the repo's own file, so the second
// finds it changed.
test("#257 init run again after a failure still keeps the repo's own references", () => {
  const own = { ...OWN, "docs/built.md": "Built with agentic-ds (#12).\n" }
  ownRepo(own, {})
  assert.equal(initWith(3).status, 1)
  const init = initWith(0)
  assert.equal(init.status, 0, init.stderr)
  keeps({ ...OWN, "docs/built.md": "Built with sample-system (#12).\n" })
})

// A run that failed leaves its list behind; one for another folder or commit
// is stale, so a later run lists the repo's files again.
const recordOf = () =>
  path.join(
    repo,
    git(repo, "rev-parse", "--git-path", "init-own-files.json").stdout.trim(),
  )
test("#257 a file committed after a failed run keeps its own references", () => {
  ownRepo(OWN, {})
  assert.equal(initWith(3).status, 1)
  assert.ok(existsSync(recordOf()), "the failed run leaves its list")
  writeFileSync(path.join(repo, "later.md"), "Added later (#13).\n")
  git(repo, "add", "later.md")
  assert.equal(git(repo, "commit", "--quiet", "-m", "later").status, 0)
  const init = initWith(0)
  assert.equal(init.status, 0, init.stderr)
  keeps({ ...OWN, "later.md": "Added later (#13).\n" })
})

test("#257 a list left for another folder is not read", () => {
  ownRepo(OWN, {})
  const record = recordOf()
  const head = git(repo, "rev-parse", "HEAD").stdout.trim()
  writeFileSync(
    record,
    JSON.stringify({ root: path.join(repo, "sub"), head, own: ["README.md"] }),
  )
  const init = initWith(0)
  assert.equal(init.status, 0, init.stderr)
  keeps(OWN)
  assert.doesNotMatch(readFileSync(path.join(repo, "README.md"), "utf8"), ISSUE)
})

for (const [change, make] of [
  ["a modified file", () => writeFileSync(path.join(repo, "README.md"), "x\n")],
  [
    "an untracked file",
    () => writeFileSync(path.join(repo, "notes.txt"), "x\n"),
  ],
  [
    "a staged file",
    () => {
      writeFileSync(path.join(repo, "notes.txt"), "x\n")
      git(repo, "add", "notes.txt")
    },
  ],
])
  test(`#75 a repo with ${change} is refused, listing it, untouched`, () => {
    githubRepo()
    make()
    const before = readdirSync(repo).sort()
    const readme = readFileSync(path.join(repo, "README.md"), "utf8")
    const run = create(repo)
    refusesUntouched(run, before)
    assert.match(
      run.stderr,
      /has changes git could not give back; commit or stash them first/,
    )
    assert.match(run.stderr, /(README\.md|notes\.txt)$/m)
    assert.equal(readFileSync(path.join(repo, "README.md"), "utf8"), readme)
  })

test("#75 a repo with no commit yet starts on main", () => {
  git(repo, "init", "--quiet", "--initial-branch", "trunk")
  const run = create(repo)
  assert.equal(run.status, 0, run.stderr)
  assert.equal(git(repo, "symbolic-ref", "--short", "HEAD").stdout, "main\n")
})

test("#75 --dir in a repo sets up that folder, made when missing, with no repo of its own", () => {
  githubRepo()
  const run = create(repo, "--dir", "packages/tokens")
  assert.equal(run.status, 0, run.stderr)
  const made = path.join(repo, "packages/tokens")
  assert.ok(existsSync(path.join(made, "package.json")))
  assert.ok(!existsSync(path.join(made, ".git")), "it started a nested repo")
  assert.match(
    run.stdout,
    / {4}1 {2}cd packages\/tokens\n {4}2 {2}read the diff/,
  )
})

// An ignored file is one git holds no copy of, in each place the setup reaches
// it: the init script's #44 step, the copy, and the removal of specs/.
for (const [what, ignore, file] of [
  ["node_modules", "node_modules/\n", "node_modules/x/index.js"],
  ["file at a template path", "package-lock.json\n", "package-lock.json"],
  ["file under specs/", "specs/notes.md\n", "specs/notes.md"],
])
  test(`#75 a repo with an ignored ${what} is refused, listing it, untouched`, () => {
    githubRepo()
    writeFileSync(path.join(repo, ".gitignore"), ignore)
    git(repo, "add", ".gitignore")
    git(repo, "commit", "--quiet", "-m", "ignore")
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    writeFileSync(path.join(repo, file), "mine\n")
    const before = readdirSync(repo).sort()
    const run = create(repo)
    refusesUntouched(run, before)
    assert.match(
      run.stderr,
      /holds files git ignores, so git could not give them back; move them out first\. Nothing was written\./,
    )
    assert.match(run.stderr, new RegExp(`^!! ${file.split("/")[0]}`, "m"))
    assert.equal(readFileSync(path.join(repo, file), "utf8"), "mine\n")
  })

// 20,000 ignored files, listed one per line, pass git's default 1 MB output:
// a folder holding only ignored files is one line, whether the folder or its
// files match, and a folder that also holds a tracked file is listed file by
// file.
for (const [what, ignore, folder, tracked, oneLine] of [
  ["folder", "node_modules/\n", "node_modules", false, true],
  ["file pattern", "*.generated.js\n", "build", false, true],
  [
    "file pattern beside a tracked file",
    "*.generated.js\n",
    "src",
    true,
    false,
  ],
])
  test(`#186 a repo with an ignored tree too large for the default buffer, by ${what}, is refused, untouched`, () => {
    githubRepo()
    writeFileSync(path.join(repo, ".gitignore"), ignore)
    const deep = path.join(repo, folder, "a-package-with-a-long-name", "lib")
    mkdirSync(deep, { recursive: true })
    if (tracked) writeFileSync(path.join(deep, "index.js"), "")
    git(repo, "add", "-A")
    git(repo, "commit", "--quiet", "-m", "ignore")
    for (let i = 0; i < 20000; i++)
      writeFileSync(path.join(deep, `module-number-${i}.generated.js`), "")
    const before = readdirSync(repo).sort()
    const run = create(repo)
    refusesUntouched(run, before)
    assert.match(
      run.stderr,
      /holds files git ignores, so git could not give them back; move them out first\. Nothing was written\./,
    )
    assert.match(run.stderr, new RegExp(`^!! ${folder}/`, "m"))
    assert.equal(run.stderr.match(/^!! /gm).length === 1, oneLine)
  })

// An ignored folder git names without a file in it holds nothing git could
// not give back, so the setup goes ahead.
test("#186 a repo with an empty ignored folder is set up", () => {
  githubRepo()
  writeFileSync(path.join(repo, ".gitignore"), "node_modules/\n")
  git(repo, "add", ".gitignore")
  git(repo, "commit", "--quiet", "-m", "ignore")
  mkdirSync(path.join(repo, "node_modules/empty"), { recursive: true })
  const run = create(repo)
  assert.equal(run.status, 0, run.stderr)
  assert.ok(existsSync(path.join(repo, "package.json")))
})

// git before 2.16 has no --ignored=<mode> and exits 129 on it, so the check
// asks only what every git answers.
test("#186 a git with no --ignored=<mode> still reads the status", () => {
  githubRepo()
  writeFileSync(path.join(repo, ".gitignore"), "node_modules/\n")
  git(repo, "add", ".gitignore")
  git(repo, "commit", "--quiet", "-m", "ignore")
  mkdirSync(path.join(repo, "node_modules/x"), { recursive: true })
  writeFileSync(path.join(repo, "node_modules/x/index.js"), "")
  const before = readdirSync(repo).sort()
  const env = wrappedGit(
    `for a in "$@"; do case "$a" in --ignored=*) exit 129;; esac; done`,
  )
  const run = createWith(env, repo)
  refusesUntouched(run, before)
  assert.match(run.stderr, /holds files git ignores/)
  assert.match(run.stderr, /^!! node_modules\/$/m)
})

test("#75 a git status that fails is one message, nothing written", () => {
  githubRepo()
  writeFileSync(path.join(repo, ".git/index"), "not an index")
  const before = readdirSync(repo).sort()
  const run = create(repo)
  refusesUntouched(run, before)
  assert.match(
    run.stderr,
    /^ {2}✗ reading git status in .+ failed; nothing was written\.$/m,
  )
})

for (const [what, script, said] of [
  [
    "starting a repository",
    'test "$3" = init && { echo "fatal: no init" >&2; exit 128; }',
    /, but starting a git repository there failed\. Run git init /,
  ],
  [
    "pointing it at main",
    'test "$3" = symbolic-ref && { echo "fatal: no ref" >&2; exit 128; }',
    /, but pointing its repository at main failed\. Run git symbolic-ref /,
  ],
])
  test(`#75 a git failure ${what} after the copy is one message saying what to run`, () => {
    const run = createWith(wrappedGit(script), repo)
    assert.equal(run.status, 1)
    assert.doesNotMatch(run.stderr, /^\s+at /m)
    assert.match(run.stderr, said)
    assert.match(run.stderr, /^fatal: no (init|ref)$/m)
  })

test("#75 a git failure that prints nothing is one message naming the command", () => {
  const run = createWith(wrappedGit('test "$3" = init && exit 1'), repo)
  assert.equal(run.status, 1)
  assert.doesNotMatch(run.stderr, /^\s+at /m)
  assert.match(
    run.stderr,
    /, but starting a git repository there failed\. .*\nCommand failed: git -C .+ init --quiet$/m,
  )
})

// While the template is cloned, a file appears at `$BLOCK`, where the copy
// writes the template's scripts/ folder, so the copy fails part way.
const blockedCopy = () =>
  createWith(
    {
      ...wrappedGit('if [ "$1" = clone ]; then : > "$BLOCK"; fi'),
      BLOCK: path.join(repo, "scripts"),
    },
    repo,
  )

test("#75 a failed copy into an empty folder leaves it empty", () => {
  const run = blockedCopy()
  assert.equal(run.status, 1)
  assert.doesNotMatch(run.stderr, /^\s+at /m)
  assert.match(
    run.stderr,
    /^ {2}✗ copying the template into .+ failed; nothing was written\.$/m,
  )
  assert.deepEqual(readdirSync(repo), [])
})

test("#75 a failed copy into a repo says git can undo what it wrote", () => {
  githubRepo()
  const run = blockedCopy()
  assert.equal(run.status, 1)
  assert.doesNotMatch(run.stderr, /^\s+at /m)
  assert.match(
    run.stderr,
    /^ {2}✗ copying the template into .+ failed; git status there shows what was written, and git restore and git clean undo it\.$/m,
  )
  assert.equal(git(repo, "log", "--format=%s").stdout, "Initial commit\n")
})

test("#75 a failed copy removes the folders it made on the way to --dir", () => {
  // While the template is cloned, a file appears where the folder goes, so
  // the copy fails after it made the folders above it.
  const env = wrappedGit(
    'if [ "$1" = clone ]; then mkdir -p "$(dirname "$BLOCK")" && : > "$BLOCK"; fi',
  )
  const run = createWith(
    { ...env, BLOCK: path.join(dir, "a/b/sample-system") },
    dir,
    "--dir",
    "a/b/sample-system",
  )
  assert.equal(run.status, 1)
  assert.doesNotMatch(run.stderr, /^\s+at /m)
  assert.match(
    run.stderr,
    /^ {2}✗ copying the template into .+ failed; nothing was written\.$/m,
  )
  assert.ok(!existsSync(path.join(dir, "a")), "it left a/b/ behind")
})

test("the folder line shows a target under or at the home folder from ~", () => {
  const under = createWith({ HOME: dir }, repo)
  assert.equal(under.status, 0, under.stderr)
  assert.match(under.stdout, /^ {2}✓ Folder +~\/sample-system$/m)
  rmSync(repo, { recursive: true, force: true })
  mkdirSync(repo)
  const at = createWith({ HOME: repo }, repo)
  assert.equal(at.status, 0, at.stderr)
  assert.match(at.stdout, /^ {2}✓ Folder +~$/m)
})

// macOS reaches its default TMPDIR through /var -> /private/var, so the home
// folder can be a symlink while the working folder comes back resolved (#184).
test("the folder line shows ~ when the home folder is reached through a symlink (#184)", () => {
  const home = path.join(dir, "home-link")
  symlinkSync(dir, home)
  const under = createWith({ HOME: home }, repo)
  assert.equal(under.status, 0, under.stderr)
  assert.match(under.stdout, /^ {2}✓ Folder +~\/sample-system$/m)
})

test("the folder line shows the full path when the home folder does not exist (#184)", () => {
  const run = createWith({ HOME: path.join(dir, "missing") }, repo)
  assert.equal(run.status, 0, run.stderr)
  assert.match(run.stdout, /^ {2}✓ Folder +\/.*sample-system$/m)
})
