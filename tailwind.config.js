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
        leaf: scale('leaf'),
        surface: v('surface'),
        canvas: v('canvas'),
        line: v('line'),
        muted: v('muted'),
        // Bilgi tonu marka turkuazına bağlanır
        sky: scale('accent'),
        // Ana aktör renkleri (tek merkez: globals.css)
        actor: { uretici: v('actor-uretici'), tedarikci: v('actor-tedarikci'), isletme: v('actor-isletme'), kamu: v('actor-kamu'), tuketici: v('actor-tuketici') },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
        // Başlıklar: logodaki dar, güçlü harflere yakın yarı dar yazı tipi
        display: ['"Barlow Semi Condensed"', '"Inter Variable"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '1rem' },
      boxShadow: {
        card: '0 1px 2px rgb(0 20 48 / 0.04), 0 4px 16px -6px rgb(0 20 48 / 0.08)',
        lift: '0 10px 30px -12px rgb(0 20 48 / 0.25)',
      },
    },
  },
  plugins: [],
};
