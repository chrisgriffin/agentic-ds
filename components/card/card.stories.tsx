import type { Meta, StoryObj } from "@storybook/react-vite"

import { Badge } from "../badge"
import { Card } from "./card"

const meta: Meta<typeof Card> = {
  title: "Components/Card",
  component: Card,
  tags: ["autodocs"],
  args: {
    children: (
      <>
        <Card.Header
          title="Card title"
          trailing={<Badge tone="accent">New</Badge>}
        />
        <p>Body copy set in the body font, on a raised surface.</p>
      </>
    ),
  },
}
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
/** Under a page's `h1`, the title is an `h2`, so no level is skipped. */
export const TitleAsH2: Story = {
  args: {
    children: <Card.Header title="Card title" titleAs="h2" />,
  },
}
export const NoPadding: Story = { args: { padding: "none" } }
/** With no padding, what fills the card is cut to its rounded corners. */
export const Filled: Story = {
  args: {
    padding: "none",
    children: (
      <svg
        role="img"
        aria-label="A cover image"
        viewBox="0 0 16 3"
        display="block"
      >
        <rect
          width="16"
          height="3"
          fill="var(--ads-color-surface-primary-default)"
        />
      </svg>
    ),
  },
}
