import { defineConfig } from "@chrisgriffinio/token-forge"

export default defineConfig({
  prefix: "ads",
  themes: {
    colorScheme: { light: "light", dark: "dark" },
    followSystem: true,
  },
  reducedMotion: true,
  contrast: [
    { foreground: "color.fg.default", background: "color.bg.default" },
    { foreground: "color.fg.muted", background: "color.bg.default" },
    {
      foreground: "color.fg.primary.default",
      background: "color.surface.primary.subtle",
    },
    {
      foreground: "color.fg.on-primary",
      background: "color.surface.primary.default",
    },
    {
      foreground: "color.fg.error.default",
      background: "color.surface.error.subtle",
    },
    {
      foreground: "color.fg.success.default",
      background: "color.surface.success.subtle",
    },
  ],
})
