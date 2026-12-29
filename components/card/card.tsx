import type { ComponentPropsWithRef, ReactNode } from "react"

import { CardHeader } from "./card-header"
import styles from "./card.module.css"

export interface CardProps extends ComponentPropsWithRef<"div"> {
  children: ReactNode
  /**
   * `none` lets an image fill the card, and cuts everything in it to the card's
   * rounded corners. That takes in a menu that opens past the edge, so render it
   * outside the card, and the focus ring of a control at the edge, so draw a
   * line inside the control too.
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
