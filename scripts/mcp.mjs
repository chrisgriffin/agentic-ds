#!/usr/bin/env node
// npm run mcp: the design system's MCP server, on stdio (#94). It answers how
// to use the system (a component's usage, each token's value per theme, the
// rules) and passes every design-delta tool through, so an agent connects to
// one server. Newline-delimited JSON-RPC 2.0, as `design-delta mcp` speaks it;
// nothing but protocol lines goes to stdout, and nothing is written to disk.
// Every answer is read from disk when it is asked for, so none goes stale.
import { execFileSync, spawn } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { createInterface } from "node:readline"
import { fileURLToPath } from "node:url"

const PROTOCOL_VERSION = "2024-11-05"
// How long design-delta's server gets to answer the handshake or one call
// before the asker is told it did not, so a hung child never stops the queue.
// After one timeout the child is stopped and its tools fail at once (#107).
const DELTA_TIMEOUT_MS = Number(process.env.MCP_DELTA_TIMEOUT_MS) || 30_000
// How long get_theme_tokens's manifest build gets before it is an error.
const MANIFEST_TIMEOUT_MS =
  Number(process.env.MCP_MANIFEST_TIMEOUT_MS) || 30_000
// The system it answers for: this checkout, or MCP_ROOT, so the tests can run
// this file against a fixture folder (they point design-delta's resolution at
// it with a resolve hook; this file still resolves it from itself).
const root =
  process.env.MCP_ROOT ?? fileURLToPath(new URL("..", import.meta.url))
const read = rel => readFileSync(path.join(root, rel), "utf8")
const { name, version } = JSON.parse(read("package.json"))

const CONTRACT = ".contract.json"

const TOOLS = [
  {
    name: "get_component_usage",
    description:
      "How to use a component: the folder to import it from, the names its index.ts exports and its stories file, each story a working example. A composed part (<parent>-<part>) is answered from its parent's folder, which partOf names. Its props, anatomy and token bindings are get_contract's. Exports are read from `export { … }` and `export type { … }` lists (a name's own `type` and an `as` alias included), `export const`/`let`/`function`/`class`/`enum`, `export type`/`interface`, `export default` (as default) and `export * as`; an `export * from` is listed under starFrom, its names not followed.",
    inputSchema: {
      type: "object",
      properties: { id: { type: "string", description: "e.g. badge" } },
      required: ["id"],
    },
  },
  {
    name: "get_theme_tokens",
    description:
      "Every semantic token's value in the light and dark themes, read from the token sources. A stylesheet uses the token's name, never its value.",
    inputSchema: {
      type: "object",
      properties: {
        prefix: {
          type: "string",
          description: "e.g. --ads-color-surface-primary",
        },
      },
    },
  },
  {
    name: "get_rules",
    description:
      "The rules for working in this design system: its invariants and the shape of a component's folder, from CLAUDE.md.",
    inputSchema: { type: "object", properties: {} },
  },
]

// Every component's id and the folder it lives in. A composed part has a
// contract of its own in its parent's folder, and no folder (#228).
const components = () => {
  const folders = readdirSync(path.join(root, "components"), {
    withFileTypes: true,
  })
    .filter(entry => entry.isDirectory())
    .map(entry => entry.name)
  const parts = folders.flatMap(folder =>
    readdirSync(path.join(root, "components", folder))
      .filter(file => file.endsWith(CONTRACT))
      .map(file => [file.slice(0, -CONTRACT.length), folder]),
  )
  // A folder's own name last, so it always means that folder.
  const all = new Map([...parts, ...folders.map(name => [name, name])])
  return new Map([...all].sort())
}

// The names an index.ts exports, values and types apart: `export { A, type
// B, C as D }`, `export type { E }`, `export const F`, `export interface G`,
// `export default`, `export * as H from`, and the modules an `export * from` re-exports whole.
const exported = source => {
  const values = []
  const types = []
  const starFrom = []
  for (const [, isType, list] of source.matchAll(
    /^export\s+(type\s+)?\{([^}]*)\}/gm,
  ))
    for (const entry of list.split(",")) {
      const match = entry.trim().match(/^(type\s+)?(\S+)(?:\s+as\s+(\S+))?$/)
      if (!match) continue
      const [, ownType, local, alias] = match
      ;(isType || ownType ? types : values).push(alias ?? local)
    }
  for (const [, kind, id] of source.matchAll(
    /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(const|let|var|function\*?|class|enum|type|interface)\s+([A-Za-z_$][\w$]*)/gm,
  ))
    (kind === "type" || kind === "interface" ? types : values).push(id)
  // `export default function Name` is imported as the default, not as Name.
  if (/^export\s+default\b/m.test(source)) values.push("default")
  for (const [, ns, from] of source.matchAll(
    /^export\s+(?:type\s+)?\*\s*(?:as\s+([A-Za-z_$][\w$]*)\s+)?from\s+["']([^"']+)["']/gm,
  ))
    if (ns) values.push(ns)
    else starFrom.push(from)
  return { values, types, starFrom }
}

const sections = (text, headings) =>
  headings
    .map(
      heading =>
        text.match(
          new RegExp(`^## ${heading}\\n[\\s\\S]*?(?=^## |(?![\\s\\S]))`, "m"),
        )?.[0],
    )
    .filter(Boolean)
    .map(section => section.trim())

const own = {
  get_component_usage({ id }) {
    const known = components()
    const folder = known.get(id)
    if (!folder)
      return { error: `no component "${id}"`, knownIds: [...known.keys()] }
    const dir = `components/${folder}`
    const index = read(`${dir}/index.ts`)
    const stories = `${dir}/${folder}.stories.tsx`
    return {
      id,
      ...(folder !== id && { partOf: folder }),
      importFrom: dir,
      exports: exported(index),
      stories: existsSync(path.join(root, stories))
        ? { file: stories, source: read(stories) }
        : null,
    }
  },
  // A fresh node each call: an import here would be cached, and an edited
  // token source would not be read.
  get_theme_tokens({ prefix } = {}) {
    let built
    try {
      built = execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          'import m from "./tokens/scripts/build-manifest.mjs"; process.stdout.write(JSON.stringify(m))',
        ],
        {
          cwd: root,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
          timeout: MANIFEST_TIMEOUT_MS,
        },
      )
    } catch (error) {
      if (error.code !== "ETIMEDOUT") throw error
      return {
        error: `the token manifest build did not finish within ${MANIFEST_TIMEOUT_MS} ms`,
      }
    }
    const manifest = JSON.parse(built)
    // The manifest keeps colors, the tokens that change with the theme, in
    // its themes, and every other semantic token, one value, in semantic.
    const colors = Object.keys(manifest.themes.light).map(name => ({
      name,
      category: "color",
      type: "color",
      light: manifest.themes.light[name],
      dark: manifest.themes.dark[name],
    }))
    const rest = manifest.semantic.map(({ name, category, type, value }) => ({
      name,
      category,
      type,
      light: value,
      dark: value,
    }))
    const tokens = [...colors, ...rest].filter(
      token => !prefix || token.name.startsWith(prefix),
    )
    return { tokens, count: tokens.length }
  },
  get_rules() {
    const found = sections(read("CLAUDE.md"), [
      "Non-negotiable invariants",
      "Component directory shape",
    ])
    return found.length
      ? { source: "CLAUDE.md", rules: found.join("\n\n") }
      : {
          error:
            'CLAUDE.md has no "Non-negotiable invariants" or "Component directory shape" section',
        }
  },
}

// design-delta's own server, run behind this one: its module is not in its
// package's exports, so it is reached through its bin, as an agent would.
let delta
let child
const startDelta = () =>
  (delta ??= new Promise(resolve => {
    const waiting = new Map()
    let next = 0
    let failed
    const ask = (method, params) =>
      new Promise(answer => {
        if (failed) return answer({ error: { code: -32603, message: failed } })
        const id = ++next
        const timer = setTimeout(() => {
          waiting.delete(id)
          const message = `design-delta mcp did not answer ${method} within ${DELTA_TIMEOUT_MS} ms`
          answer({ error: { code: -32603, message } })
          // A child that hung once is not asked again: each later call would
          // wait out the full timeout too, holding the queue behind it.
          fail(
            `${message}, so its tools are unavailable until this server restarts`,
          )
          child.kill()
        }, DELTA_TIMEOUT_MS)
        timer.unref()
        waiting.set(id, message => {
          clearTimeout(timer)
          answer(message)
        })
        child.stdin.write(
          `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
        )
      })
    const fail = message => {
      failed ??= message
      for (const answer of waiting.values())
        answer({ error: { code: -32603, message: failed } })
      waiting.clear()
    }
    const unavailable = () => failed
    try {
      const pkgRoot = fileURLToPath(
        new URL("..", import.meta.resolve("design-delta")),
      )
      const { bin } = JSON.parse(
        readFileSync(path.join(pkgRoot, "package.json"), "utf8"),
      )
      const main = typeof bin === "string" ? bin : bin["design-delta"]
      child = spawn(process.execPath, [path.join(pkgRoot, main), "mcp"], {
        cwd: root,
        stdio: ["pipe", "pipe", "pipe"],
      })
    } catch (error) {
      failed = `design-delta could not start: ${error.message}`
      return resolve({ ask, tools: [], unavailable })
    }
    let stderr = ""
    child.stderr.on("data", chunk => (stderr += chunk))
    child.on("error", error =>
      fail(`design-delta could not start: ${error.message}`),
    )
    // `close`, not `exit`: it waits for the child's stdout to drain, so a reply
    // already written is read before the pending asks are failed.
    child.on("close", code =>
      fail(
        `design-delta mcp exited (${code})${stderr ? `: ${stderr.trim()}` : ""}`,
      ),
    )
    child.stdin.on("error", () => {})
    createInterface({ input: child.stdout }).on("line", line => {
      let message
      try {
        message = JSON.parse(line)
      } catch {
        return
      }
      waiting.get(message.id)?.(message)
      waiting.delete(message.id)
    })
    process.on("exit", () => child.kill())
    ask("initialize", {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name, version },
    }).then(async init => {
      // A handshake that failed or timed out leaves a child that cannot be
      // trusted to answer: every later ask fails at once with the reason.
      const stop = message => {
        fail(message)
        child.kill()
        resolve({ ask, tools: [], unavailable })
      }
      if (init.error) return stop(init.error.message)
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
      )
      const list = await ask("tools/list", {})
      if (list.error) return stop(list.error.message)
      // An own tool's name wins: a child tool of the same name is dropped.
      const tools = (list.result?.tools ?? []).filter(
        tool => !Object.hasOwn(own, tool.name),
      )
      resolve({ ask, tools, unavailable })
    })
  }))

const reply = (id, result) => ({ jsonrpc: "2.0", id, result })
const failure = (id, code, message) => ({
  jsonrpc: "2.0",
  id,
  error: { code, message },
})
const text = result => ({
  content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
  isError: Boolean(result.error),
})

const isObject = value =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const handle = async message => {
  // null, a number, a string, a boolean or an array is not a request.
  if (!isObject(message))
    return failure(null, -32600, "Invalid Request: not a JSON-RPC object")
  const { id, method, params } = message
  const notification = id === undefined || id === null
  if (typeof method === "string" && method.startsWith("notifications/"))
    return null
  // A request with no method is answered even with no id, as JSON-RPC 2.0
  // says: its id could not be read, so the error's is null.
  if (typeof method !== "string")
    return failure(
      notification ? null : id,
      -32600,
      "Invalid Request: no method",
    )
  switch (method) {
    case "initialize":
      startDelta()
      return reply(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name, version },
      })
    case "ping":
      return reply(id, {})
    case "tools/list":
      return reply(id, { tools: [...TOOLS, ...(await startDelta()).tools] })
    case "tools/call": {
      const tool = params?.name
      if (Object.hasOwn(own, tool)) {
        try {
          return reply(id, text(own[tool](params.arguments ?? {})))
        } catch (error) {
          return reply(id, text({ error: error.message }))
        }
      }
      const { ask, tools, unavailable } = await startDelta()
      if (!tools.some(entry => entry.name === tool)) {
        const known = [...TOOLS, ...tools].map(entry => entry.name).join(", ")
        const why = unavailable()
          ? `; design-delta's tools are unavailable: ${unavailable()}`
          : ""
        return reply(
          id,
          text({ error: `unknown tool "${tool}" (known: ${known})${why}` }),
        )
      }
      const answer = await ask("tools/call", params)
      return answer.error
        ? reply(id, text({ error: answer.error.message }))
        : reply(id, answer.result)
    }
    default:
      return notification
        ? null
        : failure(id, -32601, `unknown method "${method}"`)
  }
}

// Answers go out in the order requests came in.
let queue = Promise.resolve()
createInterface({ input: process.stdin })
  .on("line", line => {
    if (!line.trim()) return
    queue = queue.then(async () => {
      let message
      try {
        message = JSON.parse(line)
      } catch {
        return process.stdout.write(
          `${JSON.stringify(failure(null, -32700, "not JSON"))}\n`,
        )
      }
      // Whatever handle throws is answered, never left to kill the server;
      // handle answers a message that is not an object without throwing.
      let response
      try {
        response = await handle(message)
      } catch (error) {
        const id = message.id ?? null
        response = failure(id, -32603, `Internal error: ${error.message}`)
      }
      if (response) process.stdout.write(`${JSON.stringify(response)}\n`)
    })
  })
  // No process.exit: it can cut off a reply still being written to a pipe.
  // Stopping the child lets the process end once stdout has drained.
  .on("close", () =>
    queue.then(() => {
      process.exitCode = 0
      child?.kill()
    }),
  )
