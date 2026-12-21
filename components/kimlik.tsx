// Kırılgan Zincir görsel kimlik bileşenleri: ikonlar, aktör rozetleri, aşama ilerlemesi,
// zincir grafiği, durum kartları. Tüm ekranlar (açılış, katılımcı, lider, seyirci, yönetici) bunları paylaşır.
// Animasyonlar yalnızca CSS (stroke-dashoffset/opacity) ile yapılır ve "hareketi azalt" tercihinde kapanır.
import type { ReactNode } from 'react';
import type { Role } from '@/lib/types';

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ İkonlar */
// 24×24, 1.75 çizgi kalınlığı; currentColor ile boyanır.
const P: Record<string, ReactNode> = {
  // aktörler
  uretici: <><path d="M12 21V11" /><path d="M12 11c0-4 3-6 7-6 0 4-3 6-7 6Z" /><path d="M12 14c0-3-2.5-5-6-5 0 3.5 2.5 5 6 5Z" /><path d="M5 21h14" /></>,
  tedarikci: <><path d="M3 7h11v9H3z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.7" /><circle cx="17" cy="17.5" r="1.7" /></>,
  isletme: <><path d="M4 10h16l-1.2-4.4A1 1 0 0 0 17.8 5H6.2a1 1 0 0 0-1 .6Z" /><path d="M5 10v9h14v-9" /><path d="M10 19v-5h4v5" /></>,
  kamu: <><path d="M3 9.5 12 4l9 5.5" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" /><path d="M3 20h18" /></>,
  tuketici: <><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="17" cy="9" r="2.3" /><path d="M15.6 14.2c2.3.2 4 1.7 4.6 4.3" /></>,
  // arayüz
  saat: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  zil: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  oy: <><path d="M4 12.5 9 17 20 6.5" /></>,
  carpi: <><path d="M6 6l12 12M18 6 6 18" /></>,
  uyari: <><path d="M12 3.5 21.5 20h-19Z" /><path d="M12 10v4.5M12 17.2v.3" /></>,
  bilgi: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5M12 7.8v.3" /></>,
  zincir: <><path d="M9.5 14.5 14.5 9.5" /><path d="M10.5 6.5 12 5a4 4 0 0 1 5.7 5.7l-1.5 1.5" /><path d="M13.5 17.5 12 19a4 4 0 0 1-5.7-5.7l1.5-1.5" /></>,
  kirik: <><path d="M10.5 6.5 12 5a4 4 0 0 1 5.7 5.7l-1.5 1.5" /><path d="M13.5 17.5 12 19a4 4 0 0 1-5.7-5.7l1.5-1.5" /><path d="M14 4v2.2M20 10h-2.2M10 20v-2.2M4 14h2.2" /></>,
  kalkan: <><path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6Z" /><path d="m9 12 2 2 4-4" /></>,
  lider: <><path d="M4 8.5 8 12l4-6 4 6 4-3.5-1.6 9.5H5.6Z" /><path d="M5.6 20h12.8" /></>,
  mesaj: <><path d="M4 5h16v11H9l-5 4Z" /><path d="M8 9.5h8M8 12.5h5" /></>,
  grafik: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  yaprak: <><path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15" /><path d="M5 19 13 11" /></>,
  damla: <><path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5Z" /></>,
  simsek: <><path d="M13 3 5 13.5h6L10 21l8-10.5h-6Z" /></>,
  bayrak: <><path d="M5 21V4" /><path d="M5 4.5h11l-2 3.5 2 3.5H5" /></>,
  kullanicilar: <><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5" /><path d="M16 5.5a3 3 0 0 1 0 5.6M17.5 14.2c1.8.6 3 2.2 3.4 4.8" /></>,
  kilit: <><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" /></>,
  oynat: <><path d="M8 5.5v13l10-6.5Z" /></>,
  duraklat: <><path d="M8 5.5v13M16 5.5v13" /></>,
  ok: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  geri: <><path d="M19 12H5M11 6l-6 6 6 6" /></>,
  qr: <><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" /><path d="M14 14h2v2h-2zM18 14h2M14 18h2v2M18 18h2v2h-2" /></>,
  ekran: <><rect x="3" y="4.5" width="18" height="12" rx="1.5" /><path d="M8 20h8M12 16.5V20" /></>,
  ayar: <><circle cx="12" cy="12" r="3" /><path d="M12 2.8v2.5M12 18.7v2.5M4.6 4.6l1.8 1.8M17.6 17.6l1.8 1.8M2.8 12h2.5M18.7 12h2.5M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8" /></>,
  belge: <><path d="M6 3.5h8l4 4v13H6Z" /><path d="M14 3.5v4h4M9 12h6M9 15.5h6" /></>,
  katman: <><path d="m12 4 9 5-9 5-9-5Z" /><path d="m3 14 9 5 9-5" /></>,
  isik: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z" /></>,
  hedef: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r=".8" /></>,
};
export type IconName = keyof typeof P;

export function Icon({ name, className, title }: { name: IconName | Role | string; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
      className={cx('h-5 w-5 flex-none', className)} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      {P[name] ?? P.bilgi}
    </svg>
  );
}

/* ------------------------------------------------------------------ Aktörler */
export const ACTOR_BG: Record<string, string> = {
  uretici: 'bg-actor-uretici', tedarikci: 'bg-actor-tedarikci', isletme: 'bg-actor-isletme', kamu: 'bg-actor-kamu', tuketici: 'bg-actor-tuketici',
};
export const ACTOR_TEXT: Record<string, string> = {
  uretici: 'text-actor-uretici', tedarikci: 'text-actor-tedarikci', isletme: 'text-actor-isletme', kamu: 'text-actor-kamu', tuketici: 'text-actor-tuketici',
};
export const ACTOR_SOFT: Record<string, string> = {
  uretici: 'bg-actor-uretici/10', tedarikci: 'bg-actor-tedarikci/10', isletme: 'bg-actor-isletme/10', kamu: 'bg-actor-kamu/10', tuketici: 'bg-actor-tuketici/10',
};

/** Aktör simgesi: renkli dairede beyaz ikon. */
export function ActorMark({ role, size = 'md', className }: { role: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = { sm: 'h-7 w-7 [&>svg]:h-4 [&>svg]:w-4', md: 'h-9 w-9 [&>svg]:h-5 [&>svg]:w-5', lg: 'h-12 w-12 [&>svg]:h-7 [&>svg]:w-7' }[size];
  return <span className={cx('inline-flex flex-none items-center justify-center rounded-full text-white', ACTOR_BG[role] || 'bg-brand-600', s, className)}><Icon name={role} /></span>;
}

/** Aktör adı rozeti (ikonlu). */
export function ActorTag({ role, name, className }: { role: string; name: string; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 text-sm font-semibold text-white', ACTOR_BG[role] || 'bg-brand-600', className)}>
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/20"><Icon name={role} className="h-4 w-4" /></span>{name}
    </span>
  );
}

/* ------------------------------------------------------------------ Aşama ilerlemesi */
export function stageShort(i: number, types?: string[] | null, count?: number): string {
  if (!types || types.length !== count) return String(i + 1);
  const t = types[i];
  if (t === 'intro') return 'Başlangıç';
  if (t === 'final') return 'Final';
  const k = types.slice(0, i + 1).filter((x) => x !== 'intro' && x !== 'final').length;
  return `Kriz ${k}`;
}

/** Yedi aşamanın tamamında aynı ilerleme göstergesi: tamamlanan, etkin ve bekleyen aşamalar. */
export function StageProgress({ index, count, types, tone = 'light', labels = true, className }: {
  index: number; count: number; types?: string[] | null; tone?: 'light' | 'dark'; labels?: boolean; className?: string;
}) {
  if (!count) return null;
  const dark = tone === 'dark';
  return (
    <ol className={cx('flex w-full items-start', className)} aria-label={`Aşama ${index + 1} / ${count}`}>
      {Array.from({ length: count }).map((_, i) => {
        const done = i < index, cur = i === index;
        const crisis = types && types.length === count && types[i] !== 'intro' && types[i] !== 'final';
        return (
          <li key={i} className="flex min-w-0 flex-1 flex-col items-center" aria-current={cur ? 'step' : undefined}>
            <div className="flex w-full items-center">
              <span className={cx('h-0.5 flex-1', i === 0 ? 'opacity-0' : done || cur ? (dark ? 'bg-accent-500' : 'bg-accent-600') : dark ? 'bg-white/20' : 'bg-line')} />
              <span className={cx('flex flex-none items-center justify-center rounded-full font-display font-bold transition',
                cur ? 'h-7 w-7 text-sm ring-4' : 'h-5 w-5 text-[10px]',
                cur ? (dark ? 'bg-white text-brand-700 ring-accent-500/50' : 'bg-brand-600 text-white ring-accent-100')
                  : done ? (dark ? 'bg-accent-500 text-brand-800' : 'bg-accent-600 text-white')
                  : dark ? 'bg-white/15 text-white/70' : 'bg-white text-muted ring-1 ring-line')}>
                {done ? <Icon name="oy" className="h-3 w-3" /> : crisis ? types!.slice(0, i + 1).filter((x) => x !== 'intro' && x !== 'final').length : i === 0 ? <Icon name="bayrak" className="h-3 w-3" /> : <Icon name="hedef" className="h-3 w-3" />}
              </span>
              <span className={cx('h-0.5 flex-1', i === count - 1 ? 'opacity-0' : done ? (dark ? 'bg-accent-500' : 'bg-accent-600') : dark ? 'bg-white/20' : 'bg-line')} />
            </div>
            {labels && <span className={cx('mt-1 truncate px-0.5 text-center text-[10px] leading-tight sm:text-xs', cur ? (dark ? 'font-semibold text-white' : 'font-semibold text-ink') : dark ? 'text-white/60' : 'text-muted')}>{stageShort(i, types, count)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ Zincir grafiği */
const NODES: { r: Role; x: number; y: number; label: string }[] = [
  { r: 'uretici', x: 160, y: 34, label: 'Üretici' },
  { r: 'tedarikci', x: 284, y: 124, label: 'Tedarikçi' },
  { r: 'isletme', x: 237, y: 270, label: 'Gıda İşletmesi' },
  { r: 'tuketici', x: 83, y: 270, label: 'Tüketici' },
  { r: 'kamu', x: 36, y: 124, label: 'Kamu' },
];
const ACTOR_HEX: Record<string, string> = { uretici: '#2E7D4F', tedarikci: '#0B6E7D', isletme: '#A85F00', kamu: '#083359', tuketici: '#D93A37' };

/** Beş aktörü birbirine ve ortak karara bağlayan zincir. Bir halka "kırılgan" olarak kesik kesik yanıp söner.
 *  animated=false: hareket yok (projeksiyon ve düşük güç). */
export function ChainGraphic({ className, animated = true, dark = false, labels = true }: { className?: string; animated?: boolean; dark?: boolean; labels?: boolean }) {
  const ring = NODES.map((n, i) => [n, NODES[(i + 1) % NODES.length]] as const);
  const line = dark ? 'rgba(255,255,255,.28)' : '#AFC8DD';
  return (
    <svg viewBox="0 -14 320 334" className={className} role="img" aria-label="Üretici, tedarikçi, gıda işletmesi, tüketici ve kamuyu birbirine ve ortak karara bağlayan zincir">
      <defs>
        <radialGradient id="kzc" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor={dark ? '#1EB4C4' : '#C9EEF2'} stopOpacity={dark ? .35 : 1} /><stop offset="1" stopColor={dark ? '#1EB4C4' : '#C9EEF2'} stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="160" cy="166" r="92" fill="url(#kzc)" className={animated ? 'kz-pulse' : undefined} />
      {/* halka bağlantıları: tedarik zinciri akışı */}
      {ring.map(([a, b], i) => {
        const fragile = i === 1; // tedarikçi → işletme halkası kırılgan
        return (
          <g key={i}>
            <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={fragile ? '#FC4843' : line} strokeWidth={fragile ? 2.5 : 2} strokeLinecap="round" className={fragile && animated ? 'kz-crack' : undefined} strokeDasharray={fragile ? '10 7' : undefined} />
            {!fragile && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={dark ? '#1EB4C4' : '#10A2B8'} strokeWidth="2.5" strokeLinecap="round" className={animated ? 'kz-flow' : undefined} strokeDasharray="6 14" style={{ animationDelay: `${i * -0.5}s` }} />}
          </g>
        );
      })}
      {/* merkeze: ortak karar */}
      {NODES.map((n, i) => <line key={n.r} x1={n.x} y1={n.y} x2="160" y2="166" stroke={dark ? 'rgba(255,255,255,.18)' : '#D6E4EF'} strokeWidth="1.5" strokeDasharray="3 5" className={animated ? 'kz-flow' : undefined} style={{ animationDuration: '4s', animationDelay: `${i * -0.8}s` }} />)}
      <circle cx="160" cy="166" r="30" fill={dark ? '#001430' : '#fff'} stroke={dark ? '#1EB4C4' : '#083359'} strokeWidth="2" />
      <text x="160" y="162" textAnchor="middle" fontSize="10" fontWeight="700" fill={dark ? '#fff' : '#001430'} fontFamily="Barlow Semi Condensed, sans-serif">ORTAK</text>
      <text x="160" y="175" textAnchor="middle" fontSize="10" fontWeight="700" fill={dark ? '#fff' : '#001430'} fontFamily="Barlow Semi Condensed, sans-serif">KARAR</text>
      {NODES.map((n, i) => (
        <g key={n.r} className={animated ? 'kz-rise' : undefined} style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
          <circle cx={n.x} cy={n.y} r="22" fill={ACTOR_HEX[n.r]} stroke={dark ? '#001430' : '#fff'} strokeWidth="3" />
          <g transform={`translate(${n.x - 11} ${n.y - 11}) scale(.9167)`} stroke="#fff" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{P[n.r]}</g>
          {labels && <text x={n.x} y={n.y + (n.y > 200 ? 38 : n.y < 60 ? -28 : 38)} textAnchor="middle" fontSize="12" fontWeight="600" fill={dark ? 'rgba(255,255,255,.85)' : '#001430'} fontFamily="Barlow Semi Condensed, sans-serif">{n.label}</text>}
        </g>
      ))}
    </svg>
  );
}

/* ------------------------------------------------------------------ Durum kartları */
export function StatCard({ icon, label, value, sub, tone = 'brand', className }: { icon: IconName; label: string; value: ReactNode; sub?: ReactNode; tone?: 'brand' | 'accent' | 'coral' | 'amber' | 'green'; className?: string }) {
  const t = { brand: 'bg-brand-50 text-brand-600', accent: 'bg-accent-50 text-accent-700', coral: 'bg-coral-50 text-coral-700', amber: 'bg-amber-50 text-amber-700', green: 'bg-emerald-50 text-emerald-700' }[tone];
  return (
    <div className={cx('flex items-start gap-3 rounded-card border border-line bg-white p-4 shadow-card', className)}>
      <span className={cx('flex h-10 w-10 flex-none items-center justify-center rounded-xl', t)}><Icon name={icon} /></span>
      <div className="min-w-0">
        <div className="text-xs font-medium text-muted">{label}</div>
        <div className="font-display text-2xl font-bold leading-tight text-ink">{value}</div>
        {sub && <div className="truncate text-xs text-muted">{sub}</div>}
      </div>
    </div>
  );
}

/** Destek ölçer: alt sektör desteği / gereken eşik. */
export function SupportMeter({ support, required, total, className }: { support: number; required: number; total?: number; className?: string }) {
  const max = Math.max(total || 0, required, support, 1);
  const ok = required > 0 && support >= required;
  return (
    <div className={className}>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-slate-200" role="meter" aria-valuenow={support} aria-valuemin={0} aria-valuemax={max} aria-label={`Destek ${support} / ${required}`}>
        <div className={cx('h-full rounded-full transition-all duration-500', ok ? 'bg-emerald-500' : 'bg-accent-600')} style={{ width: `${(support / max) * 100}%` }} />
        {required > 0 && <div className="absolute top-0 h-full w-0.5 bg-ink/70" style={{ left: `${(required / max) * 100}%` }} title="Gereken destek" />}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted"><span><b className={ok ? 'text-emerald-700' : 'text-ink'}>{support}</b> destek</span><span>eşik {required}{total ? ` / ${total}` : ''}</span></div>
    </div>
  );
}

/** Bölüm başlığı: küçük üst etiket + başlık + sağ öğe. */
export function SectionHead({ eyebrow, title, icon, right, className }: { eyebrow?: ReactNode; title: ReactNode; icon?: IconName; right?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2', className)}>
      <div className="flex min-w-0 flex-[1_1_14rem] items-start gap-2.5">
        {icon && <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Icon name={icon} className="h-[18px] w-[18px]" /></span>}
        <div className="min-w-0">
          {eyebrow && <div className="text-[11px] font-semibold uppercase tracking-wider text-accent-700">{eyebrow}</div>}
          <h3 className="font-display text-lg font-bold leading-tight text-ink">{title}</h3>
        </div>
      </div>
      {right && <div className="flex-none max-w-full">{right}</div>}
    </div>
  );
}
