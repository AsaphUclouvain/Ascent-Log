import type { Config } from "tailwindcss";
import plugin from 'tailwindcss/plugin';

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#FDFBF7",
        ink: "#1A1A18",
        "ink-muted": "#6B6B63",
        line: "#E8E2D6",
        "line-strong": "#D6CFBC",
        tier0: "#7C9A7A",
        tier1: "#8FB8A8",
        tier2: "#C2B28A",
        tier3: "#C9A88A",
        tier4: "#B8A0A0",
      },
      fontFamily: {
        serif: ["Fraunces", "Georgia", "serif"],
        mono: ["IBM Plex Mono", "monospace"],
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      backgroundImage: {
        'bg-1': "url('/img/protruding-squares.svg')",
        'bg-2': "url('/img/abstract-envelope.svg')",
        'bg-3': "url('/img/abstract-timekeeper.svg')",
        'bg-4': "url('/img/alternating-arrowhead.svg')",
        'bg-5': "url('/img/bermuda-circle.svg')",
        'bg-6': "url('/img/bermuda-diamond.svg')",
        'bg-7': "url('/img/bermuda-square.svg')",
        'bg-8': "url('/img/bermuda-traingle.svg')",
        'bg-9': "url('/img/bullseye-gradient.svg')",
        'bg-10': "url('/img/colorful-stingrays.svg')",
        'bg-11': "url('/img/confetti-doodles.svg')",
        'bg-12': "url('/img/cornered-stairs.svg')",
        'bg-13': "url('/img/dalmatian-spots.svg')",
        'bg-14': "url('/img/dragon-scales.svg')",
        'bg-15': "url('/img/endless-constellation.svg')",
        'bg-16': "url('/img/flat-mountains.svg')",
        'bg-17': "url('/img/hollowed-boxes.svg')",
        'bg-18': "url('/img/large-triangles.svg')",
        'bg-19': "url('/img/liquid-cheese.svg')",
        'bg-20': "url('/img/page-turner.svg')",
        'bg-21': "url('/img/pattern-randomized.svg')",
        'bg-22': "url('/img/polka-dots.svg')",
        'bg-23': "url('/img/quantum-gradient.svg')",
        'bg-24': "url('/img/radiant-gradient.svg')",
        'bg-25': "url('/img/rainbow-vortex.svg')",
        'bg-26': "url('/img/repeating-chevrons.svg')",
        'bg-27': "url('/img/repeating-triangles.svg')",
        'bg-28': "url('/img/rose-petals.svg')",
        'bg-29': "url('/img/scattered-forcefields.svg')",
        'bg-30': "url('/img/slanted-gradient.svg')",
        'bg-31': "url('/img/spectrum-gradient.svg')",
        'bg-32': "url('/img/subtle-prism.svg')",
        'bg-33': "url('/img/subtle-stripes.svg')",
        'bg-34': "url('/img/sun-tornado.svg')",
        'bg-35': "url('/img/tortoise-shell.svg')",
        'bg-36': "url('/img/vanishing-stripes.svg')",
        'bg-37': "url('/img/varying-stripes.svg')",
        'bg-38': "url('/img/wavey-fingerprint.svg')",
        'bg-39': "url('/img/wintery-sunburst.svg')",
        'bg-40': "url('/img/zig-zag.svg')"
      },
    },
  },
  plugins: [
    plugin(function({ addUtilities, theme }) {
      addUtilities({
        '.bg-paired-1': {
          backgroundImage: theme('backgroundImage.bg-1'),
          color: theme('colors.slate.100') as string,
        },
        '.bg-paired-2': {
          backgroundImage: theme('backgroundImage.bg-2'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-3': { 
          backgroundImage: theme('backgroundImage.bg-3'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-4': {
          backgroundImage: theme('backgroundImage.bg-4'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-5': {
          backgroundImage: theme('backgroundImage.bg-5'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-6': {
          backgroundImage: theme('backgroundImage.bg-6'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-7': {
          backgroundImage: theme('backgroundImage.bg-7'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-8': {
          backgroundImage: theme('backgroundImage.bg-8'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-9': {
          backgroundImage: theme('backgroundImage.bg-9'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-10': {
          backgroundImage: theme('backgroundImage.bg-10'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-11': {
          backgroundImage: theme('backgroundImage.bg-11'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-12': {
          backgroundImage: theme('backgroundImage.bg-12'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-13': {
          backgroundImage: theme('backgroundImage.bg-13'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-14': {
          backgroundImage: theme('backgroundImage.bg-14'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-15': {
          backgroundImage: theme('backgroundImage.bg-15'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-16': {
          backgroundImage: theme('backgroundImage.bg-16'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-17': {
          backgroundImage: theme('backgroundImage.bg-17'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-18': {
          backgroundImage: theme('backgroundImage.bg-18'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-19': {
          backgroundImage: theme('backgroundImage.bg-19'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-20': {
          backgroundImage: theme('backgroundImage.bg-20'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-21': {
          backgroundImage: theme('backgroundImage.bg-21'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-22': {
          backgroundImage: theme('backgroundImage.bg-22'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-23': {
          backgroundImage: theme('backgroundImage.bg-23'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-24': {
          backgroundImage: theme('backgroundImage.bg-24'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-25': {
          backgroundImage: theme('backgroundImage.bg-25'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-26': {
          backgroundImage: theme('backgroundImage.bg-26'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-27': {
          backgroundImage: theme('backgroundImage.bg-27'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-28': {
          backgroundImage: theme('backgroundImage.bg-28'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-29': {
          backgroundImage: theme('backgroundImage.bg-29'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-30': {
          backgroundImage: theme('backgroundImage.bg-30'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-31': {
          backgroundImage: theme('backgroundImage.bg-31'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-32': {
          backgroundImage: theme('backgroundImage.bg-32'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-33': {
          backgroundImage: theme('backgroundImage.bg-33'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-34': {
          backgroundImage: theme('backgroundImage.bg-34'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-35': {
          backgroundImage: theme('backgroundImage.bg-35'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-36': {
          backgroundImage: theme('backgroundImage.bg-36'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-37': {
          backgroundImage: theme('backgroundImage.bg-37'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-38': {
          backgroundImage: theme('backgroundImage.bg-38'),
          color: theme('colors.paper') as string
        },
        '.bg-paired-39': {
          backgroundImage: theme('backgroundImage.bg-39'),
          color: theme('colors.ink') as string
        },
        '.bg-paired-40': {
          backgroundImage: theme('backgroundImage.bg-40'),
          color: theme('colors.ink') as string
        },
      })
    })
  ],
  safelist: [
    {
      pattern: /^bg-paired-([1-9]|[1-3][0-9]|40)$/,
    },
  ],
};
export default config;