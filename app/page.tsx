import Link from 'next/link';
import { KzLogo, PartnerStrip } from '@/components/Brand';
import { Icon, ActorMark } from '@/components/kimlik';
import EventCodeForm from '@/components/EventCodeForm';
import Landscape from '@/components/Landscape';

// Açılış: büyük illüstrasyonlu açılış alanı, kurumsal kimlik, iki giriş, aktörler, işleyiş ve paydaşlar.
// Logo kuralı: renkli logo yalnızca beyaz zeminde, negatif logo yalnızca #001430 zeminde.
const ACTORS = [
  { r: 'uretici', t: 'Üretici', d: 'Tarım, hayvancılık, enerji ve hammadde üretimi', k: 'Toprak · su · enerji' },
  { r: 'tedarikci', t: 'Tedarikçi', d: 'Taşımacılık, depolama, soğuk zincir ve dağıtım', k: 'Akış · lojistik' },
  { r: 'isletme', t: 'Gıda İşletmesi', d: 'Gıda üretim tesisleri, restoran, otel ve perakende', k: 'Dönüştürme · arz' },
  { r: 'kamu', t: 'Kamu', d: 'Politika, düzenleme, denetim ve sosyal destek', k: 'Kural · denge' },
  { r: 'tuketici', t: 'Tüketici', d: 'Hane halkları, gıdaya erişim ve sürdürülebilir tüketim', k: 'Erişim · talep' },
];
const STEPS = [
  { i: 'qr', t: 'Katılın', d: 'QR kodu okutun, alt sektör kodunuzla girin. Rolünüz size kısaca tanıtılır.' },
  { i: 'kirik', t: 'Krizi inceleyin', d: 'Ne oldu, hangi kaynak azaldı, aktörünüzü nasıl etkiliyor: sade dille.' },
  { i: 'mesaj', t: 'Önerin ve müzakere edin', d: 'Seçenekleri karşılaştırın, gerekçenizle önerin, görüş ve itirazınızı yazın.' },
  { i: 'lider', t: 'Ortak kararı oluşturun', d: 'Lider taslak açar; alt sektörlerin desteğiyle karar iletilir.' },
  { i: 'grafik', t: 'Sonucu birlikte görün', d: 'Kararlar enerji, su, gıda, ekonomi ve çevreyi zincirleme etkiler.' },
] as const;
const STAGES = ['Başlangıç', 'Kriz 1', 'Kriz 2', 'Kriz 3', 'Kriz 4', 'Kriz 5', 'Sonuç'];

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-canvas">
      {/* Açılış alanı */}
      <section className="relative isolate overflow-hidden bg-[#001430] text-white">
        <Landscape className="absolute inset-x-0 bottom-0 -z-10 h-[62%] w-full sm:h-[70%]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-1/2 bg-gradient-to-b from-[#001430] to-transparent" />

        <header className="relative mx-auto max-w-6xl px-4 pt-4">
          <nav className="flex items-center justify-between gap-3 rounded-full bg-white px-3 py-2 shadow-lift sm:px-5" aria-label="Ana menü">
            <KzLogo priority variant="yatay" className="h-9 sm:h-11" />
            <div className="flex items-center gap-1 sm:gap-2">
              <a href="#nedir" className="hidden rounded-full px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 md:inline-flex">Nedir?</a>
              <a href="#aktorler" className="hidden rounded-full px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 md:inline-flex">Aktörler</a>
              <a href="#nasil" className="hidden rounded-full px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 md:inline-flex">Nasıl işler?</a>
              <Link href="/yonetici" className="kz-press inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"><Icon name="kalkan" className="h-4 w-4" />Yönetici</Link>
            </div>
          </nav>
        </header>

        <div className="relative mx-auto max-w-6xl px-5 pb-[70vw] pt-10 sm:pb-[30vw] md:pb-[22rem] md:pt-16 lg:pb-[24rem]">
          <div className="kz-rise flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[.18em] text-accent-200">
            <span>Gıda</span><span className="h-1 w-1 rounded-full bg-coral-500" /><span>İklim</span><span className="h-1 w-1 rounded-full bg-coral-500" /><span>Ortak karar</span>
          </div>
          <h1 className="kz-rise mt-4 max-w-4xl font-display text-[clamp(2.6rem,8vw,5.5rem)] font-bold uppercase leading-[.92] tracking-tight" style={{ animationDelay: '.08s' }}>
            Kırılgan <span className="text-accent-500">Zincir</span>
            <span className="mt-3 block text-[clamp(1.05rem,2.4vw,1.6rem)] font-semibold normal-case tracking-normal text-white/90">Gıda, İklim ve Ortak Karar Simülasyonu</span>
          </h1>
          <p className="kz-rise mt-5 max-w-2xl text-base leading-relaxed text-white/80 sm:text-lg" style={{ animationDelay: '.16s' }}>
            Beş aktör, beş kriz dönemi boyunca ülkenin gıda sistemini birlikte yönetir. Her karar enerjiden suya, gıdadan ekonomiye uzanan zinciri etkiler; tek bir halkanın kırılması bütün sistemi sarsar.
          </p>
          <div className="kz-rise mt-7 flex flex-wrap gap-3" style={{ animationDelay: '.24s' }}>
            <a href="#katil" className="kz-press inline-flex min-h-[52px] items-center gap-2 rounded-full bg-accent-500 px-6 font-semibold text-brand-800 shadow-lift hover:bg-accent-200"><Icon name="qr" />Katılımcı olarak katıl</a>
            <Link href="/yonetici" className="kz-press inline-flex min-h-[52px] items-center gap-2 rounded-full bg-leaf-600 px-6 font-semibold text-white shadow-lift hover:bg-leaf-700"><Icon name="kalkan" />Yönetici girişi</Link>
          </div>
        </div>

        {/* Aşama şeridi (açılış alanının altında) */}
        <div className="absolute inset-x-0 bottom-5 hidden px-3 sm:block">
          <ol className="mx-auto flex max-w-4xl items-center gap-1 overflow-x-auto rounded-2xl bg-[#001430]/75 p-2 ring-1 ring-white/10 backdrop-blur" aria-label="Simülasyonun yedi aşaması">
            {STAGES.map((s, i) => (
              <li key={s} className={`flex min-w-[64px] flex-1 flex-col items-center rounded-xl px-2 py-1.5 ${i === 0 ? 'bg-white/10' : ''}`}>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60">{i === 0 ? 'Aşama' : i === 6 ? 'Final' : 'Kriz'}</span>
                <span className="font-display text-sm font-bold">{s}</span>
                <span className={`mt-1 h-0.5 w-8 rounded-full ${i === 0 ? 'bg-accent-500' : i === 6 ? 'bg-leaf-500' : 'bg-coral-500/80'}`} />
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Katılım kartı */}
      <section id="katil" className="relative z-10 mx-auto -mt-2 w-full max-w-6xl scroll-mt-6 px-4 pt-8">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.3fr_1fr]">
          <div className="min-w-0 rounded-3xl border border-line bg-white p-5 shadow-lift sm:p-7">
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-50 text-accent-700"><Icon name="qr" className="h-6 w-6" /></span>
              <div><div className="text-[11px] font-semibold uppercase tracking-[.14em] text-accent-700">Katılımcı girişi</div><h2 className="font-display text-2xl font-bold leading-tight">Etkinliğe katılın</h2></div></div>
            <p className="mt-2 text-sm text-muted">Salondaki <b className="text-ink">QR kodu</b> okutun ya da altında yazan etkinlik kodunu girin. Sonraki ekranda alt sektör kodunuzu yazacaksınız; ön bilgi gerekmez, sistem size adım adım yol gösterir.</p>
            <div className="mt-4"><EventCodeForm /></div>
          </div>
          <div className="flex min-w-0 flex-col rounded-3xl bg-brand-700 p-5 text-white shadow-lift sm:p-7">
            <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10"><Icon name="kalkan" className="h-6 w-6" /></span>
              <div><div className="text-[11px] font-semibold uppercase tracking-[.14em] text-accent-200">Yönetici</div><h2 className="font-display text-2xl font-bold leading-tight">Simülasyonu yönetin</h2></div></div>
            <p className="mb-4 mt-2 text-sm text-white/75">Kurguyu hazırlayın, aşamaları açın, kararları ve göstergeleri canlı izleyin, sonuç raporunu oluşturun.</p>
            <Link href="/yonetici" className="kz-press mt-auto inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 font-semibold text-brand-700 transition hover:bg-accent-50">Yönetici paneline gir <Icon name="ok" className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      {/* Nedir */}
      <section id="nedir" className="mx-auto w-full max-w-6xl scroll-mt-6 px-5 py-14">
        <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[1.1fr_1fr]">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-accent-700"><Icon name="yaprak" className="h-4 w-4" />Kırılgan Zincir nedir?</div>
            <h2 className="mt-1 font-display text-4xl font-bold leading-tight text-brand-700">Tarladan sofraya uzanan zinciri <span className="text-accent-700">birlikte</span> ayakta tutmak</h2>
            <p className="mt-3 text-[17px] leading-relaxed text-slate-700">Kırılgan Zincir; kuraklık, enerji açığı ve fiyat şoku gibi iklim kaynaklı krizlerde gıda sisteminin nasıl etkilendiğini deneyimleten bir ortak karar simülasyonudur. Katılımcılar zincirin farklı halkalarını temsil eder, müzakere eder ve kararlarının diğer aktörlere ve ülkeye etkisini canlı olarak görür.</p>
          </div>
          <ul className="grid grid-cols-3 gap-3">
            {[['5', 'ana aktör', 'kullanicilar'], ['7', 'aşama', 'zincir'], ['1', 'ortak karar', 'kalkan']].map(([n, l, ic]) => (
              <li key={l} className="rounded-3xl border border-line bg-white p-4 text-center shadow-card">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-leaf-50 text-leaf-700"><Icon name={ic} /></span>
                <div className="mt-2 font-display text-4xl font-bold text-brand-700">{n}</div>
                <div className="text-sm text-muted">{l}</div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Aktörler */}
      <section id="aktorler" className="w-full scroll-mt-6 bg-white"><div className="mx-auto w-full max-w-6xl px-5 py-14">
        <div className="max-w-2xl">
          <div className="text-sm font-semibold text-accent-700">Beş aktör, tek zincir</div>
          <h2 className="mt-1 font-display text-4xl font-bold leading-tight text-brand-700">Her paydaş zincirin bir halkası</h2>
          <p className="mt-2 text-muted">Katılımcılar bir ana aktörün alt sektörünü temsil eder. Ana aktörün lideri, alt sektörlerin desteğini toplamadan karar veremez.</p>
        </div>
        <ul className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {ACTORS.map((a, i) => (
            <li key={a.r} className="kz-rise group relative overflow-hidden rounded-3xl border border-line bg-canvas p-5 transition hover:-translate-y-1 hover:shadow-lift" style={{ animationDelay: `${i * 0.06}s` }}>
              <span aria-hidden className={`absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-15 bg-actor-${a.r}`} />
              <ActorMark role={a.r} size="lg" />
              <div className="mt-4 font-display text-xl font-bold">{a.t}</div>
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">{a.k}</div>
              <p className="mt-2 text-sm leading-snug text-slate-700">{a.d}</p>
            </li>
          ))}
        </ul>
      </div></section>

      {/* Nasıl işler */}
      <section id="nasil" className="mx-auto w-full max-w-6xl scroll-mt-6 px-4 py-14">
        <div className="kz-band relative overflow-hidden rounded-[2rem] p-6 text-white sm:p-10">
          <svg aria-hidden viewBox="0 0 200 200" className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 opacity-10"><circle cx="100" cy="100" r="80" fill="none" stroke="#1EB4C4" strokeWidth="14" /><circle cx="150" cy="150" r="46" fill="none" stroke="#FC4843" strokeWidth="10" /></svg>
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div><div className="text-sm font-semibold text-accent-200">Nasıl işler?</div><h2 className="mt-1 font-display text-4xl font-bold leading-tight">Krizden <span className="text-accent-500">ortak karara</span></h2></div>
            <KzLogo variant="yatay" on="dark" className="hidden h-12 sm:block" />
          </div>
          <ol className="relative mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map((s, i) => (
              <li key={s.t} className="rounded-2xl border border-white/10 bg-white/5 p-4 transition hover:bg-white/10">
                <div className="flex items-center gap-2"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-500 text-brand-800"><Icon name={s.i} /></span><span className="font-display text-sm font-bold text-accent-200">{i + 1}. adım</span></div>
                <div className="mt-3 font-display text-lg font-bold">{s.t}</div>
                <p className="mt-1 text-sm text-white/75">{s.d}</p>
              </li>
            ))}
          </ol>
          <p className="relative mt-6 text-sm text-white/60">Bir başlangıç, beş kriz dönemi ve sonuç değerlendirmesi: yedi aşama. Seyirciler süreci büyük ekrandan izler.</p>
        </div>
      </section>

      <footer className="mt-auto border-t border-line bg-white px-5 py-10">
        <div className="mx-auto max-w-6xl">
          <div className="text-center text-[11px] font-semibold uppercase tracking-[.16em] text-muted">Paydaşlar ve destekleyen kurumlar</div>
          <PartnerStrip maxWidth={520} className="mx-auto mt-3" />
          <div className="mt-6 flex flex-col items-center justify-between gap-3 border-t border-line pt-5 sm:flex-row">
            <KzLogo variant="yatay" className="h-10" />
            <p className="text-center text-xs text-muted">Kırılgan Zincir: Gıda, İklim ve Ortak Karar Simülasyonu</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
