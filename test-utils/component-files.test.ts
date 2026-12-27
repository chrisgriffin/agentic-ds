import { readdirSync } from "node:fs"
import path from "node:path"

import { describe, expect, test } from "vitest"

/**
 * Holds the shape of a component's folder (`CLAUDE.md` § Component directory
 * shape, #227): the component's seven files, three for each composed part, and
 * nothing else. A part is any `<component>-<part>` with a contract, a
 * stylesheet or a component file, so one that lacks any of the three fails too.
 */
const PART = [".tsx", ".module.css", ".contract.json"]
const COMPONENT = [...PART, ".stories.tsx", ".test.tsx", ".figma.tsx"]

/** What is wrong with the folder `name` holding `files`, one line each. */
const misshapen = (name: string, files: string[]) => {
  const own = [...COMPONENT.map(suffix => name + suffix), "index.ts"]
  const rest = files.filter(file => !own.includes(file))
  // `card-header.stories.tsx` is no part's file: a part's story is its parent's.
  const parts = new Set(
    rest
      .map(file => /^([a-z][a-z0-9-]*)(\.[a-z.]+)$/.exec(file))
      .filter(match => match && PART.includes(match[2]))
      .map(match => match![1])
      .filter(part => part.startsWith(`${name}-`)),
  )
  const wanted = [
    ...own,
    ...[...parts].flatMap(part => PART.map(suffix => part + suffix)),
  ]
  return [
    ...wanted
      .filter(file => !files.includes(file))
      .map(file => `components/${name}/${file} is missing`),
    ...files
      .filter(file => !wanted.includes(file))
      .map(file => `components/${name}/${file} is not a file a component has`),
  ]
}

const root = path.resolve("components")
// macOS writes .DS_Store into any folder someone opens, and the folder then
// outlives a component git has removed.
const filesOf = (name: string) =>
  readdirSync(path.join(root, name)).filter(file => file !== ".DS_Store")
const folders = readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .filter(name => filesOf(name).length)

test("components/ holds a component to check", () => {
  expect(folders).not.toEqual([])
})

test.each(folders)("components/%s holds every file it should, only", name => {
  expect(misshapen(name, filesOf(name))).toEqual([])
})

describe("misshapen", () => {
  const tag = [
    "index.ts",
    "tag.contract.json",
    "tag.figma.tsx",
    "tag.module.css",
    "tag.stories.tsx",
    "tag.test.tsx",
    "tag.tsx",
  ]
  const label = ["tag-label.contract.json", "tag-label.module.css"]

  const cases: [string, string[], string[]][] = [
    ["a whole component", tag, []],
    ["a whole part beside it", [...tag, ...label, "tag-label.tsx"], []],
    ...tag.map((gone): [string, string[], string[]] => [
      `no ${gone}`,
      tag.filter(file => file !== gone),
      [`components/tag/${gone} is missing`],
    ]),
    [
      "a part with no component file",
      [...tag, ...label],
      ["components/tag/tag-label.tsx is missing"],
    ],
    [
      "a file no component has",
      [...tag, ".notes.md", "avatar.tsx", "notes.md", "tag-label.stories.tsx"],
      [
        "components/tag/.notes.md is not a file a component has",
        "components/tag/avatar.tsx is not a file a component has",
        "components/tag/notes.md is not a file a component has",
        "components/tag/tag-label.stories.tsx is not a file a component has",
      ],
    ],
  ]
  test.each(cases)("%s", (_, files, found) => {
    expect(misshapen("tag", files)).toEqual(found)
  })
})
