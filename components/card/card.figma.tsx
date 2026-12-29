import figma from "@figma/code-connect"

import { Card } from "./card"

// Placeholder until a Figma file exists: put its key and this component's node id here.
figma.connect(Card, "https://www.figma.com/design/FIGMA_FILE_KEY?node-id=0-3", {
  props: {
    children: figma.children("Content"),
    padding: figma.enum("padding", { default: "default", none: "none" }),
  },
  example: ({ children, padding }) => <Card padding={padding}>{children}</Card>,
})
