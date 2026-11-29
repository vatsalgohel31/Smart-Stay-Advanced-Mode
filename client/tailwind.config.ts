import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}', './client/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)'],
        display: ['var(--font-display)'],
        mono: ['var(--font-mono)'],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface-solid)',
        primary: {
          DEFAULT: 'var(--color-primary)',
          hover: 'var(--color-primary-hover)',
          soft: 'var(--color-primary-soft)',
        },
        violetBrand: 'var(--color-violet)',
        accent: {
          DEFAULT: 'var(--color-accent)',
          soft: 'var(--color-accent-soft)',
        },
      },
      borderRadius: {
        sm: 'var(--gh-radius-sm)',
        md: 'var(--gh-radius-md)',
        lg: 'var(--gh-radius-lg)',
        xl: 'var(--gh-radius-xl)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        glass: 'var(--shadow-glass)',
        glow: 'var(--shadow-glow)',
      },
      spacing: {
        card: 'var(--space-card)',
      },
    },
  },
  plugins: [],
};

export default config;
