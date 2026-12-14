import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/data/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#090b10',
          900: '#10141e',
          800: '#171d2b',
          700: '#21293c',
          600: '#2e3952',
        },
        clix: {
          red: '#dc2626',
          orange: '#ea580c',
          yellow: '#eab308',
          lightgreen: '#84cc16',
          darkgreen: '#15803d',
          lightblue: '#38bdf8',
          darkblue: '#1d4ed8',
          purple: '#7c3aed',
          pink: '#ec4899',
          brown: '#92400e',
          black: '#111827',
          gray: '#6b7280',
          white: '#f8fafc',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
