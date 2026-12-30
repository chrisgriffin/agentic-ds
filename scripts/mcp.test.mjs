import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { createInterface } from "node:readline"
import { after, before, test } from "node:test"
import { fileURLToPath } from "node:url"

// npm run mcp: the design system's MCP server, spoken to over stdio as an
// agent's client would (#94).
const ROOT = fileURLToPath(new URL("..", import.meta.url))

let server
let next = 0
const waiting = new Map()
const request = (method, params) =>
  new Promise(resolve => {
    const id = ++next
    waiting.set(id, resolve)
    server.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
    )
  })
// A tool's answer: the JSON its one text item holds, and whether it is an error.
const call = async (name, args = {}) => {
  const { result } = await request("tools/call", { name, arguments: args })
  return { ...JSON.parse(result.content[0].text), isError: result.isError }
}

before(async () => {
  server = spawn(process.execPath, [path.join(ROOT, "scripts/mcp.mjs")], {
    cwd: ROOT,
    stdio: ["pipe", "pipe", "inherit"],
  })
  createInterface({ input: server.stdout }).on("line", line => {
    const message = JSON.parse(line)
    waiting.get(message.id)(message)
    waiting.delete(message.id)
  })
  const { result } = await request("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "test", version: "0" },
  })
  const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"))
  assert.equal(result.serverInfo.name, pkg.name)
})
after(() => server.stdin.end())

test("one server lists its own tools and design-delta's", async () => {
  const { result } = await request("tools/list")
  const names = result.tools.map(tool => tool.name)
  for (const name of ["get_component_usage", "get_theme_tokens", "get_rules"])
    assert.ok(names.includes(name), names.join(", "))
  for (const name of ["get_contract", "list_tokens", "get_findings"])
    assert.ok(names.includes(name), names.join(", "))
})

test("get_component_usage gives the folder, the exports and the stories", async () => {
  const usage = await call("get_component_usage", { id: "badge" })
  assert.equal(usage.isError, false)
  assert.equal(usage.importFrom, "components/badge")
  assert.deepEqual(usage.exports, {
    values: ["Badge"],
    types: ["BadgeProps"],
    starFrom: [],
  })
  assert.equal(usage.stories.file, "components/badge/badge.stories.tsx")
  assert.match(usage.stories.source, /export const Accent/)
})

test("an unknown component is an error that lists the known ones", async () => {
  const usage = await call("get_component_usage", { id: "../tokens" })
  assert.equal(usage.isError, true)
  assert.ok(usage.knownIds.includes("badge"), usage.knownIds)
})

test("get_theme_tokens gives a color a value per theme, and the rest one value", async () => {
  const { tokens, isError } = await call("get_theme_tokens", {
    prefix: "--ads-color-surface-primary-default",
  })
  assert.equal(isError, false)
  assert.equal(tokens.length, 1)
  assert.equal(tokens[0].category, "color")
  assert.notEqual(tokens[0].light, tokens[0].dark)
  const all = await call("get_theme_tokens")
  const radius = all.tokens.find(token => token.category === "radius")
  assert.equal(radius.light, radius.dark)
  assert.ok(
    all.tokens.every(({ name }) => name),
    "a primitive is listed",
  )
})

test("#266 get_theme_tokens gives a text style's parts, by CSS name", async () => {
  const { tokens } = await call("get_theme_tokens", {
    prefix: "--ads-typography-body-md",
  })
  assert.equal(tokens.length, 1)
  assert.equal(tokens[0].type, "typography")
  assert.match(tokens[0].parts["font-size"], /rem$/)
})

test("get_rules gives the invariants and the component folder's shape from CLAUDE.md", async () => {
  const { source, rules, isError } = await call("get_rules")
  assert.equal(isError, false)
  assert.equal(source, "CLAUDE.md")
  assert.match(rules, /^## Non-negotiable invariants/)
  assert.match(rules, /Token-first styling/)
  assert.match(rules, /## Component directory shape/)
  assert.doesNotMatch(rules, /## Agent layer/)
  assert.doesNotMatch(rules, /## Architecture/)
})

test("a design-delta tool is answered by design-delta", async () => {
  const answer = await call("get_contract", { id: "badge" })
  assert.equal(answer.isError, false)
  assert.equal(answer.file, "components/badge/badge.contract.json")
  assert.ok(answer.version.package, "design-delta's version")
})

test("an unknown tool is an error naming every tool, its own and design-delta's", async () => {
  const answer = await call("get_theme_token")
  assert.equal(answer.isError, true)
  for (const name of [
    "get_component_usage",
    "get_theme_tokens",
    "get_rules",
    "get_contract",
  ])
    assert.match(answer.error, new RegExp(`\\b${name}\\b`), answer.error)
})

// This checkout's server run against a fixture folder (MCP_ROOT), and what it
// answers to `messages` sent down stdin and then closed. The fixture holds a
// copy of package.json, CLAUDE.md and components/badge, then `files`;
// `delta` is a stand-in design-delta bin's source, if any, reached through
// `bin` (an object, or a string as a package may give it), in a package whose
// entry file is `entry`. With no `delta` the server finds none.
const runCopy = (
  messages,
  {
    delta,
    bin = { "design-delta": "src/cli/main.mjs" },
    entry = "src/index.mjs",
    files = {},
    env = {},
  } = {},
) => {
  const dir = mkdtempSync(path.join(tmpdir(), "mcp-"))
  try {
    for (const rel of ["package.json", "CLAUDE.md", "components/badge"])
      cpSync(path.join(ROOT, rel), path.join(dir, rel), { recursive: true })
    writeFileSync(path.join(dir, "end-wait.mjs"), END_WAIT)
    if (delta) {
      const pkg = path.join(dir, "node_modules/design-delta")
      mkdirSync(path.join(pkg, "src/cli"), { recursive: true })
      writeFileSync(
        path.join(pkg, "package.json"),
        JSON.stringify({
          name: "design-delta",
          type: "module",
          exports: { ".": `./${entry}` },
          bin,
        }),
      )
      mkdirSync(path.dirname(path.join(pkg, entry)), { recursive: true })
      writeFileSync(path.join(pkg, entry), "")
      writeFileSync(path.join(pkg, "src/cli/main.mjs"), delta)
    }
    for (const [rel, source] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
      writeFileSync(path.join(dir, rel), source)
    }
    const run = spawnSync(
      process.execPath,
      ["--import", "./end-wait.mjs", path.join(ROOT, "scripts/mcp.mjs")],
      {
        cwd: dir,
        input: `${messages.map(m => (typeof m === "string" ? m : JSON.stringify({ jsonrpc: "2.0", ...m }))).join("\n")}\n`,
        encoding: "utf8",
        timeout: 60_000,
        maxBuffer: 64 * 1024 * 1024,
        env: {
          ...process.env,
          MCP_ROOT: dir,
          MCP_DELTA_TIMEOUT_MS: String(DELTA_TIMEOUT_MS),
          ...env,
        },
      },
    )
    assert.equal(run.status, 0, `${run.error ?? ""} ${run.stderr}`)
    return run.stdout
      .trim()
      .split("\n")
      .map(line => JSON.parse(line))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
// A stand-in token-forge whose manifest build runs `body`.
const tokenForge = body => ({
  "tokens.config.mjs": 'export default { prefix: "ads" }',
  "node_modules/@chrisgriffinio/token-forge/package.json": JSON.stringify({
    type: "module",
    exports: "./index.mjs",
  }),
  "node_modules/@chrisgriffinio/token-forge/index.mjs": `export const buildManifest = async options => { ${body} }`,
})
const resultText = answer => JSON.parse(answer.result.content[0].text)

// The server's limit on design-delta, longer than any machine takes to start a
// stand-in, so a slow start is never read as a hang (#163). Not the server's own
// default, so a server that stopped reading the variable fails here.
const DELTA_TIMEOUT_MS = 31_000

// Ends the server's wait on design-delta when a stand-in says it will not
// answer (`hang()` writes the file), so a test of that wait never watches the
// clock (#163). It ends the first wait only: a server that asked a hung child
// again would sit out the real limit, and the run would time out (#107).
const END_WAIT = `
import { existsSync } from "node:fs"
import path from "node:path"
const { setTimeout, clearTimeout } = globalThis
const waits = new Map()
globalThis.setTimeout = (done, ms) => {
  const timer = setTimeout(done, ms)
  if (ms === ${DELTA_TIMEOUT_MS}) waits.set(timer, done)
  return timer
}
globalThis.clearTimeout = timer => {
  waits.delete(timer)
  clearTimeout(timer)
}
const watch = setInterval(() => {
  if (!existsSync(path.join(process.env.MCP_ROOT, "hung"))) return
  clearInterval(watch)
  for (const [timer, done] of waits) {
    globalThis.clearTimeout(timer)
    done()
  }
}, 10)
watch.unref()
`

// The handshake a client opens with, and the tools the server answers itself.
const HANDSHAKE = [
  { id: 1, method: "initialize", params: {} },
  { id: 2, method: "tools/list" },
]
const OWN_TOOLS = ["get_component_usage", "get_theme_tokens", "get_rules"]
// A tools/call request for `name`, with `args` as its arguments when given.
const callRequest = (id, name, args) => ({
  id,
  method: "tools/call",
  params: args ? { name, arguments: args } : { name },
})

// A fixture with no node_modules: design-delta cannot start there.
test("without design-delta its own tools still answer, and design-delta's say why not", () => {
  const [, list, rules, contract] = runCopy([
    ...HANDSHAKE,
    callRequest(3, "get_rules"),
    callRequest(4, "get_contract", { id: "badge" }),
  ])
  assert.deepEqual(
    list.result.tools.map(tool => tool.name),
    OWN_TOOLS,
  )
  assert.equal(rules.result.isError, false)
  assert.equal(contract.result.isError, true)
  assert.match(
    contract.result.content[0].text,
    /design-delta could not start: design-delta is not installed: run `npm install`/,
  )
})

// A stand-in design-delta server: answers the handshake with `onInit`'s source
// (`reply` in scope), tools/list with `onList`'s (`tools` in scope) and a
// tools/call with `onCall`'s, each run with `send`, `hang` and `message` in scope.
const fakeDelta = ({
  tools = [],
  onInit = "send(reply)",
  onList = 'send({ jsonrpc: "2.0", id: message.id, result: { tools } })',
  onCall,
}) => `
import { writeFileSync } from "node:fs"
import { createInterface } from "node:readline"
const hang = () => writeFileSync("hung", "")
const send = m => process.stdout.write(JSON.stringify(m) + "\\n")
const tools = ${JSON.stringify(tools)}
createInterface({ input: process.stdin }).on("line", line => {
  const message = JSON.parse(line)
  if (message.id === undefined) return
  if (message.method === "initialize") {
    const reply = { jsonrpc: "2.0", id: message.id, result: { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "fake", version: "0" } } }
    ${onInit}
  } else if (message.method === "tools/list") { ${onList} }
  else if (message.method === "tools/call") { ${onCall} }
})
`
const tool = name => ({
  name,
  description: name,
  inputSchema: { type: "object" },
})

test("a line that is not a JSON-RPC object is an Invalid Request, and the next one is answered", () => {
  const bad = [
    "null",
    "42",
    '"ping"',
    "true",
    "[]",
    '[{"jsonrpc":"2.0","id":1,"method":"ping"}]',
    "{}",
    '{"jsonrpc":"2.0","id":7}',
  ]
  const answers = runCopy([...bad, { id: 99, method: "ping" }])
  assert.equal(answers.length, bad.length + 1, JSON.stringify(answers))
  for (const [i, answer] of answers.slice(0, -1).entries()) {
    assert.equal(
      answer.error?.code,
      -32600,
      `${bad[i]} → ${JSON.stringify(answer)}`,
    )
    assert.equal(answer.id, bad[i].includes('"id":7') ? 7 : null)
  }
  assert.deepEqual(answers.at(-1), { jsonrpc: "2.0", id: 99, result: {} })
})

test("a design-delta that hangs on the handshake does not stop the own tools", () => {
  const [, list, rules, ping, contract] = runCopy(
    [
      ...HANDSHAKE,
      callRequest(3, "get_rules"),
      { id: 4, method: "ping" },
      callRequest(5, "get_contract", { id: "badge" }),
    ],
    { delta: fakeDelta({ onInit: "hang()", onCall: "" }) },
  )
  assert.deepEqual(
    list.result.tools.map(entry => entry.name),
    OWN_TOOLS,
  )
  assert.equal(rules.result.isError, false)
  assert.deepEqual(ping.result, {})
  assert.equal(contract.result.isError, true)
  assert.match(resultText(contract).error, /did not answer initialize/)
})

test("a design-delta call that hangs is an error, and the own tools still answer after it", () => {
  const [, list, slow, rules, ping] = runCopy(
    [
      ...HANDSHAKE,
      callRequest(3, "slow_tool"),
      callRequest(4, "get_rules"),
      { id: 5, method: "ping" },
    ],
    { delta: fakeDelta({ tools: [tool("slow_tool")], onCall: "hang()" }) },
  )
  assert.ok(list.result.tools.some(entry => entry.name === "slow_tool"))
  assert.equal(slow.result.isError, true)
  assert.match(
    resultText(slow).error,
    /did not answer tools\/call within 31000 ms/,
  )
  assert.equal(rules.result.isError, false)
  assert.deepEqual(ping.result, {})
})

test("#107 a hung design-delta costs one timeout, and later calls fail at once", () => {
  const [, , first, second, third, rules, ping] = runCopy(
    [
      ...HANDSHAKE,
      callRequest(3, "slow_tool"),
      callRequest(4, "slow_tool"),
      callRequest(5, "slow_tool"),
      callRequest(6, "get_rules"),
      { id: 7, method: "ping" },
    ],
    { delta: fakeDelta({ tools: [tool("slow_tool")], onCall: "hang()" }) },
  )
  assert.match(resultText(first).error, /did not answer tools\/call/)
  for (const later of [second, third]) {
    assert.equal(later.result.isError, true)
    assert.match(resultText(later).error, /unavailable/)
  }
  assert.equal(rules.result.isError, false)
  assert.deepEqual(ping.result, {})
})

test("#107 a manifest build that hangs is an error, and the server still answers after it", () => {
  const [tokens, ping] = runCopy(
    [
      { id: 1, method: "tools/call", params: { name: "get_theme_tokens" } },
      { id: 2, method: "ping" },
    ],
    {
      files: {
        ...tokenForge(
          "setInterval(() => {}, 1000); await new Promise(() => {})",
        ),
      },
      env: { MCP_MANIFEST_TIMEOUT_MS: "500" },
    },
  )
  assert.equal(tokens.result.isError, true)
  assert.match(resultText(tokens).error, /did not finish within 500 ms/)
  assert.deepEqual(ping.result, {})
})

// The stand-in exits at once and leaves its stdout to a process that writes
// the reply later: the child's `exit` comes before its stdout is drained.
test("a design-delta that exits before its stdout drains still has its reply read", () => {
  const big = "x".repeat(64 * 1024)
  const [, , answer] = runCopy(
    [
      { id: 1, method: "initialize", params: {} },
      { id: 2, method: "tools/list" },
      { id: 3, method: "tools/call", params: { name: "big_tool" } },
    ],
    {
      delta: `import { spawn } from "node:child_process"\n${fakeDelta({
        tools: [tool("big_tool")],
        onCall: `
          const line = JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: "x".repeat(${big.length}) }] } }) + "\\n"
          spawn(process.execPath, ["-e", "setTimeout(() => process.stdout.write(process.env.LINE), 300)"], { stdio: ["ignore", "inherit", "ignore"], env: { ...process.env, LINE: line } })
          process.exit(0)`,
      })}`,
    },
  )
  assert.equal(
    answer.result.isError,
    undefined,
    answer.result.content?.[0]?.text?.slice(0, 200),
  )
  assert.equal(answer.result.content[0].text, big)
})

test("#151 #163 a design-delta slow to start is waited for, not taken for one that hangs", () => {
  const [, list] = runCopy(HANDSHAKE, {
    delta: `${fakeDelta({ tools: [tool("late_tool")] })}
const until = Date.now() + 700
while (Date.now() < until);`,
  })
  assert.ok(list.result.tools.some(entry => entry.name === "late_tool"))
})

test("a design-delta tool named like an own tool is dropped, so tools/list names each tool once", () => {
  const [, list, rules] = runCopy(
    [
      { id: 1, method: "initialize", params: {} },
      { id: 2, method: "tools/list" },
      { id: 3, method: "tools/call", params: { name: "get_rules" } },
    ],
    {
      delta: fakeDelta({
        tools: [tool("get_rules"), tool("other_tool")],
        onCall: `send({ jsonrpc: "2.0", id: message.id, result: { content: [{ type: "text", text: "{}" }] } })`,
      }),
    },
  )
  const names = list.result.tools.map(entry => entry.name)
  assert.deepEqual(names, [
    "get_component_usage",
    "get_theme_tokens",
    "get_rules",
    "other_tool",
  ])
  assert.equal(resultText(rules).source, "CLAUDE.md")
})

test("without design-delta an unknown tool names the own tools and why design-delta's are missing", () => {
  const [answer] = runCopy([
    { id: 1, method: "tools/call", params: { name: "no_such_tool" } },
  ])
  const { error } = resultText(answer)
  assert.match(error, /unknown tool "no_such_tool"/)
  assert.match(error, /get_component_usage, get_theme_tokens, get_rules/)
  assert.match(error, /design-delta could not start/)
})

test("#228 get_component_usage answers for a composed part, from its parent's folder", () => {
  const ask = (id, component) => ({
    id,
    method: "tools/call",
    params: { name: "get_component_usage", arguments: { id: component } },
  })
  const [part, parent, unknown] = runCopy(
    [ask(1, "tag-label"), ask(2, "tag"), ask(3, "tag-lable")],
    {
      files: {
        "components/tag/index.ts": 'export { Tag } from "./tag"',
        "components/tag/tag.contract.json": "{}",
        "components/tag/tag-label.contract.json": "{}",
        "components/toolbar/index.ts": "",
        "components/toolbar/tag.contract.json": "{}",
        "components/tag/tag.stories.tsx": "export const Labelled = {}",
      },
    },
  ).map(resultText)
  assert.deepEqual(part, { ...parent, id: "tag-label", partOf: "tag" })
  assert.equal(part.importFrom, "components/tag")
  assert.equal(part.stories.file, "components/tag/tag.stories.tsx")
  assert.ok(!("partOf" in parent))
  assert.deepEqual(unknown, {
    error: 'no component "tag-lable"',
    knownIds: ["badge", "tag", "tag-label", "toolbar"],
  })
})

test("every component design-delta lists has an answer", async () => {
  const { components, nextCursor } = await call("list_components", {
    limit: 1000,
  })
  assert.ok(!nextCursor)
  for (const { id } of components)
    assert.ok((await call("get_component_usage", { id })).importFrom, id)
})

test("get_component_usage reads every export form an index.ts can use", () => {
  const index = [
    'export { Tag, type TagProps, } from "./tag"',
    'export { default as Chip, Pill as Lozenge } from "./chip"',
    'export type { ChipProps, PillProps as LozengeProps } from "./chip"',
    'export * from "./parts"',
    'export * as icons from "./icons"',
    'export type * from "./types"',
    "export const SIZES = []",
    "export function useTag() {}",
    "export async function loadTag() {}",
    "export class TagStore {}",
    "export enum Tone { Neutral }",
    "export type TagTone = string",
    "export interface TagTheme {}",
    "export default Tag",
  ].join("\n")
  const [answer] = runCopy(
    [
      {
        id: 1,
        method: "tools/call",
        params: { name: "get_component_usage", arguments: { id: "tag" } },
      },
    ],
    { files: { "components/tag/index.ts": index } },
  )
  const usage = resultText(answer)
  assert.equal(usage.stories, null)
  assert.deepEqual(usage.exports, {
    values: [
      "Tag",
      "Chip",
      "Lozenge",
      "SIZES",
      "useTag",
      "loadTag",
      "TagStore",
      "Tone",
      "default",
      "icons",
    ],
    types: ["TagProps", "ChipProps", "LozengeProps", "TagTone", "TagTheme"],
    starFrom: ["./parts", "./types"],
  })
})

test("every reply is written whole before the server ends, the last and largest included", () => {
  const usage = {
    method: "tools/call",
    params: { name: "get_component_usage", arguments: { id: "badge" } },
  }
  const messages = Array.from({ length: 40 }, (_, i) => ({
    id: i + 1,
    ...usage,
  }))
  const answers = runCopy(messages)
  assert.equal(answers.length, messages.length)
  assert.equal(answers.at(-1).id, messages.length)
  assert.match(resultText(answers.at(-1)).stories.source, /export const/)
  // process.exit after a write can truncate a pipe on macOS; the server lets
  // stdout drain instead.
  assert.doesNotMatch(
    readFileSync(path.join(ROOT, "scripts/mcp.mjs"), "utf8"),
    /process\.exit\(/,
  )
})

test("a blank line is skipped, a line that is not JSON is a parse error, and an unknown method is answered only when it has an id", () => {
  const answers = runCopy([
    "",
    "{",
    { method: "notifications/initialized" },
    { method: "no/such/method" },
    { id: 1, method: "no/such/method" },
    { id: 2, method: "tools/call", params: { name: "get_rules" } },
  ])
  assert.equal(answers.length, 3, JSON.stringify(answers))
  assert.deepEqual(answers[0], {
    jsonrpc: "2.0",
    id: null,
    error: { code: -32700, message: "not JSON" },
  })
  assert.deepEqual(answers[1], {
    jsonrpc: "2.0",
    id: 1,
    error: { code: -32601, message: 'unknown method "no/such/method"' },
  })
  assert.equal(answers[2].id, 2)
  assert.equal(resultText(answers[2]).source, "CLAUDE.md")
})

test("a request handle throws on is an internal error, and the server keeps answering", () => {
  const answers = runCopy([
    { id: 1, method: "tools/call", params: { name: { toString: 1 } } },
    { method: "tools/call", params: { name: { toString: 1 } } },
    { id: 2, method: "tools/call", params: { name: "get_rules" } },
  ])
  assert.equal(answers.length, 3, JSON.stringify(answers))
  for (const [answer, id] of [
    [answers[0], 1],
    [answers[1], null],
  ]) {
    assert.equal(answer.id, id)
    assert.equal(answer.error.code, -32603)
    assert.match(answer.error.message, /^Internal error: /)
  }
  assert.equal(answers[2].id, 2)
  assert.equal(resultText(answers[2]).source, "CLAUDE.md")
})

test("#266 get_theme_tokens answers while a contrast pair fails, so an agent can fix it", () => {
  const forge = import.meta.resolve("@chrisgriffinio/token-forge")
  const pair =
    '{ foreground: "color.fg.sample", background: "color.fg.sample" }'
  const white = { colorSpace: "srgb", components: [1, 1, 1] }
  const alias = "{color.white}"
  const [tokens] = runCopy(
    [{ id: 1, method: "tools/call", params: { name: "get_theme_tokens" } }],
    {
      files: {
        ...tokenForge(
          `return (await import(${JSON.stringify(forge)})).buildManifest(options)`,
        ),
        "tokens.config.mjs": `export default { prefix: "ads", contrast: [${pair}] }`,
        "tokens/json/primitives/color.json": JSON.stringify({
          color: { white: { $type: "color", $value: white } },
        }),
        "tokens/json/semantics/color.json": JSON.stringify({
          color: {
            fg: {
              sample: {
                $type: "color",
                $value: alias,
                $extensions: { mode: { light: alias, dark: alias } },
              },
            },
          },
        }),
      },
    },
  )
  const answer = resultText(tokens)
  assert.equal(tokens.result.isError, false, answer.error)
  assert.equal(answer.tokens[0].name, "--ads-color-fg-sample")
})

test("an own tool that cannot read what it needs is an error naming why", () => {
  const [rules, usage, tokens] = runCopy(
    [
      { id: 1, method: "tools/call", params: { name: "get_rules" } },
      {
        id: 2,
        method: "tools/call",
        params: { name: "get_component_usage", arguments: { id: "empty" } },
      },
      { id: 3, method: "tools/call", params: { name: "get_theme_tokens" } },
    ],
    {
      files: {
        "CLAUDE.md": "# Rules\n\n## Something else\n",
        "components/empty/empty.tsx": "",
        ...tokenForge('throw new Error("no token sources")'),
      },
    },
  )
  assert.equal(rules.result.isError, true)
  assert.match(resultText(rules).error, /CLAUDE\.md has no/)
  assert.equal(usage.result.isError, true)
  assert.match(resultText(usage).error, /ENOENT.*empty[/\\]index\.ts/)
  assert.equal(tokens.result.isError, true)
  assert.match(resultText(tokens).error, /no token sources/)
})

test("a design-delta bin given as a string is run, its stray lines are skipped, and its error answer is the call's error", () => {
  const [, list, answer] = runCopy(
    [
      { id: 1, method: "initialize", params: {} },
      { id: 2, method: "tools/list" },
      { id: 3, method: "tools/call", params: { name: "failing_tool" } },
    ],
    {
      bin: "src/cli/main.mjs",
      delta: fakeDelta({
        tools: [tool("failing_tool")],
        onInit: 'process.stdout.write("starting\\n"); send(reply)',
        onCall: `send({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: "contract not found" } })`,
      }),
    },
  )
  assert.ok(list.result.tools.some(entry => entry.name === "failing_tool"))
  assert.equal(answer.result.isError, true)
  assert.equal(resultText(answer).error, "contract not found")
})

test("#255 the server finds design-delta however deep its entry sits", () => {
  for (const entry of ["index.mjs", "dist/esm/src/index.mjs"]) {
    const [, list] = runCopy(HANDSHAKE, {
      entry,
      delta: fakeDelta({ tools: [tool("lent_tool")] }),
    })
    const names = list.result.tools.map(({ name }) => name)
    assert.ok(names.includes("lent_tool"), `${entry}: ${names.join(", ")}`)
  }
})

test("a design-delta whose tools/list has no result lends no tools", () => {
  const [, list] = runCopy(
    [
      { id: 1, method: "initialize", params: {} },
      { id: 2, method: "tools/list" },
    ],
    {
      delta: fakeDelta({
        onList: `send({ jsonrpc: "2.0", id: message.id })`,
      }),
    },
  )
  assert.deepEqual(
    list.result.tools.map(entry => entry.name),
    ["get_component_usage", "get_theme_tokens", "get_rules"],
  )
})

test("a design-delta that refuses the handshake, its tools/list, or exits during the handshake has its tools fail with its reason", () => {
  const contract = {
    id: 2,
    method: "tools/call",
    params: { name: "get_contract", arguments: { id: "badge" } },
  }
  const reasons = [
    [
      fakeDelta({
        onInit: `send({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: "unsupported protocol" } })`,
      }),
      /unsupported protocol/,
    ],
    [
      fakeDelta({
        onList: `send({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: "no tools today" } })`,
      }),
      /no tools today/,
    ],
    [
      fakeDelta({
        onInit:
          'process.stderr.write("config missing\\n"); process.exitCode = 3; process.stdin.destroy()',
      }),
      /design-delta mcp exited \(3\): config missing/,
    ],
  ]
  for (const [delta, reason] of reasons) {
    const [, answer] = runCopy(
      [{ id: 1, method: "initialize", params: {} }, contract],
      { delta },
    )
    assert.equal(answer.result.isError, true)
    assert.match(resultText(answer).error, reason)
  }
})
