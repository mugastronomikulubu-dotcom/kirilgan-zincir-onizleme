'use client';
// Katılım ekranının ana görseli: iklim baskısı altında, kaynak akışlarıyla beslenen beş halkalı zincir.
// Halkalar beş ana aktördür (resmî aktör renkleri); tedarikçi halkası gerilmiş ve çatlamaktadır (kırılgan halka).
// Üstten inen eş-sıcaklık çizgileri iklim baskısını, alttan giren akışlar su, enerji, lojistik ve ekonomiyi anlatır.
// Görsel tamamen vektördür; viewBox korunur, mobilde kırpılmaz.
//
// Hareket (globals.css › "Zincir sahnesi"):
//  Giriş  — baskı çizgileri soldan sağa çizilir, halkalar sırayla yerine oturur, akış hatları alttan çizilir, adlar yükselir.
//  Döngü  — baskı çizgileri ağır ağır dalgalanır, sıcak bölge nabız gibi parlar; akış hatlarında kesikli çizgiler ve
//           taşınan parçacıklar halkalara doğru akar, parçacık ulaştığında halkanın çevresinde dalga yayılır;
//           zincir boyunca bir ışık ilerler ve kırılgan halkada yavaşlayıp titreşir; tedarikçi halkası gerilir,
//           çatlağı yanıp söner. "Hareketi azalt" tercihinde hepsi durur, parçacıklar hiç çizilmez.
import { useEffect, useId, useState } from 'react';

const HALKA = [
  { k: 'uretici', ad: 'Üretici', c: '#2E7D4F' },
  { k: 'tedarikci', ad: 'Tedarikçi', c: '#1EB4C4' },
  { k: 'isletme', ad: 'Gıda İşletmesi', c: '#E39A2D' },
  { k: 'kamu', ad: 'Kamu', c: '#7FA6CC' },
  { k: 'tuketici', ad: 'Tüketici', c: '#FC4843' },
];

// Kaynak akışları: [yol, renk, kalınlık, kesik deseni, hedef halka sırası, ad, ad konumu]
const AKIS: { d: string; c: string; w: number; dash?: string; hedef: number; ad: string; tx: number; ty: number; anchor?: 'end' }[] = [
  { d: 'M -10 428 C 60 426, 110 410, 118 352', c: '#1EB4C4', w: 3, hedef: 0, ad: 'su', tx: 40, ty: 414 },
  { d: 'M 60 440 C 180 436, 252 410, 259 348', c: '#E39A2D', w: 2.5, dash: '10 7', hedef: 1, ad: 'enerji', tx: 272, ty: 384 },
  { d: 'M 300 440 C 370 432, 398 412, 400 378', c: '#FFFFFF', w: 2, dash: '2 7', hedef: 2, ad: 'lojistik', tx: 412, ty: 420 },
  { d: 'M 820 428 C 740 426, 690 410, 682 352', c: '#AFC8DD', w: 2, hedef: 4, ad: 'ekonomi', tx: 742, ty: 414, anchor: 'end' },
];
const AKIS_SURE = 3.6; // sn; halka dalgası (kz-halo) ile aynı süre, parçacık vardığında dalga başlar

function useHareket() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setOk(!m.matches);
    f(); m.addEventListener?.('change', f);
    return () => m.removeEventListener?.('change', f);
  }, []);
  return ok;
}

export function GirisSahnesi({ className, etiket = true, olcek = 1 }: { className?: string; etiket?: boolean; olcek?: number }) {
  // olcek: dar ekranda yazılar okunur kalsın diye yalnızca etiket boyutlarını büyütür (çizim aynı kalır).
  const f = (n: number) => Math.round(n * olcek);
  const id = useId().replace(/:/g, '');
  const u = (s: string) => `${s}-${id}`;
  const hareket = useHareket();
  // Zincir hafif bir sarkma eğrisi boyunca dizilir.
  const pts = HALKA.map((h, i) => ({ ...h, x: 118 + i * 141, y: 250 + Math.sin((Math.PI * i) / 4) * 26, dik: i % 2 === 1 }));
  const zincirYolu = `M ${pts[0].x - 110} ${pts[0].y} ` + pts.map((p) => `L ${p.x} ${p.y}`).join(' ') + ` L ${pts[4].x + 110} ${pts[4].y}`;
  const gec = (s: number) => ({ animationDelay: `${s}s` });

  return (
    <svg viewBox="0 0 800 440" className={className} role="img" aria-label="İklim baskısı altında beş halkalı zincir: Üretici, Tedarikçi, Gıda İşletmesi, Kamu ve Tüketici. Tedarikçi halkası gerilmiş. Halkaları su, enerji, lojistik ve ekonomi akışları besliyor.">
      <defs>
        <linearGradient id={u('baski')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FC4843" stopOpacity=".55" />
          <stop offset="1" stopColor="#E39A2D" stopOpacity=".15" />
        </linearGradient>
        <radialGradient id={u('sicak')} cx="262" cy="110" r="280" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FC4843" stopOpacity=".24" />
          <stop offset="1" stopColor="#FC4843" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={u('isik')}>
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset=".35" stopColor="#96DCE4" stopOpacity=".8" />
          <stop offset="1" stopColor="#1EB4C4" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={u('kenar')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".12" stopColor="#fff" stopOpacity="1" />
          <stop offset=".88" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={u('yumusak')} maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="440"><rect width="800" height="440" fill={`url(#${u('kenar')})`} /></mask>
        <path id={u('zincir')} d={zincirYolu} />
        {AKIS.map((a, i) => <path key={i} id={u('akis' + i)} d={a.d} />)}
      </defs>

      {/* İklim baskısı: sıcak bölge nabız gibi parlar, eş-sıcaklık çizgileri çizilip ağır ağır dalgalanır */}
      <ellipse cx="262" cy="150" rx="300" ry="130" fill={`url(#${u('sicak')})`} className="kz-isik" />
      <g mask={`url(#${u('yumusak')})`}>{[0, 1, 2, 3, 4, 5].map((j) => {
        const y = 24 + j * 22;
        const dip = 70 - j * 9;
        return (
          <g key={j} className="kz-sway" style={{ animationDelay: `${-j * 1.1}s`, animationDuration: `${6 + j * 0.7}s` }}>
            <path d={`M -10 ${y} C 140 ${y}, 200 ${y + dip}, 262 ${y + dip} S 400 ${y + 6}, 520 ${y + 4} S 720 ${y - 4}, 810 ${y}`} pathLength={1} className="kz-ciz" style={gec(0.1 + j * 0.12)}
              fill="none" stroke={`url(#${u('baski')})`} strokeWidth={j === 0 ? 2 : 1.25} strokeOpacity={1 - j * 0.12} />
          </g>
        );
      })}</g>
      {etiket && <text x="790" y="18" textAnchor="end" fill="#F9A5A3" fontSize={f(13)} fontWeight="600" letterSpacing=".02em" className="kz-yuksel" style={gec(0.9)}>{olcek > 1.4 ? 'iklim baskısı' : 'iklim baskısı: sıcaklık, kuraklık, sel'}</text>}

      {/* Kaynak akışları: alttan çizilir; sonra kesikli çizgi ve parçacıklar halkalara doğru akar */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" mask={`url(#${u('yumusak')})`}>
        {AKIS.map((a, i) => (
          <g key={i}>
            <path d={a.d} pathLength={1} className="kz-ciz" style={gec(1.1 + i * 0.15)} stroke={a.c} strokeWidth={a.w} strokeOpacity=".35" />
            <path d={a.d} style={{ animation: `kz-yuksel .8s cubic-bezier(.2,.8,.2,1) ${1.8 + i * 0.15}s both, kz-akis ${1.6 + i * 0.3}s linear infinite` }} className="kz-akis" stroke={a.c} strokeWidth={a.w} strokeOpacity=".9" strokeDasharray={a.dash || '14 10'} />
          </g>
        ))}
      </g>
      <g fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {[[118, 352, '#1EB4C4'], [259, 348, '#E39A2D'], [400, 378, '#FFFFFF'], [682, 352, '#AFC8DD']].map(([x, y, c], i) => <path key={String(x)} className="kz-yuksel" style={gec(2 + i * 0.15)} d={`M ${Number(x) - 6} ${Number(y) + 6} L ${x} ${y} L ${Number(x) + 6} ${Number(y) + 6}`} stroke={String(c)} />)}
      </g>
      {hareket && AKIS.map((a, i) => [0, 1].map((k) => (
        <circle key={`${i}-${k}`} r={a.w + 1.2} fill={a.c} opacity="0" className="kz-smil">
          <animateMotion dur={`${AKIS_SURE}s`} begin={`${2.2 + i * 0.4 + k * AKIS_SURE / 2}s`} repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1" calcMode="spline" keySplines=".4 0 .6 1"><mpath href={`#${u('akis' + i)}`} /></animateMotion>
          <animate attributeName="opacity" dur={`${AKIS_SURE}s`} begin={`${2.2 + i * 0.4 + k * AKIS_SURE / 2}s`} repeatCount="indefinite" values="0;1;1;0" keyTimes="0;.15;.85;1" />
        </circle>
      )))}
      {etiket && <g fontSize={f(13)} fontWeight="600">
        {AKIS.map((a, i) => <text key={a.ad} x={a.tx} y={a.ty} textAnchor={a.anchor} fill={['#96DCE4', '#F2C27A', 'rgba(255,255,255,.8)', '#C9D9E8'][i]} className="kz-yuksel" style={gec(2 + i * 0.15)}>{a.ad}</text>)}
      </g>}

      {/* Zincir: halkalar soldan sağa yerine oturur; her halka hafifçe nefes alır, akış ulaştığında çevresinde dalga yayılır */}
      {pts.map((p, i) => {
        const rx = p.k === 'tedarikci' ? 96 : 82;
        const ry = p.dik ? 22 : 50;
        const kirilgan = p.k === 'tedarikci';
        const akis = AKIS.findIndex((a) => a.hedef === i);
        return (
          <g key={p.k} transform={`translate(${p.x} ${p.y})${kirilgan ? ' rotate(-4)' : ''}`}>
            <g className="kz-halka-in" style={gec(0.35 + i * 0.16)}>
              <g className={kirilgan ? 'kz-gerilme' : 'kz-nefes'} style={{ animationDelay: `${-i * 0.9}s` }}>
                {akis >= 0 && <ellipse rx={rx} ry={ry} fill="none" stroke={p.c} strokeWidth="3" className="kz-halo" style={{ animationDelay: `${2.2 + akis * 0.4 + AKIS_SURE * 0.95}s`, animationDuration: `${AKIS_SURE / 2}s` }} />}
                <ellipse rx={rx} ry={ry} fill="none" stroke="#001430" strokeWidth="24" />
                <ellipse rx={rx} ry={ry} fill="none" stroke={p.c} strokeWidth="13" strokeDasharray={kirilgan ? '150 9 60 14 400' : undefined} />
                <ellipse rx={rx - 6} ry={Math.max(8, ry - 6)} fill="none" stroke="#FFFFFF" strokeOpacity=".22" strokeWidth="1.5" />
                {kirilgan && <>
                  <ellipse className="kz-catlak" rx={rx} ry={ry} fill="none" stroke="#FC4843" strokeWidth="3" strokeDasharray="6 10" />
                  <path d="M -18 -30 l 6 10 l -5 6 l 7 9" fill="none" stroke="#FC4843" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="kz-crack" />
                </>}
              </g>
            </g>
          </g>
        );
      })}

      {/* Zincir boyunca ilerleyen ışık: kırılgan halkada yavaşlar ve söner, sonra yoluna devam eder */}
      {hareket && (
        <circle r="16" fill={`url(#${u('isik')})`} opacity="0" className="kz-smil">
          <animateMotion dur="7s" begin="2.6s" repeatCount="indefinite" calcMode="spline" keyPoints="0;0.27;0.36;1" keyTimes="0;0.3;0.62;1" keySplines=".4 0 .6 1;.2 0 .8 1;.4 0 .6 1"><mpath href={`#${u('zincir')}`} /></animateMotion>
          <animate attributeName="opacity" dur="7s" begin="2.6s" repeatCount="indefinite" values="0;1;1;.15;1;.25;1;1;0" keyTimes="0;.08;.3;.38;.44;.5;.62;.92;1" />
        </circle>
      )}

      {etiket && pts.map((p, i) => (
        <text key={p.k + 't'} x={p.x} y={p.y + (p.dik ? 50 : 78) + (olcek > 1.4 ? 8 : 0)} textAnchor="middle" fill="#FFFFFF" fillOpacity={0.85} fontSize={f(15)} fontWeight="600" className="kz-yuksel" style={gec(0.7 + i * 0.16)}>{olcek > 1.4 && p.k === 'isletme' ? 'İşletme' : p.ad}</text>
      ))}
    </svg>
  );
}
