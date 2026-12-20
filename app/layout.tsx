import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'Kırılgan Zincir',
  description: 'Gıda krizleri için paydaş simülasyon platformu',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#06365A' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
