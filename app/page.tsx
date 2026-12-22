import { SLOGAN } from '@/lib/metinler';
import Link from 'next/link';
import { KzLogo, PartnerStrip } from '@/components/Brand';
import { Icon, ActorMark, type IconName } from '@/components/kimlik';
import EventCodeForm from '@/components/EventCodeForm';
import { Topo, Network } from '@/components/Topo';
import Landscape from '@/components/Landscape';
import { CanliZincir } from '@/components/CanliZincir';
import { Belir, Sayac, AsamaSeridi } from '@/components/Hareket';

// Açılış sayfası (4. tur): sinematik, tam ekran "Canlı Zincir" sahnesi; büyük tipografi; aşama şeridi.
// Logo kuralı: renkli logo yalnızca beyaz zeminde, negatif logo yalnızca düz #001430 zeminde.
// Slogan onay bekliyor (lib/metinler.ts); onaylanana kadar tarafsız başlık kullanılır.

const DOMAINS: { i: IconName; t: string; d: string; k: string; c: string }[] = [
  { i: 'simsek', t: 'Enerji', d: 'Elektrik, doğal gaz, kömür ve akaryakıt arzı; santrallerden sanayiye.', k: 'Elektrik açığı üretimi, su arıtmayı ve soğuk zinciri durdurabilir.', c: '#F2A33A' },
  { i: 'damla', t: 'Su', d: 'Çekilen ham su, arıtılmış su ve şebeke suyu.', k: 'Tarım, enerji ve şehirler aynı suyu paylaşır.', c: '#1EB4C4' },
  { i: 'yaprak', t: 'Tarım ve gıda', d: 'Bitkisel ve hayvansal üretim, gübre, işlenmiş gıda.', k: 'Gübre ve su azalırsa bir sonraki hasat düşer.', c: '#2E9E64' },
  { i: 'tedarikci', t: 'Lojistik', d: 'Taşıma kapasitesi, depolama ve soğuk zincir.', k: 'Üretilen ürün taşınamazsa sofraya ulaşmaz.', c: '#0B6E7D' },
  { i: 'grafik', t: 'Ekonomi', d: 'Üretim maliyeti, ithalat, ihracat ve dışa bağımlılık.', k: 'Her kararın bir bedeli ve bütçeye etkisi vardır.', c: '#1E5A93' },
  { i: 'kullanicilar', t: 'Toplum ve politika', d: 'Gıdaya erişim, düzenleme, sosyal destek, emisyon.', k: 'Kırılgan gruplar krizden ilk ve en çok etkilenir.', c: '#D93A37' },
];
const ACTORS = [
  { r: 'uretici', t: 'Üretici', d: 'Tarım, hayvancılık, enerji, su çekimi ve hammadde üretimi' },
  { r: 'tedarikci', t: 'Tedarikçi', d: 'Enerji iletimi, taşımacılık, depolama ve soğuk zincir' },
  { r: 'isletme', t: 'Gıda İşletmesi', d: 'Gıda işleme, ambalaj, restoran, otel ve perakende' },
  { r: 'kamu', t: 'Kamu', d: 'Politika, düzenleme, su yönetimi, denetim ve sosyal destek' },
  { r: 'tuketici', t: 'Tüketici', d: 'Haneler, gıdaya erişim, alım gücü ve tüketim davranışı' },
];
const STEPS: { i: IconName; t: string; d: string }[] = [
  { i: 'qr', t: 'Katılın ve rolünüzü öğrenin', d: 'Kodunuzla girin; temsil ettiğiniz aktör, alt sektör ve göreviniz kısaca tanıtılır.' },
  { i: 'kirik', t: 'Krizi ve kaynakları inceleyin', d: 'Ne olduğunu, hangi kaynağın azaldığını ve aktörünüzü nasıl etkilediğini görün.' },
  { i: 'mesaj', t: 'Önerin ve müzakere edin', d: 'Seçenekleri etkileriyle karşılaştırın; önerinizi, görüşünüzü ve itirazınızı yazın.' },
  { i: 'oy', t: 'Ortak kararı oylayın', d: 'Lider bir taslak açar; yeterli alt sektör desteğiyle karar iletilir, gerekirse diğer aktörler onaylar.' },
  { i: 'grafik', t: 'Etkiyi birlikte izleyin', d: 'Karar uygulanır; göstergelere ve diğer aktörlere etkisi bir sonraki krize taşınır.' },
];
const STAGES = [
  { k: 'Aşama 1', t: 'Başlangıç', c: '#1EB4C4' },
  { k: 'Aşama 2', t: '1. Kriz', c: '#FC4843' },
  { k: 'Aşama 3', t: '2. Kriz', c: '#F2A33A' },
  { k: 'Aşama 4', t: '3. Kriz', c: '#FC4843' },
  { k: 'Aşama 5', t: '4. Kriz', c: '#F2A33A' },
  { k: 'Aşama 6', t: '5. Kriz', c: '#FC4843' },
  { k: 'Aşama 7', t: 'Sonuç', c: '#2E9E64' },
];

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col bg-[#F3F6F9]">
      {/* ================= Açılış sahnesi ================= */}
      <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden bg-[#001430] text-white">
        <Topo className="absolute inset-0 -z-20 h-full w-full opacity-70" />
        <CanliZincir className="absolute inset-0 -z-10 h-full w-full" ayar={{ zincirY: 0.7, x0: 0.25, x1: 0.75, hedef: 'sahne-zincir' }} mobilAyar={{ zincirY: 0.69, x0: 0.17, x1: 0.83 }} />
        {/* metin okunurluğu için üstten ve alttan yumuşak perde */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[52%] bg-gradient-to-b from-[#001430] via-[#001430]/80 to-transparent" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-[#001430] to-transparent" />

        <header className="kz-rise relative z-10 mx-auto w-full max-w-[1240px] px-4 pt-4 sm:px-6">
          <nav className="flex items-center justify-between gap-3 rounded-full bg-white py-2 pl-5 pr-2 shadow-lift" aria-label="Ana menü">
            <KzLogo priority variant="yatay" className="h-9 sm:h-11" />
            <div className="flex items-center gap-1 sm:gap-2">
              {[['#kapsam', 'Kapsam'], ['#aktorler', 'Aktörler'], ['#isleyis', 'İşleyiş'], ['#katil', 'Katılım']].map(([h, t]) => (
                <a key={h} href={h} className="hidden rounded-full px-4 py-2 text-[15px] font-semibold text-brand-700 transition hover:bg-brand-50 lg:inline-flex">{t}</a>
              ))}
              <Link href="/yonetici" className="kz-press inline-flex min-h-[46px] items-center gap-1.5 rounded-full bg-brand-600 px-5 text-sm font-semibold text-white transition hover:bg-brand-700"><Icon name="kalkan" className="h-4 w-4" />Yönetici</Link>
            </div>
          </nav>
        </header>

        <div className="relative z-10 mx-auto flex w-full max-w-[1240px] flex-1 flex-col items-center px-5 pt-8 text-center sm:pt-10 lg:pt-10">
          <p className="kz-rise inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[.06] px-4 py-1.5 text-[13px] font-semibold text-accent-200 backdrop-blur" style={{ animationDelay: '.1s' }}>
            <span className="relative flex h-2 w-2"><span className="kz-ping absolute inset-0 rounded-full bg-coral-500" style={{ animationDuration: '2.4s' }} /><span className="relative h-2 w-2 rounded-full bg-coral-500" /></span>
            Kırılgan Zincir
          </p>
          <h1 className="kz-rise mt-5 max-w-5xl font-display text-[clamp(2.7rem,min(7vw,10vh),6.2rem)] font-bold leading-[.95] tracking-[-0.01em]" style={{ animationDelay: '.2s' }}>
            {SLOGAN ?? 'Gıda, iklim ve ortak karar simülasyonu'}
          </h1>
          <p className="kz-rise mt-5 max-w-2xl text-[17px] leading-relaxed text-white/80 sm:text-lg" style={{ animationDelay: '.32s' }}>
            Enerji, su, tarım, lojistik ve ekonomi tek bir zincirin halkaları. Beş aktör, beş kriz boyunca bu zinciri birlikte ayakta tutmaya çalışır; her kararın etkisi bütün zincire yayılır.
          </p>
          <div className="kz-rise mt-8 flex flex-wrap justify-center gap-3" style={{ animationDelay: '.44s' }}>
            <a href="#katil" className="kz-press inline-flex min-h-[54px] items-center gap-2 rounded-full bg-accent-500 px-7 text-[16px] font-semibold text-brand-800 shadow-[0_10px_30px_-10px_rgba(30,180,196,.8)] transition hover:bg-accent-200"><Icon name="qr" />Katılımcı girişi</a>
            <Link href="/yonetici" className="kz-press inline-flex min-h-[54px] items-center gap-2 rounded-full bg-leaf-600 px-7 text-[16px] font-semibold text-white shadow-[0_10px_30px_-10px_rgba(46,125,79,.9)] transition hover:bg-leaf-700"><Icon name="kalkan" />Yönetici girişi</Link>
          </div>
        </div>

        {/* COP31 gün şeridinin karşılığı: yedi aşama, süre çizgisi dolarak ilerler */}
        {/* Zincirin yeri: sahne bu boşluğun ortasına yerleşir (canvas konumu ölçer) */}
        <div id="sahne-zincir" aria-hidden className="h-[clamp(230px,34vh,360px)] w-full flex-none" />
        <div className="kz-rise relative z-10 mx-auto mb-5 mt-auto w-full max-w-[1240px] px-4 sm:px-6" style={{ animationDelay: '.6s' }}>
          <div className="rounded-[28px] border border-white/15 bg-[#001430]/55 p-1.5 backdrop-blur-md">
            <AsamaSeridi asamalar={STAGES} />
          </div>
          <p className="mt-2 text-center text-[12px] text-white/50">Simülasyonun akışı: başlangıç bilgilendirmesi, beş kriz ve sonuç değerlendirmesi. Krizlerin konusu her kurguda ayrıca tanımlanır.</p>
        </div>
      </section>

      {/* ================= Katılım ================= */}
      <section id="katil" className="relative z-10 mx-auto -mt-2 w-full max-w-[1240px] scroll-mt-6 px-4 pt-12 sm:px-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[1.35fr_1fr]">
          <Belir className="min-w-0 rounded-[32px] bg-white p-6 shadow-card ring-1 ring-line sm:p-9">
            <p className="text-[14px] font-semibold text-accent-700">Katılımcılar için</p>
            <h2 className="mt-1 font-display text-[40px] font-bold leading-[1.02] text-brand-700">Simülasyona katılın</h2>
            <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-slate-600">Salondaki <b className="text-ink">QR kodu</b> okutun ya da etkinlik kodunu yazın. Ardından katılım kartınızdaki alt sektör kodunu gireceksiniz. Ön bilgi gerekmez: rolünüz ve göreviniz ekranda adım adım anlatılır.</p>
            <div className="mt-6 max-w-md"><EventCodeForm /></div>
          </Belir>
          <Belir gecikme={0.12} className="relative flex min-w-0 flex-col overflow-hidden rounded-[32px] bg-brand-700 p-6 text-white shadow-card sm:p-9">
            <p className="text-[14px] font-semibold text-accent-200">Yöneticiler için</p>
            <h2 className="mt-1 font-display text-[40px] font-bold leading-[1.02]">Oturumu yönetin</h2>
            <p className="mb-6 mt-3 text-[16px] leading-relaxed text-white/75">Kurguyu hazırlayın, aşamaları açın, öneri, karar ve onay süreçlerini canlı izleyin, sonuç raporunu oluşturun.</p>
            <Link href="/yonetici" className="kz-press mt-auto inline-flex min-h-[52px] items-center justify-center gap-1.5 self-start rounded-full bg-white px-6 font-semibold text-brand-700 transition hover:bg-accent-50">Yönetici paneline git <Icon name="ok" className="h-4 w-4" /></Link>
          </Belir>
        </div>
      </section>

      {/* ================= Büyük sayılar ================= */}
      <section className="mx-auto w-full max-w-[1240px] px-5 pb-6 pt-20 sm:px-6">
        <div className="grid grid-cols-3 items-end gap-2 border-b border-brand-700/15 pb-8 sm:gap-6">
          {([[5, 'aktör', 'tek zincirde'], [7, 'aşama', 'başlangıçtan sonuca'], [1, 'ortak karar', 'her krizde, her aktör için']] as [number, string, string][]).map(([n, t, d], i) => (
            <Belir key={t} gecikme={i * 0.12} className="min-w-0">
              <div className="font-display text-[clamp(4rem,15vw,11rem)] font-bold leading-[.8] text-brand-700"><Sayac hedef={n} /></div>
              <div className="mt-3 font-display text-[clamp(1.1rem,2.6vw,2rem)] font-bold leading-tight text-accent-700">{t}</div>
              <div className="text-[13px] text-slate-500 sm:text-[15px]">{d}</div>
            </Belir>
          ))}
        </div>
      </section>

      {/* ================= Kapsam ================= */}
      <section id="kapsam" className="mx-auto w-full max-w-[1240px] scroll-mt-6 px-5 py-16 sm:px-6">
        <Belir className="mx-auto max-w-3xl text-center">
          <p className="text-[15px] font-semibold text-accent-700">Kapsam</p>
          <h2 className="mt-2 font-display text-[clamp(2.2rem,4.6vw,3.6rem)] font-bold leading-[1.02] text-brand-700">Gıda ile başlar, gıdayla sınırlı kalmaz</h2>
          <p className="mt-4 text-[17px] leading-relaxed text-slate-600">Bir kuraklık yalnızca hasadı değil; santrallerin soğutma suyunu, şehirlerin şebekesini ve gıdanın fiyatını da etkiler. Ülkenin durumu beş göstergeyle izlenir: gıda arzı, gıdaya erişim, ekonomik denge, üretim ve tedarik sürekliliği, sistem dayanıklılığı.</p>
        </Belir>
        <ul className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {DOMAINS.map((d, i) => (
            <Belir as="li" key={d.t} gecikme={(i % 3) * 0.1} className="group relative overflow-hidden rounded-[28px] bg-white p-7 shadow-card ring-1 ring-line transition duration-500 hover:-translate-y-1 hover:shadow-lift">
              <span aria-hidden className="absolute -right-10 -top-10 h-36 w-36 rounded-full opacity-[.09] transition-transform duration-700 group-hover:scale-125" style={{ background: d.c }} />
              <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl text-white" style={{ background: d.c }}><Icon name={d.i} className="h-7 w-7" /></span>
              <h3 className="relative mt-5 font-display text-2xl font-bold text-brand-700">{d.t}</h3>
              <p className="relative mt-2 text-[15px] leading-relaxed text-slate-700">{d.d}</p>
              <p className="relative mt-4 border-t border-line pt-4 text-[14px] text-slate-500">{d.k}</p>
            </Belir>
          ))}
        </ul>
      </section>

      {/* ================= Aktörler: hareketli ağ ================= */}
      <section id="aktorler" className="relative isolate w-full scroll-mt-6 overflow-hidden bg-[#001430] text-white">
        <Topo className="absolute inset-0 -z-10 h-full w-full opacity-60" />
        <div className="mx-auto grid w-full max-w-[1240px] grid-cols-1 items-center gap-10 px-5 py-20 sm:px-6 lg:grid-cols-[1fr_1.05fr]">
          <Belir className="mx-auto w-full max-w-[520px]"><Network className="h-auto w-full" /></Belir>
          <div>
            <Belir>
              <p className="text-[15px] font-semibold text-accent-200">Aktörler</p>
              <h2 className="mt-2 font-display text-[clamp(2.2rem,4.6vw,3.6rem)] font-bold leading-[1.02]">Beş aktör, tek zincir</h2>
              <p className="mt-4 text-[17px] leading-relaxed text-white/75">Her katılımcı bir ana aktörün alt sektörünü temsil eder. Alt sektörler öneri verir ve oylar; ana aktörün lideri ortak karar taslağını açar ve yeterli destekle iletir. Bir aktörün kararı başkasını etkiliyorsa onun onayı gerekir.</p>
            </Belir>
            <ul className="mt-8 grid grid-cols-1 gap-2">
              {ACTORS.map((a, i) => (
                <Belir as="li" key={a.r} gecikme={0.08 * i} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[.04] p-3 pr-5 transition hover:border-white/25 hover:bg-white/[.08]">
                  <ActorMark role={a.r} size="lg" />
                  <div className="min-w-0"><div className="font-display text-xl font-bold">{a.t}</div><p className="text-[14px] leading-snug text-white/65">{a.d}</p></div>
                </Belir>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ================= Zincirin dünyası: hareketli manzara ================= */}
      <section className="relative isolate h-[300px] w-full overflow-hidden bg-[#001430] sm:h-[420px] lg:h-[520px]" aria-label="Tarladan sofraya uzanan zincir">
        <Landscape className="absolute inset-0 -z-10 h-full w-full" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-28 bg-gradient-to-b from-[#001430] to-transparent" />
        <Belir className="mx-auto max-w-[1240px] px-5 pt-8 text-white sm:px-6 sm:pt-12">
          <p className="text-[15px] font-semibold text-accent-200">Zincirin dünyası</p>
          <h2 className="mt-1 max-w-2xl font-display text-[clamp(1.9rem,4vw,3rem)] font-bold leading-[1.02]">Tarladan depoya, fabrikadan şehre; her halka bir sonrakini taşır</h2>
        </Belir>
      </section>

      {/* ================= İşleyiş: zaman çizelgesi ================= */}
      <section id="isleyis" className="mx-auto w-full max-w-[1240px] scroll-mt-6 px-5 py-20 sm:px-6">
        <Belir className="mx-auto max-w-3xl text-center">
          <p className="text-[15px] font-semibold text-accent-700">İşleyiş</p>
          <h2 className="mt-2 font-display text-[clamp(2.2rem,4.6vw,3.6rem)] font-bold leading-[1.02] text-brand-700">Krizden ortak karara, beş adım</h2>
        </Belir>
        <ol className="relative mt-14 grid grid-cols-1 gap-8 lg:grid-cols-5 lg:gap-4">
          <span aria-hidden className="absolute left-[27px] top-2 h-[calc(100%-1rem)] w-0.5 bg-[repeating-linear-gradient(180deg,#AFC8DD_0_4px,transparent_4px_10px)] lg:left-[10%] lg:right-[10%] lg:top-[27px] lg:h-0.5 lg:w-auto lg:bg-[repeating-linear-gradient(90deg,#AFC8DD_0_4px,transparent_4px_10px)]" />
          {STEPS.map((s, i) => (
            <Belir as="li" key={s.t} gecikme={i * 0.12} className="relative flex gap-5 lg:flex-col lg:items-center lg:text-center">
              <span className="relative z-10 flex h-14 w-14 flex-none items-center justify-center rounded-full bg-white text-accent-700 shadow-card ring-4 ring-[#F3F6F9]">
                <span aria-hidden className="kz-ping absolute inset-0 rounded-full bg-accent-500/25" style={{ animationDuration: '3s', animationDelay: `${i * 0.6}s` }} />
                <Icon name={s.i} className="relative h-6 w-6" />
              </span>
              <div>
                <div className="font-display text-[15px] font-bold text-accent-700">{i + 1}. adım</div>
                <h3 className="mt-0.5 font-display text-xl font-bold leading-snug text-brand-700">{s.t}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">{s.d}</p>
              </div>
            </Belir>
          ))}
        </ol>
        <Belir className="mx-auto mt-14 max-w-3xl rounded-[28px] bg-brand-700 p-6 text-center text-white sm:p-8">
          <p className="text-[16px] leading-relaxed text-white/85">Bir başlangıç bilgilendirmesi, beş kriz dönemi ve bir sonuç değerlendirmesi: toplam yedi aşama. Seyirciler süreci ve sonuçları büyük ekrandan izler.</p>
        </Belir>
      </section>

      <footer className="mt-auto border-t border-line bg-white px-5 py-12">
        <div className="mx-auto max-w-[1240px]">
          <PartnerStrip maxWidth={600} className="mx-auto" />
          <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-line pt-6 sm:flex-row">
            <KzLogo variant="yatay" className="h-10" />
            <p className="text-center text-xs text-muted">Kırılgan Zincir: Gıda, İklim ve Ortak Karar Simülasyonu</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
