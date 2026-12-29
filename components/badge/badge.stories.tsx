import type { Meta, StoryObj } from "@storybook/react-vite"

import { Badge } from "./badge"

const meta: Meta<typeof Badge> = {
  title: "Components/Badge",
  component: Badge,
  tags: ["autodocs"],
  args: { children: "Badge" },
}
export default meta
type Story = StoryObj<typeof meta>

export const Neutral: Story = {}
export const Accent: Story = { args: { tone: "accent" } }
export const Success: Story = { args: { tone: "success" } }
export const Danger: Story = { args: { tone: "danger" } }
/** In a space too narrow for it, the label keeps to one line and runs past. */
export const Narrow: Story = {
  args: { children: "In review" },
  decorators: [
    Story => (
      <div style={{ inlineSize: 0 }}>
        <Story />
      </div>
    ),
  ],
}
