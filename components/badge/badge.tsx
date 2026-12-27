import type { ComponentPropsWithRef } from "react"

import styles from "./badge.module.css"

export interface BadgeProps extends ComponentPropsWithRef<"span"> {
  children: string
  tone?: "neutral" | "accent" | "success" | "danger"
}

export function Badge({
  children,
  tone = "neutral",
  className,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={[styles.badge, styles[tone], className]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </span>
  )
}
