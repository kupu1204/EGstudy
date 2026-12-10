/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#7C3AED', 400: '#A78BFA', 100: '#EDE9FE', 50: '#F5F3FF', 700: '#6D28D9', 900: '#2E1065' },
        canvas: '#F8F7FC',
        ink: '#1F2937',
        ok: '#22C55E',
        bad: '#EF4444',
        night: { DEFAULT: '#14121C', card: '#1E1B29', line: '#2E2A3D' },
      },
      fontFamily: {
        sans: ['Pretendard', '"Apple SD Gothic Neo"', '"Malgun Gothic"', '"Noto Sans KR"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: { xl2: '1.25rem' },
      keyframes: {
        pop: { '0%': { transform: 'scale(.96)', opacity: '0' }, '100%': { transform: 'scale(1)', opacity: '1' } },
        shake: { '0%,100%': { transform: 'translateX(0)' }, '25%': { transform: 'translateX(-5px)' }, '75%': { transform: 'translateX(5px)' } },
        fadeup: { '0%': { transform: 'translateY(6px)', opacity: '0' }, '100%': { transform: 'translateY(0)', opacity: '1' } },
      },
      animation: { pop: 'pop .22s ease-out', shake: 'shake .3s ease-in-out', fadeup: 'fadeup .25s ease-out' },
    },
  },
  plugins: [],
};
