import type { ComponentPropsWithRef, ReactNode } from "react"

import { CardHeader } from "./card-header"
import styles from "./card.module.css"

export interface CardProps extends ComponentPropsWithRef<"div"> {
  children: ReactNode
  /**
   * `none` lets an image fill the card, cut to its rounded corners. A focus ring
   * drawn outside something at the edge is cut too: draw that one inside.
   */
  padding?: "default" | "none"
}

export function Card({
  children,
  padding = "default",
  className,
  ...rest
}: CardProps) {
  return (
    <div
      className={[
        styles.card,
        padding === "none" && styles.paddingNone,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {children}
    </div>
  )
}

Card.Header = CardHeader
