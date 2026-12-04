import type { Config } from 'tailwindcss'

// Lumen Studios brand tokens — kept in sync with lumenstudio.fyi's own design system
// (LumenDocs' docs/.vitepress/theme/custom.css: purple/blue accent on a near-black base).
export default {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        lumen: {
          bg: '#07060b',
          'bg-soft': '#110d19',
          'bg-elv': '#150f20',
          border: 'rgba(185, 164, 220, 0.14)',
          text: '#f5f0ff',
          'text-muted': '#b6adc5',
          'text-faint': '#877d98',
          brand: '#7b3ff2',
          'brand-hover': '#8f57f5',
          'brand-active': '#6b32df',
          'brand-soft': 'rgba(123, 63, 242, 0.14)',
          accent: '#5ec4ff',
          'accent-soft': 'rgba(94, 196, 255, 0.14)',
          danger: '#f2556b',
          success: '#3fcf8e',
        },
      },
      borderRadius: {
        lumen: '10px',
      },
      boxShadow: {
        lumen: '0 12px 32px rgba(123, 63, 242, 0.18)',
        'lumen-hover': '0 16px 40px rgba(123, 63, 242, 0.28)',
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
} satisfies Config
