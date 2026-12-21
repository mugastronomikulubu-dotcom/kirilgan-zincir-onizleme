import Link from 'next/link';
import { KzLogo, PartnerStrip } from '@/components/Brand';
import { ChainGraphic, Icon, ActorMark } from '@/components/kimlik';
import EventCodeForm from '@/components/EventCodeForm';

const ACTORS = [
  { r: 'uretici', t: 'Üretici', d: 'Tarım, hayvancılık, enerji ve hammadde üretimi' },
  { r: 'tedarikci', t: 'Tedarikçi', d: 'Taşımacılık, depolama, soğuk zincir ve dağıtım' },
  { r: 'isletme', t: 'Gıda İşletmesi', d: 'Gıda üretim tesisleri, restoran, otel ve perakende' },
  { r: 'kamu', t: 'Kamu', d: 'Politika, düzenleme, denetim ve sosyal destek' },
  { r: 'tuketici', t: 'Tüketici', d: 'Hane halkları, gıdaya erişim ve sürdürülebilir tüketim' },
];
const STEPS = [
  { i: 'qr', t: 'Katılın', d: 'QR kodu okutun, alt sektör kodunuzla girin.' },
  { i: 'mesaj', t: 'Önerin ve müzakere edin', d: 'Alt sektörünüz krize karşı seçenek önerir, görüş bildirir.' },
  { i: 'lider', t: 'Ortak kararı oluşturun', d: 'Lider taslak hazırlar; alt sektörlerin desteğiyle karar iletilir.' },
  { i: 'grafik', t: 'Sonuçları birlikte görün', d: 'Kararlar enerji, su, gıda, ekonomi ve çevreyi zincirleme etkiler.' },
] as const;

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-white">
      <div className="kz-stripe h-1" />
      <header className="border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <KzLogo priority variant="ikon" className="h-10" />
          <Link href="/yonetici" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-brand-600 hover:bg-brand-50"><Icon name="kalkan" className="h-4 w-4" />Yönetici girişi</Link>
        </div>
      </header>

      {/* Açılış */}
      <section className="relative overflow-hidden bg-white">
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-5 py-10 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:py-16">
          <div className="kz-rise min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-semibold text-accent-700 ring-1 ring-accent-200">
              <Icon name="yaprak" className="h-3.5 w-3.5" /> Gıda · İklim · Ortak karar
            </div>
            <h1 className="mt-5"><span className="sr-only">Kırılgan Zincir: Gıda, İklim ve Ortak Karar Simülasyonu</span><KzLogo priority variant="yatay-v2" className="h-24 sm:h-32" /></h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
              Beş paydaş, beş kriz dönemi boyunca ülkenin gıda sistemini birlikte yönetir. Her karar enerjiden suya, gıdadan ekonomiye uzanan zinciri etkiler; tek bir halkanın kırılması bütün sistemi sarsar.
            </p>

            <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-card border border-line bg-white p-4 shadow-card">
                <div className="flex items-center gap-2 font-display text-lg font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-50 text-accent-700"><Icon name="qr" className="h-[18px] w-[18px]" /></span>Katılımcı girişi</div>
                <p className="mt-1.5 text-sm text-muted">Salondaki <b className="text-ink">QR kodu</b> okutun ya da altında yazan etkinlik kodunu girin.</p>
                <div className="mt-3"><EventCodeForm /></div>
              </div>
              <div className="flex flex-col rounded-card bg-brand-700 p-4 text-white shadow-card">
                <div className="flex items-center gap-2 font-display text-lg font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10"><Icon name="kalkan" className="h-[18px] w-[18px]" /></span>Yönetici girişi</div>
                <p className="mb-3 mt-1.5 text-sm text-white/75">Simülasyonu kurun, aşamaları yönetin, kararları ve göstergeleri canlı izleyin.</p>
                <Link href="/yonetici" className="mt-auto inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 font-semibold text-brand-700 transition hover:bg-accent-50">Yönetici paneline gir <Icon name="ok" className="h-4 w-4" /></Link>
              </div>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[340px] md:max-w-[460px]">
            <div className="absolute inset-6 rounded-full bg-canvas ring-1 ring-line" />
            <ChainGraphic className="relative w-full" />
          </div>
        </div>
      </section>

      {/* Aktörler */}
      <section className="w-full bg-canvas"><div className="mx-auto w-full max-w-6xl px-5 py-12">
        <div className="max-w-2xl">
          <div className="text-xs font-semibold uppercase tracking-wider text-accent-700">Beş aktör, tek zincir</div>
          <h2 className="mt-1 font-display text-3xl font-bold text-brand-700">Her paydaş zincirin bir halkası</h2>
          <p className="mt-2 text-muted">Katılımcılar bir ana aktörün alt sektörünü temsil eder. Ana aktörün lideri, alt sektörlerin desteğini toplamadan karar veremez.</p>
        </div>
        <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ACTORS.map((a) => (
            <li key={a.r} className="rounded-card border border-line bg-white p-4 shadow-card">
              <ActorMark role={a.r} size="lg" />
              <div className="mt-3 font-display text-lg font-bold">{a.t}</div>
              <p className="mt-1 text-sm leading-snug text-muted">{a.d}</p>
            </li>
          ))}
        </ul>
      </div></section>

      {/* Akış */}
      <section className="kz-band text-white">
        <div className="mx-auto max-w-6xl px-5 py-12">
          <div className="text-xs font-semibold uppercase tracking-wider text-accent-200">Nasıl işler</div>
          <div className="flex items-end justify-between gap-4"><h2 className="mt-1 font-display text-3xl font-bold">Krizden ortak karara</h2><KzLogo variant="yatay" on="dark" className="hidden h-12 sm:block" /></div>
          <ol className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.t} className="rounded-card border border-white/10 bg-white/5 p-4">
                <div className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-500 text-brand-800"><Icon name={s.i} /></span><span className="font-display text-sm font-bold text-accent-200">{i + 1}. adım</span></div>
                <div className="mt-3 font-display text-lg font-bold">{s.t}</div>
                <p className="mt-1 text-sm text-white/75">{s.d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-white/60">Bir başlangıç, beş kriz dönemi ve sonuç değerlendirmesi: yedi aşama.</p>
        </div>
      </section>

      <footer className="mt-auto border-t border-line bg-white px-5 py-8">
        <PartnerStrip maxWidth={460} className="mx-auto" />
        <p className="mt-4 text-center text-xs text-muted">Kırılgan Zincir: Gıda, İklim ve Ortak Karar Simülasyonu</p>
      </footer>
    </main>
  );
}
