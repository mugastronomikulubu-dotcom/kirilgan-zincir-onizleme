// Katılım ekranının ana görseli: iklim baskısı altında, kaynak akışlarıyla beslenen beş halkalı zincir.
// Halkalar beş ana aktördür (resmî aktör renkleri); tedarikçi halkası gerilmiş ve çatlamaktadır (kırılgan halka).
// Üstten inen eş-sıcaklık çizgileri iklim baskısını, alttan giren akışlar su, enerji, lojistik ve ekonomiyi anlatır.
// Görsel tamamen vektördür; viewBox korunur, mobilde kırpılmaz.

const HALKA = [
  { k: 'uretici', ad: 'Üretici', c: '#2E7D4F' },
  { k: 'tedarikci', ad: 'Tedarikçi', c: '#1EB4C4' },
  { k: 'isletme', ad: 'Gıda İşletmesi', c: '#E39A2D' },
  { k: 'kamu', ad: 'Kamu', c: '#7FA6CC' },
  { k: 'tuketici', ad: 'Tüketici', c: '#FC4843' },
];

export function GirisSahnesi({ className, etiket = true, olcek = 1 }: { className?: string; etiket?: boolean; olcek?: number }) {
  // olcek: dar ekranda yazılar okunur kalsın diye yalnızca etiket boyutlarını büyütür (çizim aynı kalır).
  const f = (n: number) => Math.round(n * olcek);
  // Zincir hafif bir sarkma eğrisi boyunca dizilir.
  const pts = HALKA.map((h, i) => ({ ...h, x: 118 + i * 141, y: 250 + Math.sin((Math.PI * i) / 4) * 26, dik: i % 2 === 1 }));
  return (
    <svg viewBox="0 0 800 440" className={className} role="img" aria-label="İklim baskısı altında beş halkalı zincir: Üretici, Tedarikçi, Gıda İşletmesi, Kamu ve Tüketici. Tedarikçi halkası gerilmiş. Halkaları su, enerji, lojistik ve ekonomi akışları besliyor.">
      <defs>
        <linearGradient id="gs-baski" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FC4843" stopOpacity=".55" />
          <stop offset="1" stopColor="#E39A2D" stopOpacity=".15" />
        </linearGradient>
        <radialGradient id="gs-sicak" cx="262" cy="110" r="280" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FC4843" stopOpacity=".2" />
          <stop offset="1" stopColor="#FC4843" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="gs-kenar" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".12" stopColor="#fff" stopOpacity="1" />
          <stop offset=".88" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="gs-yumusak" maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="440"><rect width="800" height="440" fill="url(#gs-kenar)" /></mask>
      </defs>

      {/* İklim baskısı: tedarikçi halkasının üstünde çöken eş-sıcaklık çizgileri */}
      <ellipse cx="262" cy="150" rx="300" ry="130" fill="url(#gs-sicak)" />
      <g mask="url(#gs-yumusak)">{[0, 1, 2, 3, 4, 5].map((j) => {
        const y = 24 + j * 22;
        const dip = 70 - j * 9;
        return <path key={j} d={`M -10 ${y} C 140 ${y}, 200 ${y + dip}, 262 ${y + dip} S 400 ${y + 6}, 520 ${y + 4} S 720 ${y - 4}, 810 ${y}`} fill="none" stroke="url(#gs-baski)" strokeWidth={j === 0 ? 2 : 1.25} strokeOpacity={1 - j * 0.12} />;
      })}</g>
      {etiket && <text x="790" y="18" textAnchor="end" fill="#F9A5A3" fontSize={f(13)} fontWeight="600" letterSpacing=".02em">{olcek > 1.4 ? 'iklim baskısı' : 'iklim baskısı: sıcaklık, kuraklık, sel'}</text>}

      {/* Kaynak akışları: alttan gelip halkaların altında, adların hemen altında son bulan dört hat (halkaları besler) */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" mask="url(#gs-yumusak)">
        <path d="M -10 428 C 60 426, 110 410, 118 352" stroke="#1EB4C4" strokeWidth="3" strokeOpacity=".85" />
        <path d="M 60 440 C 180 436, 252 410, 259 348" stroke="#E39A2D" strokeWidth="2.5" strokeDasharray="10 7" strokeOpacity=".9" />
        <path d="M 300 440 C 370 432, 398 412, 400 378" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="2 7" strokeOpacity=".75" />
        <path d="M 820 428 C 740 426, 690 410, 682 352" stroke="#AFC8DD" strokeWidth="2" strokeOpacity=".75" />
      </g>
      <g fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {[[118, 352, '#1EB4C4'], [259, 348, '#E39A2D'], [400, 378, '#FFFFFF'], [682, 352, '#AFC8DD']].map(([x, y, c]) => <path key={String(x)} d={`M ${Number(x) - 6} ${Number(y) + 6} L ${x} ${y} L ${Number(x) + 6} ${Number(y) + 6}`} stroke={String(c)} />)}
      </g>
      {etiket && <g fontSize={f(13)} fontWeight="600">
        <text x="40" y="414" fill="#96DCE4">su</text>
        <text x="272" y="384" fill="#F2C27A">enerji</text>
        <text x="412" y="420" fill="#FFFFFF" fillOpacity=".8">lojistik</text>
        <text x="742" y="414" fill="#C9D9E8" textAnchor="end">ekonomi</text>
      </g>}

      {/* Zincir: önce lacivert boşluk çizgisi, sonra renkli halka; sıradaki halka öncekinin üstünden geçer */}
      {pts.map((p) => {
        const rx = p.k === 'tedarikci' ? 96 : 82;
        const ry = p.dik ? 22 : 50;
        return (
          <g key={p.k} transform={`translate(${p.x} ${p.y})${p.k === 'tedarikci' ? ' rotate(-4)' : ''}`}>
            <ellipse rx={rx} ry={ry} fill="none" stroke="#001430" strokeWidth="24" />
            <ellipse rx={rx} ry={ry} fill="none" stroke={p.c} strokeWidth="13" strokeDasharray={p.k === 'tedarikci' ? '150 9 60 14 400' : undefined} />
            <ellipse rx={rx - 6} ry={Math.max(8, ry - 6)} fill="none" stroke="#FFFFFF" strokeOpacity=".22" strokeWidth="1.5" />
            {p.k === 'tedarikci' && <>
              <ellipse className="kz-catlak" rx={rx} ry={ry} fill="none" stroke="#FC4843" strokeWidth="3" strokeDasharray="6 10" />
              <path d="M -18 -30 l 6 10 l -5 6 l 7 9" fill="none" stroke="#FC4843" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </>}
          </g>
        );
      })}
      {etiket && pts.map((p) => (
        <text key={p.k + 't'} x={p.x} y={p.y + (p.dik ? 50 : 78) + (olcek > 1.4 ? 8 : 0)} textAnchor="middle" fill="#FFFFFF" fillOpacity={0.85} fontSize={f(15)} fontWeight="600">{olcek > 1.4 && p.k === 'isletme' ? 'İşletme' : p.ad}</text>
      ))}
    </svg>
  );
}
