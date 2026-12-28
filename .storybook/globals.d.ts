// Served by tokens/scripts/live-tokens.mjs.
declare module "virtual:token-manifest" {
  const manifest: import("../tokens/scripts/build-manifest.mjs").TokenManifest
  export default manifest
}

// Inlined by .storybook/main.ts as Storybook starts (Vite `define`).
declare const __DRIFT_AUDIT__: {
  counts: Record<string, number>
  findings: {
    ruleId: string
    severity: "error" | "warn" | "review"
    surface: string
    side: string
    entity: string
    message: string
  }[]
  decided: { ruleId: string; entity: string; message: string }[]
}
