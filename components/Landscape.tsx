// Açılış illüstrasyonu (özgün, yalnızca SVG): tarladan sofraya uzanan zincir.
// Soldan sağa: rüzgâr ve güneş (enerji), sera ve tarla (üretici), soğuk depo ve kamyon (tedarikçi), gıda fabrikası
// (işletme), şehir ve haneler (tüketici), kamu binası; önde nehir (su). Her aktörün işareti kendi yapısının üstünde durur;
// işaretler zincirle bağlanır ve tedarikçi → işletme halkası kırılgandır. Güneşin çevresindeki dalgalar iklim baskısıdır.
// Hareketler yalnızca transform/opacity/stroke ile yapılır ve "hareketi azalt" tercihinde kapanır (globals.css).
// İki yerleşim vardır: geniş (1440) ve dar ekran (760). Dar yerleşimde de beş aktörün tamamı görünür.
import { IkonCizgi } from './kimlik';

const ACT = { uretici: '#2E7D4F', tedarikci: '#0B6E7D', isletme: '#A85F00', tuketici: '#D93A37', kamu: '#1E5A93' };
type K = keyof typeof ACT;
const AD: Record<K, string> = { uretici: 'Üretici', tedarikci: 'Tedarikçi', isletme: 'Gıda İşletmesi', tuketici: 'Tüketici', kamu: 'Kamu' };

const YER = {
  genis: {
    w: 1440, isaret: { uretici: [300, 268], tedarikci: [566, 300], isletme: [820, 262], tuketici: [1078, 236], kamu: [1306, 274] } as Record<K, [number, number]>,
    r: 25, yazi: 15, olcek: 1, turbin: [[78, 330, 1.05], [142, 344, .85], [196, 336, .95]], panel: [44, 424], gunes: [1206, 158], yol: [520, 1230], kamyon: 560,
  },
  dar: {
    w: 760, isaret: { uretici: [92, 270], tedarikci: [238, 312], isletme: [388, 262], tuketici: [538, 236], kamu: [676, 284] } as Record<K, [number, number]>,
    r: 30, yazi: 23, olcek: .82, turbin: [[26, 340, .8], [166, 350, .7]], panel: null, gunes: [628, 132], yol: [200, 760], kamyon: 420,
  },
};

function Bina({ k }: { k: K }) {
  switch (k) {
    // Taban çizgisi y=0, ortası x=0
    case 'uretici': return <g>
      <path d="M-62 0 v-34 a31 31 0 0 1 62 0 v34z" fill="#C9EEF2" opacity=".9" /><path d="M-62 -34 h62 M-46 0 v-61 M-31 0 v-65 M-16 0 v-61" stroke="#0B6E7D" strokeOpacity=".5" strokeWidth="1.5" fill="none" />
      <path d="M8 0 v-42 l26 -22 l26 22 v42z" fill="#D93A37" /><path d="M4 -40 l30 -26 l30 26" fill="none" stroke="#F5F7FA" strokeWidth="5" strokeLinejoin="round" /><path d="M24 0 v-26 h20 v26z" fill="#861D1C" /><path d="M24 -26 l20 26 M44 -26 l-20 26" stroke="#F9A5A3" strokeWidth="1.5" />
    </g>;
    case 'tedarikci': return <g>
      <path d="M-58 0 v-40 l58 -20 l58 20 v40z" fill="#E8F8FA" /><path d="M-62 -38 l62 -22 l62 22" fill="none" stroke="#96DCE4" strokeWidth="6" strokeLinejoin="round" />
      {[-42, -10, 22].map((x) => <g key={x}><rect x={x} y="-28" width="22" height="28" fill="#0B6E7D" /><path d={`M${x} -21 h22 M${x} -14 h22 M${x} -7 h22`} stroke="#96DCE4" strokeOpacity=".45" /></g>)}
      <g transform="translate(0 -43)" stroke="#10A2B8" strokeWidth="2" strokeLinecap="round"><path d="M0 -7 V7 M-6 -3.5 L6 3.5 M-6 3.5 L6 -3.5" /></g>
    </g>;
    case 'isletme': return <g>
      <rect x="38" y="-102" width="14" height="60" fill="#AFC8DD" /><rect x="38" y="-102" width="14" height="8" fill="#FC4843" />
      <path d="M-64 0 v-48 l0 -18 l32 18 v-18 l32 18 v-18 l32 18 v-18 l32 18 v48z" fill="#F5F7FA" /><path d="M-64 -48 h128 v6 h-128z" fill="#DCE3EA" />
      {[-52, -26, 0].map((x, i) => <rect key={x} x={x} y="-32" width="16" height="14" rx="1.5" fill="#E39A2D" className="kz-isik" style={{ animationDelay: `${-i * 1.4}s` }} />)}<rect x="30" y="-30" width="22" height="30" fill="#083359" />
      <g fill="#fff"><circle cx="45" cy="-110" r="7" className="kz-steam" /><circle cx="50" cy="-120" r="9" className="kz-steam" style={{ animationDelay: '-1.2s' }} /><circle cx="42" cy="-130" r="11" className="kz-steam" style={{ animationDelay: '-2.4s' }} /></g>
    </g>;
    case 'tuketici': return <g>
      <path d="M-78 0 v-58 h34 v58z" fill="#DCE3EA" /><path d="M-40 0 v-104 h40 v104z" fill="#F5F7FA" /><path d="M4 0 v-74 h34 v74z" fill="#E8F8FA" /><path d="M42 0 v-42 l19 -16 l19 16 v42z" fill="#F5F7FA" /><path d="M39 -41 l22 -18 l22 18" fill="none" stroke="#FC4843" strokeWidth="5" strokeLinejoin="round" />
      <g fill="#E39A2D">{[[-70, -46], [-57, -46], [-70, -28], [-33, -92], [-19, -92], [-33, -72], [-19, -72], [-33, -52], [-19, -52], [-33, -32], [11, -62], [24, -62], [11, -42], [24, -42], [56, -30]].map(([x, y], i) => <rect key={i} x={x} y={y} width="8" height="10" rx="1" className={i % 3 === 0 ? 'kz-pulse' : undefined} opacity=".9" style={{ animationDelay: `${i * -0.4}s` }} />)}</g>
    </g>;
    case 'kamu': return <g>
      <path d="M-56 -50 L0 -80 L56 -50Z" fill="#E8F8FA" /><circle cx="0" cy="-61" r="6" fill="#1E5A93" /><rect x="-52" y="-50" width="104" height="8" fill="#DCE3EA" />
      {[-44, -23, -4, 15, 36].map((x) => <rect key={x} x={x} y="-42" width="9" height="34" fill="#F5F7FA" />)}<rect x="-58" y="-8" width="116" height="8" fill="#DCE3EA" />
      <path d="M0 -80 v-24" stroke="#AFC8DD" strokeWidth="2.5" /><path d="M1 -104 q10 -5 20 0 v12 q-10 -5 -20 0z" fill="#1EB4C4" className="kz-nefes" />
    </g>;
  }
}

function Sahne({ y: ad, className }: { y: keyof typeof YER; className?: string }) {
  const L = YER[ad], w = L.w, dar = ad === 'dar', id = (s: string) => `ls-${s}-${ad}`;
  const sira = Object.keys(L.isaret) as K[];
  const zemin = 446;
  // Tepe eğrileri genişliğe göre ölçeklenir; yükseklikler iki yerleşimde aynıdır.
  const X = (f: number) => Math.round(f * w);
  return (
    <svg viewBox={`0 0 ${w} 600`} preserveAspectRatio="xMidYMax slice" className={className} role="img" aria-label="Tarladan sofraya uzanan tedarik zinciri: üretici, tedarikçi, gıda işletmesi, tüketici ve kamu bir zincirle birbirine bağlı; tedarikçi ile işletme arasındaki halka kırılgan.">
      <defs>
        <linearGradient id={id('gok')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#001430" stopOpacity="0" /><stop offset=".3" stopColor="#04264A" stopOpacity=".85" /><stop offset=".62" stopColor="#0B5670" /><stop offset=".8" stopColor="#1B8094" /></linearGradient>
        <linearGradient id={id('dag1')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0E3E60" /><stop offset="1" stopColor="#0F5A70" /></linearGradient>
        <linearGradient id={id('dag2')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0C4A52" /><stop offset="1" stopColor="#17604F" /></linearGradient>
        <linearGradient id={id('tepe')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2E7D4F" /><stop offset="1" stopColor="#1B5236" /></linearGradient>
        <linearGradient id={id('on')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1F5C39" /><stop offset="1" stopColor="#0E3324" /></linearGradient>
        <linearGradient id={id('nehir')} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#96DCE4" /><stop offset=".35" stopColor="#1EB4C4" /><stop offset="1" stopColor="#0B6E7D" /></linearGradient>
        <linearGradient id={id('yol')} gradientUnits="userSpaceOnUse" x1={L.yol[0]} y1="0" x2={L.yol[1]} y2="0"><stop offset="0" stopColor="#0A2C4D" stopOpacity="0" /><stop offset=".08" stopColor="#0A2C4D" /><stop offset=".92" stopColor="#0A2C4D" /><stop offset="1" stopColor="#0A2C4D" stopOpacity={dar ? 1 : 0} /></linearGradient>
        <radialGradient id={id('gunes')}><stop offset="0" stopColor="#FFD38A" stopOpacity=".9" /><stop offset=".3" stopColor="#FC8A5B" stopOpacity=".42" /><stop offset=".65" stopColor="#FC4843" stopOpacity=".13" /><stop offset="1" stopColor="#FC4843" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width={w} height="600" fill={`url(#${id('gok')})`} />

      {/* güneş: sıcaklık nabzı ve yayılan baskı dalgaları */}
      <g transform={`translate(${L.gunes[0]} ${L.gunes[1]})`}>
        <circle r="124" fill={`url(#${id('gunes')})`} className="kz-pulse" />
        {[0, 1, 2].map((i) => <circle key={i} r="58" fill="none" stroke="#FCA27B" strokeWidth="1.5" className="kz-halo" style={{ animationDuration: '6s', animationDelay: `${i * 2}s` }} />)}
        <circle r="34" fill="#FFC27A" />
      </g>
      {/* bulutlar: iki katman, ayrı hızda */}
      <g fill="#fff" opacity=".13" className="kz-drift"><path d={`M${X(.3)} 206 h118 a17 17 0 0 0 -8 -32 a28 28 0 0 0 -50 -10 a22 22 0 0 0 -38 12 a16 16 0 0 0 -22 30z`} /></g>
      <g fill="#fff" opacity=".1" className="kz-drift" style={{ animationDuration: '26s', animationDelay: '-9s' }}><path d={`M${X(.47)} 158 h150 a20 20 0 0 0 -10 -36 a34 34 0 0 0 -60 -10 a26 26 0 0 0 -46 14 a17 17 0 0 0 -34 32z`} /></g>

      {/* uzak dağlar */}
      <path d={`M0 372 L${X(.08)} 316 L${X(.15)} 350 L${X(.25)} 286 L${X(.33)} 344 L${X(.42)} 306 L${X(.5)} 350 L${X(.6)} 282 L${X(.69)} 342 L${X(.78)} 296 L${X(.88)} 346 L${w} 300 V600 H0Z`} fill={`url(#${id('dag1')})`} />
      <path d={`M0 410 C${X(.1)} 364 ${X(.2)} 372 ${X(.3)} 398 S${X(.5)} 372 ${X(.62)} 394 S${X(.86)} 362 ${w} 392 V600 H0Z`} fill={`url(#${id('dag2')})`} />

      {/* rüzgâr türbinleri */}
      {L.turbin.map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <path d="M-1.8 0 L-3.5 112 H3.5 L1.8 0Z" fill="#DCE3EA" />
          {/* görünmez daire dönme merkezini göbekte tutar */}
          <g className="kz-spin" style={{ animationDuration: `${6 + i * 1.5}s`, animationDelay: `${i * -1.3}s` }}><circle r="46" fill="none" />{[0, 120, 240].map((a) => <path key={a} d="M-1.5 0 C-5 -14 -3 -32 0 -46 C2.5 -32 3 -14 1.5 0Z" fill="#F5F7FA" transform={`rotate(${a})`} />)}</g>
          <circle r="4" fill="#fff" />
        </g>
      ))}

      {/* yerleşim tepesi */}
      <path d={`M0 440 C${X(.14)} 420 ${X(.28)} 434 ${X(.42)} 442 S${X(.7)} 430 ${X(.84)} 438 S${X(.96)} 436 ${w} 432 V600 H0Z`} fill={`url(#${id('tepe')})`} />
      {/* güneş panelleri */}
      {L.panel && <g transform={`translate(${L.panel[0]} ${L.panel[1]})`}>{[0, 50, 100].map((x, i) => <g key={x}><path d={`M${x + 20} 20 v10`} stroke="#AFC8DD" strokeWidth="3" /><path d={`M${x} 20 l10 -20 h36 l-10 20z`} fill="#0F4B7A" stroke="#96DCE4" strokeWidth="1.5" /><path d={`M${x + 5} 10 h36 M${x + 17} 20 l10 -20 M${x + 27} 20 l10 -20`} stroke="#96DCE4" strokeOpacity=".6" className="kz-isik" style={{ animationDelay: `${-i}s` }} /></g>)}</g>}

      {/* yapılar ve işaret direkleri */}
      {sira.map((k) => { const [x, y] = L.isaret[k]; return (
        <g key={k}>
          <path d={`M${x} ${y + L.r} V${zemin - 40}`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="2 5" />
          <g transform={`translate(${x} ${zemin}) scale(${L.olcek})`}><Bina k={k} /></g>
        </g>); })}

      {/* yol ve kamyon */}
      <path d={`M${L.yol[0]} 470 H${L.yol[1]}`} stroke={`url(#${id('yol')})`} strokeWidth="17" /><path d={`M${L.yol[0] + 50} 470 H${L.yol[1] - 40}`} stroke="#F5F7FA" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="12 12" />
      <g className="kz-drive" style={{ ['--yol' as any]: `${L.kamyon}px` }}><g transform={`translate(${L.yol[0] + 20} 442) scale(${dar ? 1.15 : 1})`}>
        <rect width="50" height="25" rx="3" fill="#F5F7FA" /><path d="M0 16 h50 v4 h-50z" fill="#1EB4C4" /><path d="M52 6 h13 l9 10 v9 h-22z" fill="#FC4843" /><path d="M56 9 h8 l5 6 h-13z" fill="#C9EEF2" />
        {[13, 60].map((x) => <g key={x} transform={`translate(${x} 26)`}><circle r="6" fill="#001430" /><circle r="2.2" fill="#DCE3EA" /></g>)}</g></g>

      {/* ön tepe, tarla sıraları ve nehir */}
      <path d={`M0 484 C${X(.16)} 462 ${X(.3)} 492 ${X(.46)} 490 S${X(.78)} 478 ${w} 492 V600 H0Z`} fill={`url(#${id('on')})`} />
      <g fill="none" strokeLinecap="round" opacity=".75">{[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${-20 + i * 6} ${500 + i * 20} C${X(.08)} ${486 + i * 21} ${X(.16)} ${488 + i * 22} ${X(.26) - i * 14} ${506 + i * 21}`} stroke={i % 2 ? '#7FBF6A' : '#C9B458'} strokeWidth={5 + i} strokeDasharray={i % 2 ? undefined : '2 12'} />)}</g>
      <path d={`M${X(.4)} 491 C${X(.36)} 504 ${X(.31)} 512 ${X(.4)} 524 S${X(.56)} 548 ${X(.52)} 600 H${X(.8)} C${X(.76)} 548 ${X(.62)} 536 ${X(.5)} 522 S${X(.41)} 506 ${X(.425)} 491Z`} fill={`url(#${id('nehir')})`} />
      {[0, 1, 2].map((i) => <path key={i} d={`M${X(.41 + i * .004)} 494 C${X(.37 + i * .008)} 506 ${X(.34 + i * .02)} 512 ${X(.42 + i * .02)} 523 S${X(.57 + i * .05)} 548 ${X(.57 + i * .08)} 600`} stroke="#E8F8FA" strokeWidth={1.5 + i * .4} fill="none" strokeLinecap="round" className="kz-flow" opacity=".7" style={{ animationDuration: `${2 + i * .5}s` }} />)}

      {/* zincir: beş işaret */}
      {sira.slice(0, -1).map((k, i) => {
        const [x, y] = L.isaret[k], [x2, y2] = L.isaret[sira[i + 1]];
        const kirilgan = k === 'tedarikci';
        const d = `M${x} ${y} Q ${(x + x2) / 2} ${Math.min(y, y2) - (dar ? 48 : 64)} ${x2} ${y2}`;
        return (
          <g key={k}>
            <path d={d} stroke={kirilgan ? '#FC4843' : 'rgba(255,255,255,.6)'} strokeWidth={kirilgan ? 4.5 : 4} fill="none" strokeLinecap="round" strokeDasharray={kirilgan ? '14 10' : undefined} className={kirilgan ? 'kz-crack' : 'kz-draw'} style={{ animationDelay: `${0.4 + i * 0.35}s` }} />
            {!kirilgan && <path d={d} stroke="#1EB4C4" strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray="6 18" className="kz-flow" />}
            {/* halka boyunca taşınan ürün: sağlam halkada akıcı, kırılgan halkada duraksar ve söner */}
            <circle r={kirilgan ? 6 : 7} fill={kirilgan ? '#FC4843' : '#E8F8FA'} className="kz-smil" opacity="0">
              <animateMotion path={d} dur={kirilgan ? '5s' : '3.2s'} begin={`${1.6 + i * 0.5}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keyPoints={kirilgan ? '0;0.55' : '0;1'} keySplines=".4 0 .6 1" />
              <animate attributeName="opacity" dur={kirilgan ? '5s' : '3.2s'} begin={`${1.6 + i * 0.5}s`} repeatCount="indefinite" values={kirilgan ? '0;1;1;.2;0' : '0;1;1;0'} keyTimes={kirilgan ? '0;.15;.6;.8;1' : '0;.12;.88;1'} />
            </circle>
          </g>
        );
      })}
      {sira.map((k, i) => {
        const [x, y] = L.isaret[k], ad2 = dar && k === 'isletme' ? 'İşletme' : AD[k], en = ad2.length * L.yazi * .5 + 22, ic = L.r * .047;
        return (
          <g key={k} className="kz-rise" style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
            <circle cx={x} cy={y} r={L.r + 8} fill="none" stroke={k === 'tedarikci' ? '#FC4843' : '#fff'} strokeOpacity=".6" strokeWidth="2" className="kz-pulse" style={{ animationDelay: `${i * -0.6}s` }} />
            <circle cx={x} cy={y} r={L.r} fill={ACT[k]} stroke="#fff" strokeWidth="3" />
            <g transform={`translate(${x - 12 * ic} ${y - 12 * ic}) scale(${ic})`} stroke="#fff" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><IkonCizgi name={k} /></g>
            <g transform={`translate(${x} ${y + L.r + 9})`}><rect x={-en / 2} width={en} height={L.yazi + 12} rx={(L.yazi + 12) / 2} fill="#001430" fillOpacity=".82" /><text y={L.yazi + 2} textAnchor="middle" fontSize={L.yazi} fontWeight="600" fill="#fff" fontFamily="Barlow Semi Condensed, sans-serif">{ad2}</text></g>
          </g>
        );
      })}
    </svg>
  );
}

export default function Landscape({ className = '' }: { className?: string }) {
  return <><Sahne y="genis" className={`hidden sm:block ${className}`} /><Sahne y="dar" className={`sm:hidden ${className}`} /></>;
}
