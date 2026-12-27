// `npm run ds check`: the gate as `build / ci` runs it, every step of it
// (#154). `npm run verify` stops at the first step that fails; this runs the
// steps that script names, then Knip, and says which ones failed.
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"

// The version the shared workflow pins.
const KNIP = "npx --yes knip@6.46.1"

export function check() {
  const { verify } = JSON.parse(readFileSync("package.json", "utf8")).scripts
  const steps = [...verify.split("&&").map(step => step.trim()), KNIP]
  // One at a time: the tests write files that Prettier and ESLint would read.
  const failed = steps.filter(step => {
    const start = performance.now()
    process.stdout.write(`${step} … `)
    const { status, stdout, stderr } = spawnSync(step, {
      shell: true,
      encoding: "utf8",
      maxBuffer: Infinity,
    })
    const seconds = ((performance.now() - start) / 1000).toFixed(1)
    console.log(`${status === 0 ? "✓" : "✗"} ${seconds}s`)
    if (status !== 0) console.log(`\n${stdout}${stderr}`)
    return status !== 0
  })
  console.log(
    failed.length
      ? `\n✗ ${failed.length} of ${steps.length} steps failed: ${failed.join(", ")}`
      : `\n✓ all ${steps.length} steps passed`,
  )
  return failed.length
}
