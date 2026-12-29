import { readFileSync } from "node:fs"
import { render, screen } from "@testing-library/react"
import { createRef } from "react"
import { expect, test } from "vitest"

import { expectNoViolations } from "../../test-utils/axe"
import { variantCases } from "../../test-utils/variants"
import { Badge } from "../badge"
import { Card, type CardProps } from "./card"
import type { CardHeaderProps } from "./card-header"
import headerContract from "./card-header.contract.json"
import contract from "./card.contract.json"

test("composes a header with a trailing slot inside a padded card", () => {
  render(
    <Card data-testid="card">
      <Card.Header title="Title" trailing={<span data-testid="trailing" />} />
      Body
    </Card>,
  )
  expect(screen.getByTestId("card")).toHaveClass("card")
  expect(screen.getByRole("heading", { level: 3, name: "Title" })).toHaveClass(
    "title",
  )
  expect(screen.getByTestId("trailing")).toBeInTheDocument()
})

test("padding none drops the inset", () => {
  render(
    <Card data-testid="card" padding="none">
      Body
    </Card>,
  )
  expect(screen.getByTestId("card")).toHaveClass("paddingNone")
})

// Vitest leaves the stylesheet out, so the test puts it on the page.
test("#263 a Card with no padding clips its content, and a padded one does not", () => {
  const css = readFileSync("components/card/card.module.css", "utf8")
  render(
    <>
      <style>{css}</style>
      <Card data-testid="flush" padding="none">
        Body
      </Card>
      <Card data-testid="padded">Body</Card>
    </>,
  )
  expect(screen.getByTestId("flush")).toHaveStyle({ overflow: "clip" })
  expect(screen.getByTestId("padded")).not.toHaveStyle({ overflow: "clip" })
})

test("#243 a Card under an h1 can hold an h2, so no heading level is skipped", async () => {
  const { container } = render(
    <>
      <h1>Page</h1>
      <Card>
        <Card.Header title="Title" titleAs="h2" />
      </Card>
    </>,
  )
  expect(screen.getByRole("heading", { level: 2, name: "Title" })).toHaveClass(
    "title",
  )
  await expectNoViolations(container)
})

test.each(variantCases<CardHeaderProps>(headerContract))(
  "#243 the header's title is the heading it is given: %s",
  async (_, props) => {
    const { container } = render(<Card.Header title="Title" {...props} />)
    expect(screen.getByText("Title").localName).toBe(props.titleAs)
    await expectNoViolations(container)
  },
)

test("#147 a ref reaches the card's element, and the header's", () => {
  const card = createRef<HTMLDivElement>()
  const header = createRef<HTMLDivElement>()
  render(
    <Card ref={card} data-testid="card">
      <Card.Header ref={header} title="Title" />
    </Card>,
  )
  expect(card.current).toBe(screen.getByTestId("card"))
  expect(header.current).toHaveClass("header")
})

test.each(variantCases<CardProps>(contract))(
  "%s with a header has no accessibility violations",
  async (_, props) => {
    const { container } = render(
      <Card {...props}>
        <Card.Header
          title="Title"
          trailing={<Badge tone="accent">New</Badge>}
        />
        Body
      </Card>,
    )
    await expectNoViolations(container)
  },
)
