import Link from 'next/link';
import { KzLogo, PartnerStrip } from '@/components/Brand';

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-5 py-10">
        <div className="rounded-card border border-line bg-white p-6 sm:p-8">
          <KzLogo priority className="mx-auto h-20 sm:h-24" />
          <p className="mt-6 text-center text-base leading-relaxed text-muted">
            Beş paydaşın gıda krizlerini birlikte yönettiği, kararların ülkenin gıda sistemine etkisini gösteren etkileşimli simülasyon.
          </p>
          <div className="mt-6 rounded-lg bg-brand-50 px-4 py-3 text-sm text-brand-600">
            Katılımcıysanız etkinlikte gösterilen <b>QR kodu</b> okutun. Giriş bağlantısı size özel olarak verilir.
          </div>
          <Link href="/yonetici" className="mt-4 flex min-h-[44px] items-center justify-center rounded-lg bg-brand-600 px-4 py-3 font-medium text-white hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2">Yönetici paneli</Link>
        </div>
      </div>
      <footer className="border-t border-line bg-white px-5 py-6">
        <PartnerStrip maxWidth={440} className="mx-auto" />
      </footer>
    </main>
  );
}
