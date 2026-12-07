import type { Config } from "tailwindcss";

/** Every value here reads a CSS variable from app/globals.css. One source of truth. */
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "color-mix(in srgb, var(--ink) calc(<alpha-value> * 100%), transparent)",
        surface: "color-mix(in srgb, var(--surface) calc(<alpha-value> * 100%), transparent)",
        "surface-2": "color-mix(in srgb, var(--surface-2) calc(<alpha-value> * 100%), transparent)",
        edge: "color-mix(in srgb, var(--edge) calc(<alpha-value> * 100%), transparent)",
        "edge-strong": "color-mix(in srgb, var(--edge-strong) calc(<alpha-value> * 100%), transparent)",
        text: "color-mix(in srgb, var(--text) calc(<alpha-value> * 100%), transparent)",
        dim: "color-mix(in srgb, var(--text-dim) calc(<alpha-value> * 100%), transparent)",
        faint: "color-mix(in srgb, var(--text-faint) calc(<alpha-value> * 100%), transparent)",
        freza: "color-mix(in srgb, var(--freza) calc(<alpha-value> * 100%), transparent)",
        navy: "color-mix(in srgb, var(--navy) calc(<alpha-value> * 100%), transparent)",
        black: "color-mix(in srgb, var(--black) calc(<alpha-value> * 100%), transparent)",
        action: "color-mix(in srgb, var(--action) calc(<alpha-value> * 100%), transparent)",
        warn: "color-mix(in srgb, var(--warn) calc(<alpha-value> * 100%), transparent)",
        up: "color-mix(in srgb, var(--up) calc(<alpha-value> * 100%), transparent)",
        down: "color-mix(in srgb, var(--down) calc(<alpha-value> * 100%), transparent)",
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        DEFAULT: "var(--radius)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
      },
      fontFamily: {
        /* Display and figures share Inter; "mono" figures are Inter with tabular
           digits, matching the reference. True monospace is "code", for hashes. */
        display: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        code: ["var(--font-code)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      fontSize: {
        xs: "var(--step-0)",
        base: "var(--step-1)",
        lg: "var(--step-2)",
        xl: "var(--step-3)",
        "2xl": "var(--step-4)",
        hero: "var(--step-5)",
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
    },
  },
  plugins: [],
} satisfies Config;
