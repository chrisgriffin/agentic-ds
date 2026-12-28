import type { ComponentPropsWithRef, ReactNode } from "react"

import styles from "./card-header.module.css"

export interface CardHeaderProps extends ComponentPropsWithRef<"div"> {
  title: string
  /** One below the heading the card sits under, so no level is skipped. */
  titleAs?: "h2" | "h3" | "h4" | "h5" | "h6"
  /** Rendered at the end of the header, for an action or a badge. */
  trailing?: ReactNode
}

export function CardHeader({
  title,
  titleAs: Title = "h3",
  trailing,
  className,
  ...rest
}: CardHeaderProps) {
  return (
    <div
      className={[styles.header, className].filter(Boolean).join(" ")}
      {...rest}
    >
      <Title className={styles.title}>{title}</Title>
      {trailing}
    </div>
  )
}
