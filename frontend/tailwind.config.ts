import type { Config } from "tailwindcss";

/** A theme colour: the `--c-<name>` channels, so Tailwind's `/30` opacity still works. */
const v = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Every colour is a CSS variable (globals.css), so dark mode swaps the
      // values in one place. The red/amber/emerald shades the app uses are
      // themed the same way; shades not listed keep Tailwind's defaults.
      colors: {
        "paper": v("paper"),
        "surface": v("surface"),
        "surface-2": v("surface-2"),
        "track": v("track"),
        "ink": v("ink"),
        "on-ink": v("on-ink"),
        "ink-muted": v("ink-muted"),
        "ink-faint": v("ink-faint"),
        "line": v("line"),
        "line-strong": v("line-strong"),
        "accent": v("accent"),
        "accent-dark": v("accent-dark"),
        "accent-soft": v("accent-soft"),
        "success": v("success"),
        "warn": v("warn"),
        "danger": v("danger"),
        red: { 50: v("red-50"), 200: v("red-200"), 300: v("red-300"), 400: v("red-400"), 500: v("red-500"), 600: v("red-600"), 700: v("red-700"), 800: v("red-800") },
        amber: { 50: v("amber-50"), 200: v("amber-200"), 300: v("amber-300"), 500: v("amber-500"), 700: v("amber-700"), 800: v("amber-800"), 900: v("amber-900") },
        emerald: { 50: v("emerald-50"), 200: v("emerald-200"), 500: v("emerald-500"), 800: v("emerald-800") },
        tier0: "#7C9A7A",
        tier1: "#8FB8A8",
        tier2: "#C2B28A",
        tier3: "#C9A88A",
        tier4: "#B8A0A0",
      },
      fontFamily: {
        serif: ["Inter", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "monospace"],
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
