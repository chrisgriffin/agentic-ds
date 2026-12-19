import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

// docs/releasing.md's one-time GitHub setup names the checks a copy's ruleset
// requires (#73). They must be exactly the pull-request CI jobs a copy keeps:
// a ruleset requiring a check nothing runs blocks every merge.

const root = new URL("../", import.meta.url)
const read = p => readFileSync(new URL(p, root), "utf8")
// The workflow init removes from every copy that runs pull-request CI.
const REMOVED = new Set(["init-check.yml"])

test("#73 the setup in docs/releasing.md names every pull-request check a copy keeps", () => {
  const setup = read("docs/releasing.md")
    .split(/^## /m)
    .find(s => s.startsWith("Setting up on GitHub"))
  assert.ok(setup, 'docs/releasing.md has no "Setting up on GitHub" section')
  const named = [...setup.matchAll(/`([a-z-]+) \/ ci`/g)].map(m => m[1]).sort()

  const dir = ".github/workflows/"
  const kept = []
  for (const f of readdirSync(new URL(dir, root))) {
    if (!f.endsWith(".yml") || REMOVED.has(f)) continue
    const yml = read(dir + f)
    if (!/^ {2}pull_request:/m.test(yml)) continue
    // Each top-level job, with the lines under it.
    for (const [, job, body] of yml.matchAll(
      /^ {2}([a-z-]+):\n((?: {4}.*\n|\n)*)/gm,
    ))
      if (/^ {4}uses: \S+\/_reusable-node-ci\.yml@/m.test(body)) kept.push(job)
  }
  kept.sort()

  assert.ok(kept.length >= 2, `only ${kept.join(", ")} found`)
  assert.deepEqual(named, kept)
})

test("#73 the setup in docs/releasing.md names every secret and human merge a copy's release needs", () => {
  const setup = read("docs/releasing.md")
    .split(/^## /m)
    .find(s => s.startsWith("Setting up on GitHub"))
  // The release workflows every copy keeps, whether or not it is made with --fleet.
  for (const f of ["release-pr.yml", "sync-main-to-develop.yml"]) {
    const yml = read(".github/workflows/" + f)
    for (const [, secret] of yml.matchAll(/\bsecrets\.([A-Z_]+)/g))
      assert.ok(setup.includes(`\`${secret}\``), `${f} passes ${secret}`)
  }
  // develop's ruleset refuses sync-main-to-develop's push, which then opens a PR.
  assert.match(setup, /`sync\/main-to-develop-\*` PR/)
  assert.doesNotMatch(setup, /only human step/)
})

// Step 3 of the setup turns Pages on for deploy-pages.yml, a stub on the shared
// Pages body building the same Storybook storybook-check.yml builds (#182).
test("#182 deploy-pages.yml is a stub on the shared Pages body, building the Storybook", () => {
  const yml = read(".github/workflows/deploy-pages.yml")
  assert.match(
    yml,
    /^ {4}uses: chrisgriffin\/workflows\/\.github\/workflows\/_reusable-deploy-pages\.yml@develop$/m,
  )
  assert.match(
    yml,
    /^ {6}build_command: npm run build:tokens && npm run build-storybook$/m,
  )
  assert.match(yml, /^ {6}path: storybook-static$/m)
  for (const grant of ["contents: read", "pages: write", "id-token: write"])
    assert.match(yml, new RegExp(`^ {6}${grant}$`, "m"), grant)
  assert.match(
    yml,
    /^concurrency:\n {2}group: pages\n {2}cancel-in-progress: false$/m,
  )
  assert.doesNotMatch(yml, /runs-on|steps:/, "a job of its own")
  assert.match(
    read("docs/releasing.md")
      .split(/^## /m)
      .find(s => s.startsWith("Setting up on GitHub")),
    /`deploy-pages\.yml`/,
  )
})

// The shared Node CI body's copied-code check is on by default; it runs in
// `build` alone, so a pull request scans once and reports a copy once (#190).
test("#190 the copied-code check runs in the build job and no other", () => {
  const dir = ".github/workflows/"
  const jobs = {}
  for (const f of readdirSync(new URL(dir, root))) {
    if (!f.endsWith(".yml")) continue
    const yml = read(dir + f)
    if (!/^ {2}pull_request:/m.test(yml)) continue
    for (const [, job, body] of yml.matchAll(
      /^ {2}([a-z-]+):\n((?: {4}.*\n|\n)*)/gm,
    ))
      if (/^ {4}uses: \S+\/_reusable-node-ci\.yml@/m.test(body))
        jobs[job] = /^ {6}jscpd: false$/m.test(body)
  }
  assert.deepEqual(Object.keys(jobs).sort(), ["build", "init", "storybook"])
  for (const [job, off] of Object.entries(jobs))
    assert.equal(off, job !== "build", `${job} passes jscpd: false`)
})
