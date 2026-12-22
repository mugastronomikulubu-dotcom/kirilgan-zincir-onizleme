import { SLOGAN } from '@/lib/metinler';
import Link from 'next/link';
import { KzLogo, PartnerStrip } from '@/components/Brand';
import { Icon, ActorMark, type IconName } from '@/components/kimlik';
import EventCodeForm from '@/components/EventCodeForm';
import { Topo, Network } from '@/components/Topo';
import Landscape from '@/components/Landscape';
import { ACTOR_GUIDE } from '@/lib/aktorler';
import type { Role } from '@/lib/types';

// Açılış sayfası. Logo kuralı: renkli logo yalnızca beyaz zeminde, negatif logo yalnızca #001430 zeminde.
// Kapsam: çıkış noktası gıda sistemi; ancak simülasyon enerji, su, tarım, lojistik, ekonomi, kamu politikası ve
// toplumsal dayanıklılığı birlikte ele alır. Metinlerde yalnızca simülasyonda gerçekten bulunan unsurlar anlatılır.

const DOMAINS: { i: IconName; t: string; d: string; k: string }[] = [
  { i: 'simsek', t: 'Enerji', d: 'Elektrik, doğal gaz, kömür ve akaryakıt arzı; santrallerden sanayiye.', k: 'Elektrik açığı üretimi, su arıtmayı ve soğuk zinciri durdurabilir.' },
  { i: 'damla', t: 'Su', d: 'Çekilen ham su, arıtılmış su ve şebeke suyu.', k: 'Tarım, enerji ve şehirler aynı suyu paylaşır.' },
  { i: 'yaprak', t: 'Tarım ve gıda', d: 'Bitkisel ve hayvansal üretim, gübre, işlenmiş gıda.', k: 'Gübre ve su azalırsa bir sonraki hasat düşer.' },
  { i: 'tedarikci', t: 'Lojistik', d: 'Taşıma kapasitesi, depolama ve soğuk zincir.', k: 'Üretilen ürün taşınamazsa sofraya ulaşmaz.' },
  { i: 'grafik', t: 'Ekonomi', d: 'Üretim maliyeti, ithalat, ihracat ve dışa bağımlılık.', k: 'Her kararın bir bedeli ve bütçeye etkisi vardır.' },
  { i: 'kullanicilar', t: 'Toplum ve politika', d: 'Gıdaya erişim, düzenleme, sosyal destek, emisyon.', k: 'Kırılgan gruplar krizden ilk ve en çok etkilenir.' },
];
const ACTORS: { r: Role; t: string; d: string }[] = [
  { r: 'uretici', t: 'Üretici', d: 'Tarım, hayvancılık, enerji, su çekimi ve hammadde üretimi' },
  { r: 'tedarikci', t: 'Tedarikçi', d: 'Enerji iletimi, taşımacılık, depolama ve soğuk zincir' },
  { r: 'isletme', t: 'Gıda İşletmesi', d: 'Gıda işleme, ambalaj, restoran, otel ve perakende' },
  { r: 'kamu', t: 'Kamu', d: 'Politika, düzenleme, su yönetimi, denetim ve sosyal destek' },
  { r: 'tuketici', t: 'Tüketici', d: 'Haneler, gıdaya erişim, alım gücü ve tüketim davranışı' },
];
const AD = Object.fromEntries(ACTORS.map((a) => [a.r, a.t])) as Record<Role, string>;
const STEPS: { i: IconName; t: string; d: string }[] = [
  { i: 'qr', t: 'Katılın ve rolünüzü öğrenin', d: 'Kodunuzla girin; temsil ettiğiniz aktör, alt sektör ve göreviniz kısaca tanıtılır.' },
  { i: 'kirik', t: 'Krizi ve kaynakları inceleyin', d: 'Ne olduğunu, hangi kaynağın azaldığını ve aktörünüzü nasıl etkilediğini görün.' },
  { i: 'mesaj', t: 'Önerin ve müzakere edin', d: 'Seçenekleri etkileriyle karşılaştırın; önerinizi, görüşünüzü ve itirazınızı yazın.' },
  { i: 'oy', t: 'Ortak kararı oylayın', d: 'Lider bir taslak açar; yeterli alt sektör desteğiyle karar iletilir, gerekirse diğer aktörler onaylar.' },
  { i: 'grafik', t: 'Etkiyi birlikte izleyin', d: 'Karar uygulanır; göstergelere ve diğer aktörlere etkisi bir sonraki krize taşınır.' },
];
// Akış şeridi yalnızca düzeni anlatır; aşama sayısı kesin değildir ve burada sayı verilmez.
const AKIS: { t: string; d: string; tur: 'bas' | 'kriz' | 'acik' | 'son' }[] = [
  { t: 'Başlangıç', d: 'Ülkenin ve zincirin durumu', tur: 'bas' },
  { t: 'İlk kriz', d: 'Zincir ilk kez zorlanır', tur: 'kriz' },
  { t: 'Sonraki kriz', d: 'Önceki kararların etkisiyle gelir', tur: 'kriz' },
  { t: 'Yeni krizler…', d: 'Gidişata göre yeni aşamalar eklenebilir', tur: 'acik' },
  { t: 'Sonuç', d: 'Yönetici simülasyonu sonlandırınca', tur: 'son' },
];

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-canvas">
      {/* Açılış alanı */}
      <section className="relative isolate overflow-hidden bg-[#001430] text-white">
        <Topo className="absolute inset-x-0 top-0 -z-10 h-[1000px] w-full [mask-image:linear-gradient(#000_55%,transparent)]" />

        <header className="mx-auto max-w-6xl px-4 pt-4">
          <nav className="flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2 shadow-lift sm:px-5" aria-label="Ana menü">
            <KzLogo priority variant="yatay" className="h-9 sm:h-11" />
            <div className="flex items-center gap-1 sm:gap-2">
              <a href="#kapsam" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 md:inline-flex">Kapsam</a>
              <a href="#aktorler" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 md:inline-flex">Aktörler</a>
              <a href="#isleyis" className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 md:inline-flex">İşleyiş</a>
              <Link href="/yonetici" className="kz-press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"><Icon name="kalkan" className="h-4 w-4" />Yönetici</Link>
            </div>
          </nav>
        </header>

        <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-5 pb-12 pt-10 md:pt-14 lg:grid-cols-[1.1fr_1fr] lg:pb-14 lg:pt-10">
          <div className="min-w-0">
            <p className="kz-rise text-[13px] font-semibold uppercase tracking-[.18em] text-accent-200">Kırılgan Zincir</p>
            <h1 style={{ animationDelay: '.08s' }} className="kz-rise mt-4 font-display text-[clamp(2.4rem,6.4vw,4.6rem)] font-bold leading-[1.02] tracking-tight">
              {SLOGAN ?? 'Gıda, iklim ve ortak karar simülasyonu'}
            </h1>
            <p className="kz-rise mt-5 max-w-xl text-[17px] leading-relaxed text-white/80" style={{ animationDelay: '.16s' }}>
              <b className="text-white">Kırılgan Zincir</b>, iklim kaynaklı krizlerde gıda sistemini ayakta tutan bağlantıları görünür kılan bir ortak karar simülasyonudur. Enerji, su, tarım, lojistik, ekonomi ve kamu politikaları aynı zincirin halkalarıdır; beş aktör art arda gelen krizlerde birlikte karar verir ve her kararın zincirleme etkisini anında görür.
            </p>
            <ul className="kz-rise mt-5 flex flex-wrap gap-2" style={{ animationDelay: '.22s' }} aria-label="Simülasyonun ele aldığı alanlar">{['Gıda', 'Enerji', 'Su', 'Tarım', 'Lojistik', 'Ekonomi', 'Toplum'].map((t) => <li key={t} className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white/80">{t}</li>)}</ul>
            <div className="kz-rise mt-7 flex flex-wrap gap-3" style={{ animationDelay: '.28s' }}>
              <a href="#katil" className="kz-press inline-flex min-h-[52px] items-center gap-2 rounded-xl bg-accent-500 px-6 font-semibold text-brand-800 hover:bg-accent-200"><Icon name="qr" />Katılımcı girişi</a>
              <Link href="/yonetici" className="kz-press inline-flex min-h-[52px] items-center gap-2 rounded-xl px-6 font-semibold text-white ring-1 ring-white/40 hover:bg-white/10"><Icon name="kalkan" />Yönetici girişi</Link>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[440px] lg:max-w-[500px]"><Network className="h-auto w-full" /></div>
        </div>

        {/* Hareketli zincir manzarası: gökyüzü şeffaf başlar, açılış metninin zeminine dikişsiz karışır */}
        <div className="pointer-events-none relative -mt-24 h-[330px] w-full overflow-hidden sm:-mt-32 sm:h-[clamp(360px,40vw,820px)] lg:-mt-40">
          <Landscape className="absolute inset-0 h-full w-full" />
        </div>

        {/* Akış şeridi: açık uçlu */}
        <div className="border-t border-white/10 bg-[#001430]">
          <ol className="mx-auto grid max-w-6xl grid-cols-1 px-5 py-6 sm:grid-cols-5 sm:py-7" aria-label="Simülasyonun akışı; aşama sayısı senaryoya göre değişir">
            {AKIS.map((s, i) => (
              <li key={s.t} className="relative flex gap-4 pb-5 last:pb-0 sm:block sm:pb-0 sm:pr-4">
                {i < AKIS.length - 1 && <svg aria-hidden preserveAspectRatio="none" viewBox="0 0 100 100" className="absolute bottom-0 left-[7px] top-4 h-[calc(100%-16px)] w-0.5 overflow-visible sm:left-4 sm:top-[7px] sm:h-0.5 sm:w-[calc(100%-16px)]">
                  <path d="M0 0 V100" className="sm:hidden" stroke="rgba(255,255,255,.22)" strokeWidth="2" vectorEffect="non-scaling-stroke" /><path d="M0 0 H100" className="hidden sm:block" stroke="rgba(255,255,255,.22)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
                  <path d="M0 0 V100" className="kz-flow sm:hidden" stroke={AKIS[i + 1].tur === 'acik' || s.tur === 'acik' ? '#FC4843' : '#1EB4C4'} strokeWidth="2.5" vectorEffect="non-scaling-stroke" /><path d="M0 0 H100" className="kz-flow hidden sm:block" stroke={AKIS[i + 1].tur === 'acik' || s.tur === 'acik' ? '#FC4843' : '#1EB4C4'} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                </svg>}
                <span aria-hidden className={`relative mt-1 block h-4 w-4 flex-none rounded-full sm:mt-0 ${s.tur === 'bas' ? 'bg-accent-500' : s.tur === 'son' ? 'bg-leaf-500' : s.tur === 'acik' ? 'border-2 border-dashed border-coral-500 bg-[#001430]' : 'bg-coral-500'}`} />
                <span className="block sm:mt-3"><span className="block font-display text-xl font-bold leading-tight">{s.t}</span><span className="mt-0.5 block text-sm leading-snug text-white/70">{s.d}</span></span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Katılım */}
      <section id="katil" className="mx-auto w-full max-w-6xl scroll-mt-6 px-4 pt-10">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1.3fr_1fr]">
          <div className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-card sm:p-7">
            <div className="text-[12px] font-semibold uppercase tracking-[.16em] text-accent-700">Katılımcı girişi</div>
            <h2 className="mt-1 font-display text-3xl font-bold leading-tight text-brand-700">Simülasyona katılın</h2>
            <p className="mt-2 text-[15px] text-slate-600">Salondaki <b className="text-ink">QR kodu</b> okutun ya da etkinlik kodunu girin. Ardından size verilen alt sektör kodunu yazacaksınız. Ön bilgi gerekmez: sistem rolünüzü tanıtır ve her adımda sıradaki işi gösterir.</p>
            <div className="mt-4"><EventCodeForm /></div>
          </div>
          <div className="flex min-w-0 flex-col rounded-2xl bg-brand-700 p-5 text-white shadow-card sm:p-7">
            <div className="text-[12px] font-semibold uppercase tracking-[.16em] text-accent-200">Yönetici</div>
            <h2 className="mt-1 font-display text-3xl font-bold leading-tight">Oturumu yönetin</h2>
            <p className="mb-4 mt-2 text-[15px] text-white/75">Kurguyu hazırlayın, aşamaları açın, öneri, karar ve onay süreçlerini canlı izleyin, sonuç raporunu oluşturun.</p>
            <Link href="/yonetici" className="mt-auto inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 font-semibold text-brand-700 hover:bg-accent-50">Yönetici paneline gir <Icon name="ok" className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      {/* Kapsam */}
      <section id="kapsam" className="mx-auto w-full max-w-6xl scroll-mt-6 px-5 py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[.16em] text-accent-700">Kapsam</div>
            <h2 className="mt-1 font-display text-4xl font-bold leading-tight text-brand-700">Gıda ile başlar, gıdayla sınırlı kalmaz</h2>
            <p className="mt-4 text-[17px] leading-relaxed text-slate-700">Bir kuraklık yalnızca hasadı değil; santrallerin soğutma suyunu, şehirlerin şebekesini ve gıdanın fiyatını da etkiler. Kırılgan Zincir'in simülasyon modeli kaynakları, üretim faaliyetlerini ve ülke göstergelerini birbirine bağlar. Böylece bir alandaki karar diğer alanlara zincirleme yansır.</p>
            <p className="mt-3 text-[15px] text-slate-600">Ülkenin durumu beş göstergeyle izlenir: <b>gıda arzı</b>, <b>gıdaya erişim</b>, <b>ekonomik denge</b>, <b>üretim ve tedarik sürekliliği</b>, <b>sistem dayanıklılığı</b>.</p>
          </div>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {DOMAINS.map((d) => (
              <li key={d.t} className="rounded-2xl border border-line bg-white p-5">
                <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-full border border-accent-200 text-accent-700"><Icon name={d.i} /></span><b className="font-display text-xl">{d.t}</b></div>
                <p className="mt-2 text-sm text-slate-700">{d.d}</p>
                <p className="mt-2 border-t border-line pt-2 text-sm text-muted">{d.k}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Aktörler */}
      <section id="aktorler" className="w-full scroll-mt-6 border-y border-line bg-white"><div className="mx-auto w-full max-w-6xl px-5 py-16">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_2fr] lg:items-end">
          <div>
            <div className="text-[12px] font-semibold uppercase tracking-[.16em] text-accent-700">Aktörler</div>
            <h2 className="mt-1 font-display text-4xl font-bold leading-tight text-brand-700">Beş aktör, tek zincir</h2>
          </div>
          <p className="text-[15px] text-slate-600">Her katılımcı bir ana aktörün alt sektörünü temsil eder. Alt sektörler öneri verir ve oylar; ana aktörün lideri ortak karar taslağını hazırlar ve yeterli destek olmadan karar iletemez. Bazı kararlar başka bir aktörün onayını gerektirir.</p>
        </div>
        <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ACTORS.map((a) => (
            <li key={a.r} className="flex flex-col rounded-2xl border border-line bg-canvas p-5">
              <ActorMark role={a.r} size="lg" />
              <div className="mt-4 font-display text-xl font-bold">{a.t}</div>
              <p className="mt-1 text-sm leading-snug text-slate-600">{a.d}</p>
              <div className="mt-auto pt-4">
                <div className="border-t border-line pt-3 text-xs font-semibold text-muted">Kararı en çok etkiler</div>
                <ul className="mt-2 flex flex-wrap gap-1.5">{ACTOR_GUIDE[a.r].affects.map((r) => <li key={r} title={AD[r]}><ActorMark role={r} size="sm" /><span className="sr-only">{AD[r]}</span></li>)}</ul>
              </div>
            </li>
          ))}
        </ul>
      </div></section>

      {/* İşleyiş */}
      <section id="isleyis" className="mx-auto w-full max-w-6xl scroll-mt-6 px-4 py-16">
        <div className="relative overflow-hidden rounded-3xl bg-[#001430] p-6 text-white sm:p-10">
          <div className="relative flex flex-wrap items-end justify-between gap-4">
            <div><div className="text-[12px] font-semibold uppercase tracking-[.16em] text-accent-200">İşleyiş</div><h2 className="mt-1 font-display text-4xl font-bold leading-tight">Krizden ortak karara</h2></div>
            <KzLogo variant="yatay" on="dark" className="hidden h-12 sm:block" />
          </div>
          <ol className="relative mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map((s, i) => (
              <li key={s.t} className="bg-[#001430] p-5">
                <div className="flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-full border border-accent-500/60 text-accent-200"><Icon name={s.i} /></span><span className="font-display text-2xl font-bold text-white/25">{String(i + 1).padStart(2, '0')}</span></div>
                <div className="mt-4 font-display text-lg font-bold leading-snug">{s.t}</div>
                <p className="mt-1 text-sm text-white/70">{s.d}</p>
              </li>
            ))}
          </ol>
          <p className="relative mt-6 text-sm text-white/60">Bu adımlar her krizde yinelenir. Kaç kriz yaşanacağını senaryonun gidişatı belirler; simülasyonu yönetici sonlandırır. Seyirciler süreci ve sonuçları büyük ekrandan izler.</p>
        </div>
      </section>

      <footer className="mt-auto border-t border-line bg-white px-5 py-10">
        <div className="mx-auto max-w-6xl">
          <div className="text-center text-[11px] font-semibold uppercase tracking-[.16em] text-muted">Paydaşlar ve destekleyen kurumlar</div>
          <PartnerStrip label={false} maxWidth={560} className="mx-auto mt-4" />
          <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-line pt-6 sm:flex-row">
            <KzLogo variant="yatay" className="h-10" />
            <p className="text-center text-xs text-muted">Kırılgan Zincir · Gıda, İklim ve Ortak Karar Simülasyonu</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
