// The reader the contrast and focus-ring checks share: what it models, and
// that it throws on anything else, so neither check skips a rule in silence.
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { builtContracts, parseRules, PLACEHOLDER } from "./component-rules.mjs"

test("a class and its nested states are rules, a state list one rule per state", () => {
  const css = `/* a { b: c } */
.tab { color: var(--fg);
  &:hover, &:active { color: var(--on) } }`
  assert.deepEqual(parseRules(css), [
    { cls: "tab", state: null, decls: { color: "var(--fg)" } },
    { cls: "tab", state: "hover", decls: { color: "var(--on)" } },
    { cls: "tab", state: "active", decls: { color: "var(--on)" } },
  ])
})

test("#241 a field's placeholder is a rule, and any other pseudo-element throws", () => {
  assert.deepEqual(
    parseRules(".field { &::placeholder { color: var(--muted); } }"),
    [
      { cls: "field", state: null, decls: {} },
      { cls: "field", state: PLACEHOLDER, decls: { color: "var(--muted)" } },
    ],
  )
  assert.throws(
    () => parseRules(".field { &::before { color: var(--muted); } }"),
    /cannot model selector "&::before"/,
  )
})

test("a selector or a declaration it does not model throws, naming it", () => {
  for (const [css, named] of [
    ["button { color: red; }", /cannot model selector "button"/],
    [".a .b { color: red; }", /cannot model selector "\.a \.b"/],
    ["@media print { .a { color: red; } }", /selector "@media print"/],
    [".a { &:hover { &:focus { color: red; } } }", /selector "&:focus"/],
    [".a { color }", /cannot read "color"/],
    ["color: red;", /cannot read "color: red"/],
  ])
    assert.throws(() => parseRules(css), named)
})

test("a contract is read with its stylesheet, one with none as empty, and one with no code left out", t => {
  const root = mkdtempSync(path.join(tmpdir(), "component-rules-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  mkdirSync(path.join(root, "components/tab"), { recursive: true })
  const write = (file, text) =>
    writeFileSync(path.join(root, "components/tab", file), text)
  const contract = (id, sources) =>
    write(`${id}.contract.json`, JSON.stringify({ id, sources }))
  write("tab.module.css", ".tab {}")
  contract("tab", { code: { styles: "components/tab/tab.module.css" } })
  contract("bare", { code: {} })
  contract("planned", {})
  assert.deepEqual(
    builtContracts(pathToFileURL(`${root}/components/`)).map(
      ({ file, contract, css }) => [file, contract.id, css],
    ),
    [
      ["tab/bare.contract.json", "bare", ""],
      ["tab/tab.contract.json", "tab", ".tab {}"],
    ],
  )
})
