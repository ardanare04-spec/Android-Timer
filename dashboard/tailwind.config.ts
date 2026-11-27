import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: ['class'],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: '#0B0B0B',
        sidebar: '#141414',
        card: '#141414',
        border: '#262626',
        accent: {
          DEFAULT: '#F97316',
          hover: '#EA580C',
        },
        status: {
          online: '#22C55E',
          offline: '#EF4444',
        },
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;
