import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "var(--v-canvas)",
        surface: "var(--v-surface)",
        subtle: "var(--v-subtle)",
        hairline: "var(--v-border)",
        "hairline-strong": "var(--v-border-strong)",
        ink: {
          DEFAULT: "var(--v-ink)",
          secondary: "var(--v-ink-secondary)",
          muted: "var(--v-ink-muted)",
        },
        sage: {
          DEFAULT: "var(--v-sage)",
          strong: "var(--v-sage-strong)",
          soft: "var(--v-sage-soft)",
          contrast: "var(--v-sage-contrast)",
        },
        terracotta: {
          DEFAULT: "var(--v-terracotta)",
          soft: "var(--v-terracotta-soft)",
        },
        positive: "var(--v-positive)",
        warning: "var(--v-warning)",
        danger: {
          DEFAULT: "var(--v-danger)",
          soft: "var(--v-danger-soft)",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
      },
      boxShadow: {
        subtle: "0 1px 2px 0 rgba(36, 39, 34, 0.04)",
        overlay: "0 12px 32px -8px rgba(36, 39, 34, 0.16)",
      },
    },
  },
  plugins: [],
};

export default config;
