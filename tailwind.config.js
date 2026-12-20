/** @type {import('tailwindcss').Config} */
// Renkler app/globals.css içindeki CSS değişkenlerinden gelir (tek merkez).
// Marka tonları Kırılgan Zincir logosundaki gerçek piksel renklerinden alınmıştır.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (p) => ({ 50: v(`${p}-50`), 100: v(`${p}-100`), 200: v(`${p}-200`), 500: v(`${p}-500`), 600: v(`${p}-600`), 700: v(`${p}-700`), 800: v(`${p}-800`), 900: v(`${p}-900`) });

module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.ts'],
  theme: {
    extend: {
      colors: {
        ink: v('ink'),
        brand: scale('brand'),
        accent: scale('accent'),
        coral: scale('coral'),
        surface: v('surface'),
        canvas: v('canvas'),
        line: v('line'),
        muted: v('muted'),
        // Bilgi tonu marka turkuazına bağlanır
        sky: scale('accent'),
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      borderRadius: { card: '0.875rem' },
    },
  },
  plugins: [],
};
