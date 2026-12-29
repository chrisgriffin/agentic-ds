import { readFileSync } from "node:fs"
import { render, screen } from "@testing-library/react"
import { createRef } from "react"
import { expect, test } from "vitest"
import { expectNoViolations } from "../../test-utils/axe"
import { variantCases } from "../../test-utils/variants"
import { Badge, type BadgeProps } from "./badge"
import contract from "./badge.contract.json"

test("renders its label and tone class", () => {
  render(<Badge tone="accent">New</Badge>)
  const badge = screen.getByText("New")
  expect(badge).toHaveClass("badge", "accent")
})

// Vitest leaves the stylesheet out, so the test puts it on the page.
test("#262 a two-word label stays on one line", () => {
  const css = readFileSync("components/badge/badge.module.css", "utf8")
  render(
    <>
      <style>{css}</style>
      <Badge>In review</Badge>
    </>,
  )
  expect(screen.getByText("In review")).toHaveStyle({ whiteSpace: "nowrap" })
})

test("#147 a ref reaches the element", () => {
  const ref = createRef<HTMLSpanElement>()
  render(<Badge ref={ref}>New</Badge>)
  expect(ref.current).toBe(screen.getByText("New"))
})

test.each(variantCases<BadgeProps>(contract))(
  "%s has no accessibility violations",
  async (_, props) => {
    const { container } = render(<Badge {...props}>New</Badge>)
    await expectNoViolations(container)
  },
)
