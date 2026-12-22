import { IkonCizgi } from './kimlik';

// Kurumsal arka plan dokuları (yalnızca SVG):
// - Topo: toprak ve suyu çağrıştıran ince eş yükselti çizgileri
// - Network: beş aktörü ve bağlı sistemleri gösteren hareketli ağ diyagramı
// Rastgelelik yok: çizgiler deterministik olarak üretilir (sunucu ve istemci aynı çıktıyı verir).

function contour(cx: number, cy: number, r: number, k: number, amp: number) {
  const pts: string[] = [];
  const n = 72;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const w = 1 + amp * (Math.sin(3 * t + k) * 0.55 + Math.sin(5 * t + k * 1.7) * 0.3 + Math.cos(2 * t - k) * 0.4);
    pts.push(`${(cx + Math.cos(t) * r * 1.35 * w).toFixed(1)},${(cy + Math.sin(t) * r * w).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

export function Topo({ className, stroke = '#1EB4C4', opacity = 0.16 }: { className?: string; stroke?: string; opacity?: number }) {
  const rings: { cx: number; cy: number; base: number; k: number }[] = [
    { cx: 1180, cy: 160, base: 40, k: 0.3 }, { cx: 260, cy: 620, base: 30, k: 1.9 }, { cx: 760, cy: 420, base: 24, k: 3.1 },
  ];
  return (
    <svg aria-hidden viewBox="0 0 1440 720" preserveAspectRatio="xMidYMid slice" className={className}>
      <g fill="none" stroke={stroke} strokeWidth="1" opacity={opacity}>
        {rings.flatMap((g, gi) => Array.from({ length: 11 }, (_, i) => (
          <path key={`${gi}-${i}`} d={contour(g.cx, g.cy, g.base + i * 34, g.k + i * 0.22, 0.06 + i * 0.012)} />
        )))}
      </g>
    </svg>
  );
}

const NODES = [
  { r: 'uretici', l: 'Üretici', c: '#2E7D4F', a: -90 },
  { r: 'tedarikci', l: 'Tedarikçi', c: '#0B6E7D', a: -18 },
  { r: 'isletme', l: 'Gıda İşletmesi', c: '#A85F00', a: 54 },
  { r: 'tuketici', l: 'Tüketici', c: '#D93A37', a: 126 },
  { r: 'kamu', l: 'Kamu', c: '#1E5A93', a: 198 },
];
const DOMAINS = ['Enerji', 'Su', 'Tarım', 'Lojistik', 'Ekonomi', 'Toplum'];

/** Beş aktör bir halka üzerinde; dış çemberde zincirin bağlı olduğu sistemler. Tedarikçi–işletme halkası kırılgan. */
export function Network({ className }: { className?: string }) {
  const C = 260, R = 150, R2 = 232;
  const p = (a: number, r: number) => [C + Math.cos((a * Math.PI) / 180) * r, C + Math.sin((a * Math.PI) / 180) * r];
  return (
    <svg viewBox="-40 -10 600 540" className={className} role="img" aria-label="Beş aktör (Üretici, Tedarikçi, Gıda İşletmesi, Tüketici, Kamu) bir zincirle birbirine bağlı; çevrelerinde enerji, su, tarım, lojistik, ekonomi ve toplum sistemleri. Tedarikçi ile işletme arasındaki halka kırılgan.">
      {/* dış sistem çemberi ağır ağır döner; alan noktaları sırayla parlar */}
      <circle cx={C} cy={C} r={R2} fill="none" stroke="rgba(255,255,255,.14)" strokeDasharray="2 6" className="kz-spin" style={{ animationDuration: '90s' }} />
      {DOMAINS.map((d, i) => {
        const a = -60 + i * 60; const [x, y] = p(a, R2);
        return <g key={d} className="kz-yuksel" style={{ animationDelay: `${0.6 + i * 0.1}s` }}><circle cx={x} cy={y} r="4" fill="#1EB4C4" className="kz-isik" style={{ animationDelay: `${-i * 0.8}s` }} /><text x={x} y={y + (y > C ? 22 : -12)} textAnchor="middle" fontSize="13" fontWeight="600" fill="rgba(255,255,255,.72)" letterSpacing="1.2" fontFamily="Inter, sans-serif">{d.toLocaleUpperCase('tr-TR')}</text></g>;
      })}
      {NODES.map((n, i) => {
        const m = NODES[(i + 1) % NODES.length];
        const [x1, y1] = p(n.a, R), [x2, y2] = p(m.a, R);
        const fragile = n.r === 'tedarikci';
        // halkalar çizilerek belirir; sağlam halkalarda akış, kırılgan halkada titreşen çatlak
        return (
          <g key={n.r}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} pathLength={1} className={fragile ? undefined : 'kz-ciz'} style={{ animationDelay: `${0.3 + i * 0.12}s` }} stroke={fragile ? '#FC4843' : 'rgba(255,255,255,.55)'} strokeWidth={fragile ? 2.5 : 1.5} />
            {fragile ? <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#FC4843" strokeWidth="3" strokeDasharray="6 6" className="kz-crack" />
              : <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1EB4C4" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="6 14" className="kz-flow" style={{ animationDelay: `${-i * 0.5}s` }} />}
          </g>
        );
      })}
      {/* her aktörden ortak karara akan katkı */}
      {NODES.map((n, i) => { const [x1, y1] = p(n.a, R); return <g key={'s' + n.r}><line x1={x1} y1={y1} x2={C} y2={C} stroke="rgba(255,255,255,.14)" strokeWidth="1" /><line x1={x1} y1={y1} x2={C} y2={C} stroke="rgba(150,220,228,.55)" strokeWidth="1.5" strokeDasharray="3 9" className="kz-flow" style={{ animationDuration: '3.2s', animationDelay: `${-i * 0.6}s` }} /></g>; })}
      <circle cx={C} cy={C} r="54" fill="none" stroke="#1EB4C4" strokeWidth="2" className="kz-halo" style={{ animationDuration: '3.2s' }} />
      <circle cx={C} cy={C} r="54" fill="#083359" stroke="rgba(30,180,196,.6)" />
      <text x={C} y={C - 4} textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff" fontFamily="Barlow Semi Condensed, sans-serif" letterSpacing="1">ORTAK</text>
      <text x={C} y={C + 15} textAnchor="middle" fontSize="15" fontWeight="700" fill="#fff" fontFamily="Barlow Semi Condensed, sans-serif" letterSpacing="1">KARAR</text>
      {NODES.map((n, i) => {
        const [x, y] = p(n.a, R);
        return (
          <g key={n.r} className="kz-halka-in" style={{ animationDelay: `${0.2 + i * 0.12}s` }}>
            <circle cx={x} cy={y} r="22" fill="none" stroke={n.c} strokeWidth="3" className="kz-halo" style={{ animationDelay: `${1 + i * 0.7}s` }} />
            <circle cx={x} cy={y} r="25" fill={n.c} stroke="#001430" strokeWidth="4" />
            <g transform={`translate(${x - 13.2} ${y - 13.2}) scale(1.1)`} stroke="#fff" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><IkonCizgi name={n.r} /></g>
            <text x={x} y={y + (y >= C - 5 ? 46 : -35)} textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff" fontFamily="Barlow Semi Condensed, sans-serif">{n.l}</text>
          </g>
        );
      })}
    </svg>
  );
}
