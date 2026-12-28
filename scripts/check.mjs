// `npm run ds check`: the gate as `build / ci` runs it, every step of it
// (#154). `npm run verify` stops at the first step that fails; this runs the
// steps that script names, and Knip, and says which ones failed.
import { spawn } from "node:child_process"
import { readFileSync } from "node:fs"

// The version the shared workflow pins.
const KNIP = "npx --yes knip@6.46.1"
// The steps that only read the folder, which run together (#242). Any other has
// it to itself: the token build writes what these read, and the tests write
// files that Prettier and ESLint would read.
const READS =
  /^npm run (typecheck|prettier:check|lint|lint:styles|drift:verify)$/

// A step on its own is named as it starts, since the tests take a while; steps
// that run together are each named as they end.
const run = (step, _, group) =>
  new Promise(resolve => {
    const alone = group.length === 1
    if (alone) process.stdout.write(`${step} … `)
    const start = performance.now()
    const child = spawn(step, {
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    })
    let output = ""
    for (const stream of [child.stdout, child.stderr])
      stream.setEncoding("utf8").on("data", text => (output += text))
    child.on("close", code => {
      const seconds = ((performance.now() - start) / 1000).toFixed(1)
      const result = `${code === 0 ? "✓" : "✗"} ${seconds}s`
      console.log(alone ? result : `${step} … ${result}`)
      if (code !== 0) console.log(`\n${output}`)
      resolve(code === 0)
    })
  })

export async function check() {
  const { verify } = JSON.parse(readFileSync("package.json", "utf8")).scripts
  const steps = verify.split("&&").map(step => step.trim())
  const reads = steps.filter(step => READS.test(step))
  const at = reads.length ? steps.indexOf(reads[0]) : steps.length
  const alone = step => [step]
  const groups = [
    ...steps.slice(0, at).map(alone),
    [...reads, KNIP],
    ...steps
      .slice(at)
      .filter(step => !reads.includes(step))
      .map(alone),
  ]
  const failed = []
  for (const group of groups) {
    const passed = await Promise.all(group.map(run))
    failed.push(...group.filter((_, i) => !passed[i]))
  }
  const count = steps.length + 1
  console.log(
    failed.length
      ? `\n✗ ${failed.length} of ${count} steps failed: ${failed.join(", ")}`
      : `\n✓ all ${count} steps passed`,
  )
  return failed.length
}
