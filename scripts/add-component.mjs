// `npm run ds add component <kebab-name>`: a new component directory in the
// shape of components/badge, plus the contract design-delta drafts from its
// props. The result passes the gate as written; the contract is a draft to
// finish by hand (its styles bindings in particular).
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"

import { designDelta } from "./design-delta.mjs"
import { format } from "./format.mjs"

export function addComponent(name) {
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name))
    throw new Error(
      `"${name}" is not a component name: use lower case words joined by hyphens, like date-picker`,
    )
  const pascal = name.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase())
  const dir = path.join("components", name)
  if (existsSync(dir)) throw new Error(`${dir} already exists`)

  // Before anything is written, so none installed leaves nothing behind.
  const engine = designDelta()
  const files = templates(name, pascal)
  mkdirSync(dir)
  for (const [file, text] of Object.entries(files))
    writeFileSync(path.join(dir, file), text)

  // The engine drafts the contract from the props census, at
  // <contractsDir>/<id>.contract.json; it moves in beside the component.
  const drafted = () => {
    try {
      return execFileSync(
        process.execPath,
        [engine, "scaffold", pascal, "--json", "--quiet"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
      )
    } catch (error) {
      // So the same command can run again once the cause is fixed.
      rmSync(dir, { recursive: true })
      throw error
    }
  }
  const draft = JSON.parse(drafted())
  const contract = JSON.parse(readFileSync(draft.output, "utf8"))
  // The installed schema, as every shipped contract names it: the one the gate
  // validates against, where the draft's URL serves whichever was last published.
  contract.$schema =
    "../../node_modules/design-delta/schema/contract.schema.json"
  writeFileSync(
    path.join(dir, `${name}.contract.json`),
    JSON.stringify(contract, null, 2),
  )
  rmSync(draft.output)
  format(dir, { stdio: "inherit" })
  console.log(`✓ added ${dir}: ${Object.keys(files).length + 1} files`)
}

const templates = (name, pascal) => {
  const camel = pascal[0].toLowerCase() + pascal.slice(1)
  return {
    [`${name}.tsx`]: `import type { ComponentPropsWithRef } from "react"

import styles from "./${name}.module.css"

export interface ${pascal}Props extends ComponentPropsWithRef<"div"> {
  children: string
}

export function ${pascal}({ children, className, ...rest }: ${pascal}Props) {
  return (
    <div className={[styles.${camel}, className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </div>
  )
}
`,
    [`${name}.module.css`]: `.${camel} {
  padding: var(--ads-inset-md);
  color: var(--ads-color-fg-default);
  font-family: var(--ads-font-family-body);
  font-size: var(--ads-font-size-md);
  line-height: var(--ads-line-height-body);
}
`,
    [`${name}.stories.tsx`]: `import type { Meta, StoryObj } from "@storybook/react-vite"

import { ${pascal} } from "./${name}"

const meta: Meta<typeof ${pascal}> = {
  title: "Components/${pascal}",
  component: ${pascal},
  tags: ["autodocs"],
  args: { children: "${pascal}" },
}
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
`,
    [`${name}.test.tsx`]: `import { render, screen } from "@testing-library/react"
import { createRef } from "react"
import { expect, test } from "vitest"

import { expectNoViolations } from "../../test-utils/axe"
import { variantCases } from "../../test-utils/variants"
import { ${pascal}, type ${pascal}Props } from "./${name}"
import contract from "./${name}.contract.json"

test("renders its content", () => {
  render(<${pascal}>Hello</${pascal}>)
  expect(screen.getByText("Hello")).toHaveClass("${camel}")
})

test("a ref reaches the element", () => {
  const ref = createRef<HTMLDivElement>()
  render(<${pascal} ref={ref}>Hello</${pascal}>)
  expect(ref.current).toBe(screen.getByText("Hello"))
})

// One case per combination of the contract's code-side enum values, so a
// value added to the contract is checked with no edit here.
test.each(variantCases<${pascal}Props>(contract))(
  "%s has no accessibility violations",
  async (_, props) => {
    const { container } = render(<${pascal} {...props}>Hello</${pascal}>)
    await expectNoViolations(container)
  },
)
`,
    [`${name}.figma.tsx`]: `import figma from "@figma/code-connect"

import { ${pascal} } from "./${name}"

// Placeholder until a Figma file exists: put its key and this component's node id here.
figma.connect(${pascal}, "https://www.figma.com/design/FIGMA_FILE_KEY?node-id=0-1", {
  props: { children: figma.string("Label") },
  example: ({ children }) => <${pascal}>{children}</${pascal}>,
})
`,
    "index.ts": `export { ${pascal} } from "./${name}"
export type { ${pascal}Props } from "./${name}"
`,
  }
}
