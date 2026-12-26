import { expect, test } from "vitest"

import { expectNoViolations } from "./axe"

// The failure a component test prints when axe finds a violation (#177): each
// rule's id, what it checks, how many nodes broke it, and the first one.
test("a violation fails, naming the rule, its help, the count and the first node", async () => {
  const container = document.createElement("div")
  container.innerHTML = '<img src="a.png" id="first" /><img src="b.png" />'
  document.body.append(container)
  await expect(expectNoViolations(container)).rejects.toMatchObject({
    actual: [
      "image-alt: Images must have alternative text (2 node(s)) — #first",
    ],
  })
  container.remove()
})

test("a container with no violation passes", async () => {
  const container = document.createElement("div")
  container.innerHTML = '<img src="a.png" alt="A" />'
  document.body.append(container)
  await expect(expectNoViolations(container)).resolves.toBeUndefined()
  container.remove()
})
