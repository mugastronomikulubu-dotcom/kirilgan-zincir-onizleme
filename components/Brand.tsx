// Kurumsal kimlik bileşenleri. Kaynak: Canva "Kırılgan Zincir" logo kiti ve paydaş logo şablonu (resmî kimlik).
// Logolar yalnızca çevrelerindeki boş zemin kırpılarak web için küçültülmüştür; oran, biçim ve renk değiştirilmemiştir.
// Dosyalar saydam değildir: renkli sürümler YALNIZCA beyaz yüzeyde, negatif sürümler YALNIZCA #001430 lacivert yüzeyde kullanılır.
// Genişlik/yükseklik birlikte verilmez: biri sabitlenir, diğeri oranla hesaplanır.
const cls = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

const ALT = 'Kırılgan Zincir – Gıda, İklim ve Ortak Karar Simülasyonu';
const LOGOS = {
  'yatay': { light: '/marka/kz-yatay-v1.webp', dark: '/marka/kz-yatay-v1-negatif.webp', w: 1200, h: 425 },
  'yatay-v2': { light: '/marka/kz-yatay-v2.webp', dark: '/marka/kz-yatay-v2-negatif.webp', w: 1200, h: 426 },
  'dikey': { light: '/marka/kz-dikey.webp', dark: '/marka/kz-dikey-negatif.webp', w: 900, h: 1143 },
  'ikon': { light: '/marka/kz-ikon.webp', dark: '/marka/kz-ikon-negatif.webp', w: 600, h: 577 },
} as const;
const STRIP = { src: '/marka/paydaslar.webp', w: 1400, h: 350 };

/** Kırılgan Zincir logosu. variant: yatay (V1, varsayılan) | yatay-v2 | dikey | ikon. on: 'light' beyaz zemin, 'dark' lacivert zemin. */
export function KzLogo({ className, priority, variant = 'yatay', on = 'light' }: { className?: string; priority?: boolean; variant?: keyof typeof LOGOS; on?: 'light' | 'dark' }) {
  const L = LOGOS[variant];
  return (
    <img src={on === 'dark' ? L.dark : L.light} width={L.w} height={L.h} alt={ALT}
      className={cls('logo-img w-auto', className)} loading={priority ? 'eager' : 'lazy'} decoding="async" />
  );
}

/** Proje paydaşları şeridi (resmî şablondan): T.C. Gençlik ve Spor Bakanlığı, ÜNİDES, Munzur Üniversitesi, Munzur Gastronomi Kulübü.
 *  Şerit beyaz zeminlidir; her zaman beyaz yüzeyde kullanılır. */
export function PartnerStrip({ className, label = true, maxWidth = 420 }: { className?: string; label?: boolean; maxWidth?: number }) {
  return (
    <div className={cls('flex flex-col items-center gap-2', className)}>
      {label && <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Proje paydaşları</div>}
      <img src={STRIP.src} width={STRIP.w} height={STRIP.h} loading="lazy" decoding="async"
        alt="T.C. Gençlik ve Spor Bakanlığı, ÜNİDES, Munzur Üniversitesi ve Munzur Gastronomi Kulübü logoları"
        className="logo-img h-auto w-full" style={{ maxWidth }} />
    </div>
  );
}

/** Logolar için beyaz zemin. */
export function LogoSurface({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cls('rounded-card bg-white', className)}>{children}</div>;
}
