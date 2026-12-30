import type { Meta, StoryObj } from "@storybook/react-vite"

import manifest from "virtual:token-manifest"

import styles from "./page.module.css"

// Every token's final value, as the CSS ships it, a color's in each theme; it
// follows an edit to the token source.
const shipped = manifest.filter(token => token.name)
const colors = shipped.filter(token => token.type === "color")
const scalars = shipped.filter(token => token.type !== "color")
const palette = manifest.filter(
  token => token.tier === "primitive" && token.type === "color",
)
const categoryOf = ({ id }: { id: string }) => id.split(".")[0]

const meta: Meta = {
  title: "Tokens/Tokens",
  parameters: { layout: "fullscreen" },
}
export default meta

const Swatch = ({ value }: { value: string }) => (
  <span className={styles.swatch} style={{ background: value }} />
)

const Colors = () => (
  <>
    <h2 className={styles.heading}>Colors</h2>
    <p className={styles.note}>
      Semantic colors, one value per theme. The toolbar toggle switches the
      preview; this table always shows both.
    </p>
    <table className={styles.table}>
      <thead>
        <tr>
          <th>Token</th>
          <th>Light</th>
          <th>Dark</th>
        </tr>
      </thead>
      <tbody>
        {colors.map(({ name, value, themes }) => (
          <tr key={name}>
            <td className={styles.code}>{name}</td>
            <td className={styles.light}>
              <Swatch value={themes?.light ?? value} />{" "}
              <span className={styles.code}>{themes?.light ?? value}</span>
            </td>
            <td className={styles.dark}>
              <Swatch value={themes?.dark ?? value} />{" "}
              <span className={styles.code}>{themes?.dark ?? value}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </>
)

const categories = [...new Set(scalars.map(categoryOf))]

const Scalars = () => (
  <>
    {categories.map(category => (
      <section key={category}>
        <h2 className={styles.heading}>{category}</h2>
        <table className={styles.table}>
          <tbody>
            {scalars
              .filter(t => categoryOf(t) === category)
              .map(t => (
                <tr key={t.name}>
                  <td className={styles.code}>{t.name}</td>
                  <td className={styles.code}>{t.value}</td>
                  <td className={styles.note}>{t.type}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>
    ))}
  </>
)

const Palette = () => (
  <>
    <h2 className={styles.heading}>Primitive palette</h2>
    <p className={styles.note}>
      The raw values the semantic colors alias. They never ship as CSS; code
      references the semantic tokens.
    </p>
    <table className={styles.table}>
      <tbody>
        {palette.map(c => (
          <tr key={c.id}>
            <td className={styles.code}>{c.id}</td>
            <td>
              <Swatch value={c.value} />{" "}
              <span className={styles.code}>{c.value}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </>
)

export const Tokens: StoryObj = {
  render: () => (
    <main className={styles.page}>
      <h1 className={styles.title}>Tokens</h1>
      <p className={styles.note}>
        {colors.length} colors, {scalars.length} other semantic and component
        tokens and {palette.length} primitives, from tokens/json. Primitives
        never ship; the rest ship as --ads-* custom properties.
      </p>
      <Colors />
      <Scalars />
      <Palette />
    </main>
  ),
}
