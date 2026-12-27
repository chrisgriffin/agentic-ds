// What CI refuses in CLAUDE.md, which an agent reads in full every session, so
// the gate can say it first (#234): more bytes than the budget build-check.yml
// passes the shared workflow, or a line other than a table row over that
// workflow's 400 characters, counted in code points as it counts them.
import { readFileSync } from "node:fs"
import path from "node:path"

const LINE = 400

/** What is over a limit in the CLAUDE.md of the system at `root`, one line each. */
export function overLimits(root) {
  const read = file => readFileSync(path.join(root, file), "utf8")
  const budget = /^ *claude_md_budget: "?(\d+)/m.exec(
    read(".github/workflows/build-check.yml"),
  )?.[1]
  // With no budget the workflow checks neither.
  if (!budget) return []
  const text = read("CLAUDE.md")
  const bytes = Buffer.byteLength(text)
  return [
    ...(bytes > Number(budget)
      ? [`CLAUDE.md is ${bytes} bytes, over its budget of ${budget}`]
      : []),
    ...text.split("\n").flatMap((line, i) => {
      const length = [...line].length
      return length > LINE && !line.startsWith("|")
        ? [`CLAUDE.md:${i + 1} is ${length} characters, over ${LINE}`]
        : []
    }),
  ]
}
