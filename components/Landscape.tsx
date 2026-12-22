// Açılış illüstrasyonu (özgün, yalnızca SVG): tarladan sofraya uzanan zincir.
// Soldan sağa: rüzgâr ve güneş (enerji), baraj ve nehir (su), tarla (üretici), kamyon ve soğuk depo (tedarikçi),
// gıda fabrikası (işletme), şehir ve haneler (tüketici), kamu binası. Beş düğüm zincirle bağlanır;
// tedarikçi → işletme halkası kırılgandır. Hareketler yalnızca transform/opacity/stroke ile yapılır ve
// "hareketi azalt" tercihinde kapanır (globals.css).
const ACT = { uretici: '#2E7D4F', tedarikci: '#0B6E7D', isletme: '#A85F00', kamu: '#083359', tuketici: '#D93A37' };

export default function Landscape({ className }: { className?: string }) {
  const nodes: [keyof typeof ACT, number, number, string][] = [
    ['uretici', 300, 372, 'Üretici'], ['tedarikci', 560, 412, 'Tedarikçi'], ['isletme', 820, 380, 'Gıda İşletmesi'], ['tuketici', 1080, 404, 'Tüketici'], ['kamu', 1290, 352, 'Kamu'],
  ];
  return (
    <svg viewBox="0 0 1440 560" preserveAspectRatio="xMidYMax slice" className={className} role="img" aria-label="Tarladan sofraya uzanan tedarik zinciri: üretici, tedarikçi, gıda işletmesi, tüketici ve kamu bir zincirle birbirine bağlı; tedarikçi ile işletme arasındaki halka kırılgan.">
      <defs>
        <linearGradient id="ls-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#001430" /><stop offset=".55" stopColor="#083359" /><stop offset="1" stopColor="#0B6E7D" /></linearGradient>
        <linearGradient id="ls-hill1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1F5C39" /><stop offset="1" stopColor="#163F2A" /></linearGradient>
        <linearGradient id="ls-hill2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2E7D4F" /><stop offset="1" stopColor="#1F5C39" /></linearGradient>
        <linearGradient id="ls-river" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#1EB4C4" /><stop offset="1" stopColor="#10A2B8" /></linearGradient>
        <radialGradient id="ls-sun" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#FFD38A" /><stop offset=".6" stopColor="#FC4843" stopOpacity=".35" /><stop offset="1" stopColor="#FC4843" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1440" height="560" fill="url(#ls-sky)" />
      {/* güneş ve bulutlar */}
      <circle cx="1180" cy="190" r="120" fill="url(#ls-sun)" className="kz-pulse" />
      <circle cx="1180" cy="190" r="34" fill="#FFB86B" opacity=".9" />
      <g fill="#fff" opacity=".08" className="kz-drift"><ellipse cx="260" cy="150" rx="120" ry="16" /><ellipse cx="330" cy="135" rx="70" ry="14" /><ellipse cx="900" cy="110" rx="150" ry="14" /></g>
      {/* uzak dağlar */}
      <path d="M0 330 L120 270 L230 310 L360 230 L480 300 L600 250 L720 300 L860 220 L990 290 L1120 240 L1260 300 L1440 250 L1440 560 L0 560Z" fill="#0A2C4D" opacity=".9" />
      {/* rüzgâr türbinleri */}
      {[[150, 250], [205, 262], [255, 248]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d="M0 0 L-2 70 L2 70Z" fill="#AFC8DD" />
          <g className="kz-spin" style={{ animationDelay: `${i * -1.3}s` }}><path d="M0 0 L-3 -26 L3 -26Z M0 0 L23 12 L20 16Z M0 0 L-20 16 L-23 12Z" fill="#E8F8FA" /><circle r="3" fill="#fff" /></g>
        </g>
      ))}
      {/* güneş panelleri */}
      <g transform="translate(70 330)" fill="#1C5878" stroke="#96DCE4" strokeWidth="1">{[0, 34, 68].map((x) => <path key={x} d={`M${x} 0 l28 0 l-6 14 l-28 0z`} />)}</g>
      {/* tepeler */}
      <path d="M0 380 C180 330 320 350 470 372 C650 398 760 340 940 352 C1110 362 1260 330 1440 346 L1440 560 L0 560Z" fill="url(#ls-hill1)" />
      {/* tarla şeritleri */}
      <g opacity=".9">{[0, 1, 2, 3, 4].map((i) => <path key={i} d={`M${40 + i * 70} ${420 + i * 4} q120 -30 260 -6`} stroke={i % 2 ? '#7FBF6A' : '#C9B458'} strokeWidth="14" fill="none" strokeLinecap="round" opacity=".55" />)}</g>
      {/* nehir */}
      <path d="M-10 520 C200 470 380 500 560 470 C760 438 880 488 1080 470 C1240 456 1340 476 1450 460" stroke="url(#ls-river)" strokeWidth="22" fill="none" opacity=".85" />
      <path d="M-10 520 C200 470 380 500 560 470 C760 438 880 488 1080 470 C1240 456 1340 476 1450 460" stroke="#E8F8FA" strokeWidth="2" fill="none" strokeDasharray="10 26" className="kz-flow" opacity=".7" />
      {/* soğuk depo ve kamyon */}
      <g transform="translate(600 360)"><rect width="70" height="44" rx="4" fill="#E8F8FA" /><path d="M0 0 L35 -16 L70 0Z" fill="#96DCE4" /><rect x="10" y="16" width="18" height="28" fill="#0B6E7D" /><text x="46" y="30" fontSize="16" fill="#0B6E7D">❄</text></g>
      <g className="kz-drive"><g transform="translate(470 432)"><rect width="46" height="22" rx="3" fill="#F5F7FA" /><path d="M46 6 h14 l8 9 v7 h-22z" fill="#1EB4C4" /><circle cx="12" cy="24" r="5" fill="#001430" /><circle cx="56" cy="24" r="5" fill="#001430" /></g></g>
      {/* gıda fabrikası */}
      <g transform="translate(760 328)"><rect x="0" y="20" width="110" height="52" fill="#F5F7FA" /><path d="M0 20 l22 -18 l0 18 l22 -18 l0 18 l22 -18 l0 18 l22 -18 l0 18 l22 -18 l0 18z" fill="#DCE3EA" /><rect x="88" y="-18" width="12" height="40" fill="#AFC8DD" /><rect x="14" y="40" width="16" height="16" fill="#A85F00" /><rect x="40" y="40" width="16" height="16" fill="#A85F00" /><rect x="66" y="40" width="16" height="32" fill="#083359" />
        <g fill="#fff" opacity=".35" className="kz-steam"><circle cx="94" cy="-26" r="7" /><circle cx="100" cy="-40" r="9" /></g></g>
      {/* şehir */}
      <g transform="translate(980 300)" fill="#F5F7FA">
        <rect x="0" y="50" width="36" height="66" /><rect x="42" y="20" width="44" height="96" /><rect x="92" y="62" width="30" height="54" /><rect x="128" y="36" width="40" height="80" />
        <g fill="#FFD38A" opacity=".85">{[[8, 62], [20, 62], [8, 80], [50, 34], [64, 34], [50, 56], [64, 56], [50, 78], [100, 74], [136, 50], [150, 50], [136, 72], [150, 94]].map(([x, y], i) => <rect key={i} x={x} y={y} width="7" height="8" className={i % 3 === 0 ? 'kz-pulse' : undefined} style={{ animationDelay: `${i * -0.4}s` }} />)}</g>
      </g>
      {/* kamu binası */}
      <g transform="translate(1250 300)"><path d="M0 26 L40 4 L80 26Z" fill="#E8F8FA" /><rect x="4" y="26" width="72" height="6" fill="#DCE3EA" />{[10, 26, 42, 58].map((x) => <rect key={x} x={x} y="34" width="8" height="34" fill="#F5F7FA" />)}<rect x="0" y="68" width="80" height="8" fill="#DCE3EA" /></g>
      {/* ön tepe */}
      <path d="M0 470 C220 440 420 470 640 456 C860 442 1060 476 1240 462 C1340 454 1400 460 1440 456 L1440 560 L0 560Z" fill="url(#ls-hill2)" opacity=".92" />

      {/* zincir: beş düğüm */}
      {nodes.slice(0, -1).map(([r, x, y], i) => {
        const [, x2, y2] = nodes[i + 1];
        const fragile = r === 'tedarikci';
        const d = `M${x} ${y} Q ${(x + x2) / 2} ${Math.min(y, y2) - 60} ${x2} ${y2}`;
        return (
          <g key={r}>
            <path d={d} stroke={fragile ? '#FC4843' : 'rgba(255,255,255,.55)'} strokeWidth={fragile ? 4 : 3} fill="none" strokeLinecap="round" strokeDasharray={fragile ? '14 10' : undefined} className={fragile ? 'kz-crack' : 'kz-draw'} style={{ animationDelay: `${0.4 + i * 0.35}s` }} />
            {!fragile && <path d={d} stroke="#1EB4C4" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="6 18" className="kz-flow" />}
            {/* halka boyunca taşınan ürün: sağlam halkada akıcı, kırılgan halkada duraksar ve söner */}
            <circle r={fragile ? 5 : 6} fill={fragile ? '#FC4843' : '#E8F8FA'} className="kz-smil" opacity="0">
              <animateMotion path={d} dur={fragile ? '5s' : '3.2s'} begin={`${1.6 + i * 0.5}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;1" keyPoints={fragile ? '0;0.55' : '0;1'} keySplines=".4 0 .6 1" />
              <animate attributeName="opacity" dur={fragile ? '5s' : '3.2s'} begin={`${1.6 + i * 0.5}s`} repeatCount="indefinite" values={fragile ? '0;1;1;.2;0' : '0;1;1;0'} keyTimes={fragile ? '0;.15;.6;.8;1' : '0;.12;.88;1'} />
            </circle>
          </g>
        );
      })}
      {nodes.map(([r, x, y, label], i) => (
        <g key={r} className="kz-rise" style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
          <circle cx={x} cy={y} r="22" fill={ACT[r]} stroke="#fff" strokeWidth="3" />
          <circle cx={x} cy={y} r="30" fill="none" stroke={ACT[r]} strokeOpacity=".5" strokeWidth="2" className="kz-pulse" style={{ animationDelay: `${i * -0.6}s` }} />
          <g transform={`translate(${x - 54} ${y + 30})`}><rect width="108" height="24" rx="12" fill="#001430" fillOpacity=".72" /><text x="54" y="16.5" textAnchor="middle" fontSize="13" fontWeight="600" fill="#fff" fontFamily="Barlow Semi Condensed, sans-serif">{label}</text></g>
        </g>
      ))}
    </svg>
  );
}
