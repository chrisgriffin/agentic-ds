import {
  DocsContainer as Container,
  type DocsContainerProps,
} from "@storybook/addon-docs/blocks"
import { useSyncExternalStore, type PropsWithChildren } from "react"
import { themes } from "storybook/theming"

const root = document.documentElement

const onThemeChange = (changed: () => void) => {
  const observer = new MutationObserver(changed)
  observer.observe(root, { attributeFilter: ["data-theme"] })
  return () => observer.disconnect()
}

/** The docs page around the stories, in the theme the toolbar sets on them. */
export function DocsContainer(props: PropsWithChildren<DocsContainerProps>) {
  const theme = useSyncExternalStore(onThemeChange, () => root.dataset.theme)
  return (
    <Container
      {...props}
      theme={theme === "dark" ? themes.dark : themes.light}
    />
  )
}
