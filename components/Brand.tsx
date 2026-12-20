// Kurumsal kimlik bileşenleri. Logolar ZIP'ten gelen orijinal görsellerdir;
// yalnızca çevredeki boş beyaz pay kırpılıp oranı korunarak küçültülmüştür.
// Genişlik/yükseklik birlikte verilmez: biri sabitlenir, diğeri oranla hesaplanır.
const cls = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

const KZ = { src: '/marka/kz-yatay.webp', w: 360, h: 128 };
const STRIP = { src: '/marka/paydaslar-v2.webp', w: 480, h: 132 };

/** Kırılgan Zincir yatay logosu. Beyaz/açık zemin üzerinde kullanılır. */
export function KzLogo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <img src={KZ.src} width={KZ.w} height={KZ.h} alt="Kırılgan Zincir – Gıda, İklim ve Ortak Karar Simülasyonu"
      className={cls('logo-img w-auto', className)} loading={priority ? 'eager' : 'lazy'} decoding="async" />
  );
}

/** Proje paydaşları şeridi: GSB, ÜNİDES, Munzur Üniversitesi, Munzur Gastronomi Kulübü (güncel logo).
 *  Kaynak: “G.K × Kırılgan Zincir Logo Şablonu” ZIP'inin 1. sayfası. */
export function PartnerStrip({ className, label = true, maxWidth = 420 }: { className?: string; label?: boolean; maxWidth?: number }) {
  return (
    <div className={cls('flex flex-col items-center gap-2', className)}>
      {label && <div className="text-[11px] font-medium uppercase tracking-wider text-muted">Proje paydaşları</div>}
      <img src={STRIP.src} width={STRIP.w} height={STRIP.h} loading="lazy" decoding="async"
        alt="T.C. Gençlik ve Spor Bakanlığı, ÜNİDES, Munzur Üniversitesi ve Munzur Gastronomi Kulübü logoları"
        className="logo-img h-auto w-full" style={{ maxWidth }} />
    </div>
  );
}

/** Logolar için beyaz zemin: görseller saydam değil, bu yüzden her zaman beyaz yüzeyde durur. */
export function LogoSurface({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cls('rounded-card bg-white', className)}>{children}</div>;
}
