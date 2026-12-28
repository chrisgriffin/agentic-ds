// The type side of build-manifest.mjs: the shape its default export has, which
// the Tokens page reads through live-tokens.mjs.
export interface TokenManifest {
  semantic: { name: string; category: string; type: string; value: string }[]
  themes: Record<"light" | "dark", Record<string, string>>
  primitivePalette: {
    path: string
    family: string
    step: string
    value: string
  }[]
}

declare const manifest: TokenManifest
export default manifest

/** The manifest of a source `loadSource()` in source.mjs returned. */
export function buildManifest(source: {
  document: object
  PRIMITIVE_IDS: Set<string>
  COMPONENT_IDS: Set<string>
}): Promise<TokenManifest>
