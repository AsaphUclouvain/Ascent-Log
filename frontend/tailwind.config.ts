import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#F7F8FA",
        ink: "#1F2328",
        "ink-muted": "#59636E",
        line: "#E5E7EB",
        "line-strong": "#D0D7DE",
        accent: "#E8590C",
        "accent-dark": "#C2410C",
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
