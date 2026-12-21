import '@fontsource-variable/inter';
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Kırılgan Zincir',
  description: 'Kırılgan Zincir: Gıda, İklim ve Ortak Karar Simülasyonu. Beş paydaşın gıda krizlerini birlikte yönettiği etkileşimli konferans simülasyonu.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#06365A' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
