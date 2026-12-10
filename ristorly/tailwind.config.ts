import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F8FAFC',
        surface: '#FFFFFF',
        ink: '#26364A',
        muted: '#64748B',
        line: '#E2E8F0',
        gold: { DEFAULT: '#D8A65B', dark: '#8A5F1F', soft: '#FBF3E4' },
        success: { DEFAULT: '#16856B', soft: '#E8F5F1' },
        danger: { DEFAULT: '#B42318', soft: '#FEF3F2' },
      },
      fontFamily: {
        // System stack on purpose: no font download on slow/low-end Android connections.
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      borderRadius: { DEFAULT: '0.5rem', lg: '0.625rem' },
    },
  },
  plugins: [],
};
export default config;
