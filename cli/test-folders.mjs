// The folders a cli/ test works in: this checkout, and a fresh temp folder
// for each test. Tests only; init removes cli/ from a created system.
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach } from "node:test"
import { fileURLToPath } from "node:url"

// The checkout the tests run against: the template a copy is made from.
export const ROOT = fileURLToPath(new URL("..", import.meta.url))

// Before each test, makes a folder named from `prefix` and hands it to `use`;
// after each, removes it.
export const tempDirEach = (prefix, use) => {
  let dir
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), prefix))
    use(dir)
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })
}
