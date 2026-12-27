import { act, cleanup, render, screen } from "@testing-library/react"
import { createElement, type PropsWithChildren } from "react"
import { themes } from "storybook/theming"
import { afterEach, expect, test, vi } from "vitest"

import { DocsContainer } from "../.storybook/docs-container"
import preview from "../.storybook/preview"

/**
 * A docs page follows the toolbar's theme (#149). Storybook draws the page
 * around the stories in its own theme, light unless told, so a dark story sat
 * on a white page. Its container is stubbed here to show the theme it is
 * given: rendering the real one needs a running Storybook.
 */
vi.mock("@storybook/addon-docs/blocks", () => ({
  DocsContainer: ({
    theme,
    children,
  }: PropsWithChildren<{ theme: { base: string } }>) =>
    createElement("main", { "data-base": theme.base }, children),
}))

afterEach(() => {
  cleanup()
  delete document.documentElement.dataset.theme
  vi.unstubAllGlobals()
})

test("#149 Storybook is given the container", () => {
  expect(preview.parameters?.docs).toEqual({ container: DocsContainer })
})

const machine = (theme: string) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === `(prefers-color-scheme: ${theme})`,
  }))

test("#153 a docs page follows the machine until a theme is set", () => {
  machine("dark")
  const context = {} as Parameters<typeof DocsContainer>[0]["context"]
  render(createElement(DocsContainer, { context }, "Badge"))
  expect(screen.getByText("Badge")).toHaveAttribute(
    "data-base",
    themes.dark.base,
  )
})

test("#149 a docs page is light until the theme is dark, and follows a change", async () => {
  machine("light")
  const context = {} as Parameters<typeof DocsContainer>[0]["context"]
  render(createElement(DocsContainer, { context }, "Badge"))
  const page = screen.getByText("Badge")
  expect(page).toHaveAttribute("data-base", themes.light.base)

  await act(async () => {
    document.documentElement.dataset.theme = "dark"
  })
  expect(page).toHaveAttribute("data-base", themes.dark.base)

  await act(async () => {
    document.documentElement.dataset.theme = "light"
  })
  expect(page).toHaveAttribute("data-base", themes.light.base)
})
