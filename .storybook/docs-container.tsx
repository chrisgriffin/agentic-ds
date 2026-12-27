import {
  DocsContainer as Container,
  type DocsContainerProps,
} from "@storybook/addon-docs/blocks"
import { useSyncExternalStore, type PropsWithChildren } from "react"
import { themes } from "storybook/theming"

const root = document.documentElement

/** Unset until the first story renders, when the tokens follow the machine. */
const isDark = () =>
  root.dataset.theme
    ? root.dataset.theme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches

const onThemeChange = (changed: () => void) => {
  const observer = new MutationObserver(changed)
  observer.observe(root, { attributeFilter: ["data-theme"] })
  return () => observer.disconnect()
}

/** The docs page around the stories, in the theme the toolbar sets on them. */
export function DocsContainer(props: PropsWithChildren<DocsContainerProps>) {
  const dark = useSyncExternalStore(onThemeChange, isDark)
  return <Container {...props} theme={dark ? themes.dark : themes.light} />
}
