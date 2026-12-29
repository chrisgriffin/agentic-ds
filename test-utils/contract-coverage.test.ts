// @vitest-environment node

import { spawnSync } from "node:child_process"
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"
import { afterEach, beforeEach, expect, test } from "vitest"

import { installed, installIn } from "../scripts/test-system.mjs"

/**
 * Holds CLAUDE.md invariant 2 at the gate: a component no contract references
 * fails `drift:verify`, so it fails `npm run verify`. The engine's
 * `coverage/uncontracted-component` rule finds it; `design-delta.json` raises
 * that rule from its default `warn` to `error`, and this test fails if the
 * entry is lowered or removed, or the rule is renamed upstream.
 *
 * It asks the engine itself rather than reading the config: it copies the
 * project's config, components and tokens into a temp directory, adds a
 * component with no contract there, and runs the installed `design-delta`
 * against that copy. The fixture never lands in `components/`, where the
 * a11y coverage test would see a folder with no test file.
 *
 * It holds the token side the same way: a component-tier token nothing uses
 * fails `drift:verify` (`tokens/component-token-unreferenced`). That fixture's
 * value is a literal color, so it leans on no project token a copy may rename
 * or delete; an alias that does not resolve is dropped and would pass.
 *
 * It holds the rest of the invariant on fixture components (`writeProbes`):
 * each drift from a contract is an error under the rule that names it (#140,
 * #141, #142). And it holds the engine to reading every token this project's
 * own component stylesheets bind: each is swapped for a name no token has, and
 * one no finding reports back was never compared (`unread`).
 *
 * It also holds the typecheck to the gate tests: it fails when either
 * `test-utils/*.test.ts` file leaves the program `npm run typecheck` checks.
 */
const ROOT = fileURLToPath(new URL("..", import.meta.url))
const BIN = installed(".bin/design-delta") ?? "design-delta is not installed"
const RULE = "coverage/uncontracted-component"
const FIXTURE = "components/no-contract/no-contract.tsx"

let temp: string
let project: string

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), "contract-coverage-"))
  project = installIn(temp)
  cpSync(join(ROOT, "design-delta.json"), join(project, "design-delta.json"))
  for (const dir of ["components", "tokens"]) {
    cpSync(join(ROOT, dir), join(project, dir), { recursive: true })
  }
  mkdirSync(join(project, "components", "no-contract"))
  writeFileSync(
    join(project, FIXTURE),
    "export const NoContract = () => <p>no contract</p>\n",
  )
})

afterEach(() => {
  rmSync(temp, { recursive: true, force: true })
})

const run = (...args: string[]) =>
  spawnSync(BIN, args, { cwd: project, encoding: "utf8" })

type Finding = { ruleId: string; severity: string; entity: string }

test("a component with no contract fails the gate", () => {
  const audit = run("audit", "--json")
  const findings = (JSON.parse(audit.stdout) as { findings: Finding[] })
    .findings
  expect(
    findings.find(f => f.ruleId === RULE && f.entity === FIXTURE)?.severity,
    `${RULE} on ${FIXTURE}`,
  ).toBe("error")

  const verify = run("verify")
  expect(verify.status, verify.stdout + verify.stderr).not.toBe(0)
  expect(verify.stdout).toContain(`${RULE}  ${FIXTURE}`)
}, 60_000)

// The engine reads `tokens/json`'s folders as tiers by default, and fails on a
// token in the component one that nothing uses.
test("an unused component token fails the gate", () => {
  rmSync(join(project, "components", "no-contract"), { recursive: true })
  const tier = join(project, "tokens", "json", "components")
  mkdirSync(tier, { recursive: true })
  writeFileSync(
    join(tier, "no-contract.json"),
    JSON.stringify({
      "no-contract": {
        bg: {
          $type: "color",
          $value: { colorSpace: "srgb", components: [1, 1, 1], alpha: 1 },
        },
      },
    }),
  )

  const verify = run("verify")
  expect(verify.status, verify.stdout + verify.stderr).not.toBe(0)
  expect(verify.stdout).toContain(
    "tokens/component-token-unreferenced  no-contract.bg",
  )
}, 60_000)

// Components whose contract, code and stylesheet agree but for one edit each,
// over tokens of their own, so a copy that renames or deletes a project token
// or component changes nothing here. All of them go in one project, for one
// engine run.
const { cssVarPrefix } = (
  JSON.parse(readFileSync(join(ROOT, "design-delta.json"), "utf8")) as {
    conventions: { cssVarPrefix: string }
  }
).conventions
const probeVar = (step: number) => `var(${cssVarPrefix}probe-s${step})`

const probeFiles = (id: string) => {
  const name = id.replace("p", "P")
  return {
    tsx: `import styles from "./${id}.module.css"

export interface ${name}Props {
  children: string
  size?: "sm" | "lg"
}

export function ${name}({ children, size = "sm" }: ${name}Props) {
  return (
    <button className={[styles.probe, styles[size]].join(" ")}>{children}</button>
  )
}
`,
    "module.css": `.probe {
  padding-block: ${probeVar(1)};
  padding-inline: ${probeVar(2)};

  &:hover {
    padding-block: ${probeVar(2)};
  }
}

.lg {
  padding-block: ${probeVar(3)};
}
`,
    "contract.json": JSON.stringify({
      id,
      title: name,
      sources: {
        code: {
          path: `components/${id}/${id}.tsx`,
          styles: `components/${id}/${id}.module.css`,
        },
      },
      props: {
        children: { type: "string" },
        size: {
          type: "enum",
          values: ["sm", "lg"],
          default: "sm",
          required: false,
        },
        state: { type: "enum", values: ["resting", "hover"], code: "none" },
      },
      anatomy: {
        root: {
          type: "container",
          element: "button",
          codeClass: "probe",
          content: { $prop: "children" },
        },
      },
      styles: {
        root: {
          base: {
            padding: {
              block: { token: "probe.s1" },
              inline: { token: "probe.s2" },
            },
          },
          variants: [
            { when: { size: "lg" }, padding: { block: { token: "probe.s3" } } },
            {
              when: { state: "hover" },
              padding: { block: { token: "probe.s2" } },
            },
          ],
        },
      },
    }),
  }
}

type Edit = {
  file: keyof ReturnType<typeof probeFiles>
  from: string
  to: string
}

/** Writes `probe0`, `probe1`… in place of the no-contract fixture, one per edit. */
const writeProbes = (edits: (Edit | undefined)[]) => {
  rmSync(join(project, "components", "no-contract"), { recursive: true })
  writeFileSync(
    join(project, "tokens/json/semantics/probe.json"),
    JSON.stringify({
      probe: Object.fromEntries(
        [1, 2, 3].map(value => [
          `s${value}`,
          { $type: "dimension", $value: { value, unit: "px" } },
        ]),
      ),
    }),
  )
  edits.forEach((edit, index) => {
    const id = `probe${index}`
    mkdirSync(join(project, "components", id))
    for (const [file, source] of Object.entries(probeFiles(id))) {
      const text =
        file === edit?.file ? source.replace(edit.from, edit.to) : source
      if (file === edit?.file) expect(text, edit.from).not.toBe(source)
      writeFileSync(join(project, "components", id, `${id}.${file}`), text)
    }
  })
}

type Audit = {
  findings: (Finding & {
    data?: { mismatches?: { foundVar: string }[]; vars?: string[] }
  })[]
}
const auditProject = () =>
  (JSON.parse(run("audit", "--json").stdout) as Audit).findings

const css = (from: string, to: string): Edit => ({
  file: "module.css",
  from,
  to,
})
const DRIFT: [string, string, Edit][] = [
  [
    "a prop the contract does not declare",
    "components/prop-unexpected",
    {
      file: "tsx",
      from: "children: string\n",
      to: "children: string\n  loading?: boolean\n",
    },
  ],
  [
    "a wrong base padding token",
    "styles/token-mismatch",
    css(`padding-block: ${probeVar(1)}`, `padding-block: ${probeVar(3)}`),
  ],
  [
    "a wrong :hover token",
    "styles/token-mismatch",
    css(
      `    padding-block: ${probeVar(2)}`,
      `    padding-block: ${probeVar(1)}`,
    ),
  ],
  [
    "a state's rule that is gone",
    "styles/variant-unmapped",
    css("&:hover", "&:focus"),
  ],
  [
    "a property the contract does not declare",
    "styles/binding-unexpected",
    css("  padding-inline", `  gap: ${probeVar(1)};\n  padding-inline`),
  ],
  [
    "a literal where the contract names a token",
    "styles/raw-value",
    css(`padding-block: ${probeVar(1)}`, "padding-block: 5px"),
  ],
  [
    "a stylesheet the contract does not name",
    "styles/styling-unread",
    {
      file: "contract.json",
      from: '"styles":"components',
      to: '"_styles":"components',
    },
  ],
]

test("#140 #141 #142 each drift from a contract is an error, which fails the gate, and no drift is none", () => {
  writeProbes([...DRIFT.map(([, , edit]) => edit), undefined])
  const errors = auditProject()
    .filter(f => f.severity === "error" && f.entity.startsWith("probe"))
    .map(f => `${f.entity.replace(".root", "")} ${f.ruleId}`)
  expect([...new Set(errors)]).toEqual(
    expect.arrayContaining(DRIFT.map(([, rule], i) => `probe${i} ${rule}`)),
  )
  expect(errors.filter(e => e.startsWith(`probe${DRIFT.length} `))).toEqual([])
}, 60_000)

// The CSS properties the engine reads for a contract's style fields. One it has
// no field for (`outline-color`, `border-bottom-color`) is left out: no contract
// could bind it.
const EDGE = "(-(block|inline)(-(start|end))?)?"
const PHYSICAL = "top|right|bottom|left"
const READ = new RegExp(
  `^(${[
    `(padding|margin)(${EDGE}|-(${PHYSICAL}))`,
    `inset${EDGE}|${PHYSICAL}`,
    `border(${EDGE}-width|(-(start|end)-(start|end))?-radius|-color)?`,
    "background(-color)?|color|((row|column)-)?gap|max-width",
    "font(-(family|size|weight))?|line-height",
  ].join("|")})$`,
)
// The states it can bind, each under `when: { state }`. A rule for any other
// (`:focus-within`) is left out the same way.
const STATES = /^&:(hover|active|focus|focus-visible|disabled|checked)$/

/** `css` with no comments, and a nested rule per selector of a list. */
const oneRulePerState = (css: string) =>
  css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(&:[^{};]+)\{([^{}]*)\}/g, (_, selectors: string, body: string) =>
      selectors
        .split(",")
        .map(selector => selector.trim())
        .map(selector =>
          STATES.test(selector) ? `${selector} {${body}}` : `${selector} {}`,
        )
        .join("\n"),
    )

/**
 * What the engine passes over in `project`: each token a component stylesheet
 * binds where a contract could, that is never compared (every one is swapped
 * for a name no token has, and a compared one comes back in a finding), and
 * each element a contract gives styles that has no class to compare them with.
 */
const unread = () => {
  const swapped = new Map<string, string>()
  const styled = new Set<string>()
  const root = join(project, "components")
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (file.endsWith(".contract.json")) {
      const { id, styles = {} } = JSON.parse(
        readFileSync(join(root, file), "utf8"),
      ) as { id: string; styles?: object }
      for (const element of Object.keys(styles)) styled.add(`${id}.${element}`)
    }
    if (!file.endsWith(".module.css")) continue
    const source = readFileSync(join(root, file), "utf8")
    writeFileSync(
      join(root, file),
      oneRulePerState(source).replace(
        /([\w-]+)(\s*:\s*)([^;{}]+)/g,
        (declaration, property: string, colon: string, value: string) =>
          READ.test(property)
            ? property +
              colon +
              value.replace(/--[\w-]+/g, name => {
                const swap = `${cssVarPrefix}unread-${swapped.size}`
                swapped.set(swap, `${file}: ${property}: ${name}`)
                return swap
              })
            : declaration,
      ),
    )
  }
  const findings = auditProject()
  for (const { data } of findings)
    for (const name of [
      ...(data?.mismatches ?? []).map(slot => slot.foundVar),
      ...(data?.vars ?? []),
    ])
      swapped.delete(name)
  return [
    ...swapped.values(),
    ...findings
      .filter(f => f.ruleId === "styles/element-unmapped")
      .filter(f => styled.has(f.entity))
      .map(f => `${f.entity}: no class`),
  ]
}

/** A second element with no class of its own, `styles` opening as given. */
const label = (styles: string): Edit => ({
  file: "contract.json",
  from: '"content":{"$prop":"children"}}},"styles":{',
  to: `"children":["label"]},"label":{"type":"text","element":"span"}},${styles}`,
})

// The engine passes over probes 1 to 6 in silence, or as a note, and only this
// finds them: the components' own bindings must not be among them.
test("#141 #142 the engine compares every token a component stylesheet binds", () => {
  const step1 = `padding-block: ${probeVar(1)}`
  writeProbes([
    undefined,
    css(
      `${step1};\n  padding-inline: ${probeVar(2)}`,
      `padding: ${probeVar(1)} ${probeVar(2)}`,
    ),
    css(step1, `padding-block: calc(${probeVar(1)} * 2)`),
    css("&:hover", `&:active { gap: ${probeVar(1)}; }\n\n  &:hover`),
    css(".lg {", `.rogue { top: ${probeVar(1)}; }\n\n.lg {`),
    css("&:hover {", "&:hover, &:active {"),
    label('"styles":{"label":{"base":{"gap":{"token":"probe.s1"}}},'),
    // What no contract could bind, or need not: none of these is reported.
    label('"styles":{'),
    css(
      ".lg {",
      `.probe {
  &:focus-visible { outline: solid; outline-color: ${probeVar(1)}; }
  &:focus-within { padding-block: ${probeVar(3)}; }
}

.lg {`,
    ),
  ])
  const found = unread()
  const ofProbe = (entry: string) => /^probe\d/.test(entry)
  expect(found.filter(ofProbe).sort()).toEqual([
    `probe1/probe1.module.css: padding: ${cssVarPrefix}probe-s1`,
    `probe1/probe1.module.css: padding: ${cssVarPrefix}probe-s2`,
    `probe2/probe2.module.css: padding-block: ${cssVarPrefix}probe-s1`,
    `probe3/probe3.module.css: gap: ${cssVarPrefix}probe-s1`,
    `probe4/probe4.module.css: top: ${cssVarPrefix}probe-s1`,
    `probe5/probe5.module.css: padding-block: ${cssVarPrefix}probe-s2`,
    "probe6.label: no class",
  ])
  expect(
    found.filter(entry => !ofProbe(entry)),
    "no contract is compared with these: bind each in its component's contract, a state's under `when: { state }`, and write a shorthand of several values, or a calc(), as longhands of one token each (docs/testing.md, contract-coverage)",
  ).toEqual([])
}, 60_000)

// The first edit of a fresh checkout, with the baseline it commits. A session
// can be in any folder of the project, and node must find the hook from there,
// so settings.json moves to the root first (#206, #208). The component with no
// contract stands for the edit's drift and for drift already in the tree:
// both block. The hook leaves the baseline as committed, so git stays clean.
test.each([
  ["the project root", "."],
  ["a subfolder", "components"],
])(
  "#208 the edit hook blocks a fresh checkout's drift from %s",
  (_, folder) => {
    const baseline = join(".design-delta", "hook-baseline.json")
    for (const dir of [".claude", "scripts"])
      cpSync(join(ROOT, dir), join(project, dir), { recursive: true })
    cpSync(join(ROOT, baseline), join(project, baseline))
    const settings = JSON.parse(
      readFileSync(join(project, ".claude", "settings.json"), "utf8"),
    ) as { hooks: { PostToolUse: { hooks: { command: string }[] }[] } }
    const command = settings.hooks.PostToolUse.flatMap(
      entry => entry.hooks,
    ).find(hook => hook.command.includes("design-delta-verify.mjs"))?.command
    const editHook = () =>
      spawnSync("sh", ["-c", command ?? ""], {
        cwd: join(project, folder),
        encoding: "utf8",
        env: { ...process.env, CLAUDE_PROJECT_DIR: project },
      })

    const bad = editHook()
    expect(bad.status, bad.stdout + bad.stderr).toBe(2)
    expect(bad.stderr).toContain(`${RULE}  ${FIXTURE}`)

    rmSync(join(project, "components", "no-contract"), { recursive: true })
    const clean = editHook()
    expect(clean.status, clean.stdout + clean.stderr).toBe(0)
    expect(readFileSync(join(project, baseline), "utf8")).toBe(
      readFileSync(join(ROOT, baseline), "utf8"),
    )
  },
  60_000,
)

// With no baseline the hook records the drift already in the tree and lets it
// through; the committed empty one blocks it from the first edit of a fresh
// clone (#206, #208). CI's checkout is one, so an ignored file fails.
test("#206 the edit hook's baseline is committed and empty", () => {
  const baseline = join(ROOT, ".design-delta", "hook-baseline.json")
  expect(JSON.parse(readFileSync(baseline, "utf8"))).toEqual([])
})

// The hook writes its baseline through a temporary file it renames, so one it
// was stopped before renaming must not show in a session's tree (#208).
test("#208 git ignores the edit hook's temporary file", () => {
  spawnSync("git", ["init", "-q"], { cwd: project })
  cpSync(join(ROOT, ".gitignore"), join(project, ".gitignore"))
  const ignored = spawnSync(
    "git",
    ["check-ignore", "-q", ".design-delta/hook-baseline.json.123.tmp"],
    { cwd: project },
  )
  expect(ignored.status).toBe(0)
})

// The gate tests in this folder enforce the template's invariants, so
// they are type-checked like the code they guard: leaving `test-utils` out of
// the program would let a type error in either one pass `npm run verify`.
// The guard asks TypeScript which files the program holds, so an `include`
// written another way, an `exclude` or JSONC comments all count as `tsc` does.
const TEST_UTILS = join(ROOT, "test-utils")
const GATE_TESTS = readdirSync(TEST_UTILS)
  .filter(name => name.endsWith(".test.ts"))
  .map(name => join(TEST_UTILS, name))

const programFiles = (text: string) => {
  const { config, error } = ts.parseConfigFileTextToJson("tsconfig.json", text)
  if (error)
    throw new Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"))
  return ts
    .parseJsonConfigFileContent(config, ts.sys, ROOT)
    .fileNames.map(file => resolve(file))
}

const TSCONFIG = readFileSync(join(ROOT, "tsconfig.json"), "utf8")
const BASE = ts.parseConfigFileTextToJson("tsconfig.json", TSCONFIG).config as {
  include: string[]
}

/** The real tsconfig.json with its `include` and `exclude` replaced. */
const variant = (include: string[], exclude?: string[]) =>
  JSON.stringify({ ...BASE, include, ...(exclude && { exclude }) })

const JSONC = TSCONFIG.replace(/^\{/, "{\n  // a comment").replace(
  /\]\s*\}\s*$/,
  "],\n}\n",
)

test("the typecheck covers test-utils", () => {
  expect(GATE_TESTS).toContain(import.meta.filename)
  expect(JSONC).toMatch(/\/\/ a comment[\s\S]*\],\n\}/)
  expect(programFiles(TSCONFIG)).toEqual(expect.arrayContaining(GATE_TESTS))
})

test.each([
  ["a test-utils exclude", variant(BASE.include, ["test-utils"]), false],
  ["a *.test.ts exclude", variant(BASE.include, ["**/*.test.ts"]), false],
  [
    "test-utils left out of include",
    variant(BASE.include.filter(entry => entry !== "test-utils")),
    false,
  ],
  [
    "a test-utils/**/* include",
    variant(
      BASE.include.map(e => (e === "test-utils" ? "test-utils/**/*" : e)),
    ),
    true,
  ],
  ["JSONC comments and a trailing comma", JSONC, true],
])("the guard reads %s as tsc does", (_, text, covered) => {
  const files = programFiles(text)
  for (const file of GATE_TESTS)
    expect(files.includes(file), file).toBe(covered)
})
