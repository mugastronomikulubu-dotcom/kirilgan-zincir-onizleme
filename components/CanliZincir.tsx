'use client';
// "Canlı Zincir": açılış ve katılım ekranlarının tam ekran, yaşayan sahnesi (canvas 2D, dış kaynak yok).
//
// Hikâye: su, enerji, tarım/gıda, lojistik ve ekonomi akışları ekranın solundan gelir, beş aktör halkasından oluşan
// zincire girer, zincirin içinden geçerek sağdan dağılır. Düzenli aralıklarla üstten bir iklim baskısı dalgası iner;
// eş-sıcaklık çizgileri kırılgan halkanın (Tedarikçi) üstünde çöker, halka gerilir ve titrer, çatlağı parlar,
// içinden geçen akış yavaşlayıp dağılır, sonra zincir toparlanır. Zincir boyunca bir ışık ilerler; halkalar
// nefes alır ve akış geçtikçe parlar. İmleç akışı hafifçe iter.
//
// Önceki SVG sahnesinin (GirisSahnesi) bütün öğeleri burada da var: baskı çizgileri, beş halka, akış hatları ve
// parçacıklar, halka dalgaları, zincir boyunca ilerleyen ışık, gerilen ve çatlayan kırılgan halka, sıralı giriş.
//
// Erişilebilirlik ve performans: "hareketi azalt" tercihinde tek, durağan bir kare çizilir. Sekme gizliyken ya da
// sahne görünmüyorken döngü durur. Piksel yoğunluğu 2 ile sınırlı; dar ekranda parçacık sayısı azalır.
import { useEffect, useRef } from 'react';

type Ayar = {
  zincirY: number;       // zincir merkez çizgisinin yüksekliği (0–1)
  x0: number; x1: number; // zincirin yatay aralığı (0–1)
  etiket?: boolean;
  baski?: boolean;       // üstteki eş-sıcaklık çizgileri
  hedef?: string;        // verilirse zincir bu kimlikteki öğenin dikey ortasına yerleşir (yerleşimle birlikte kayar)
};

const HALKA = [
  { ad: 'Üretici', c: '#2E9E64' },
  { ad: 'Tedarikçi', c: '#1EB4C4' },
  { ad: 'Gıda İşletmesi', c: '#E39A2D' },
  { ad: 'Kamu', c: '#7FA6CC' },
  { ad: 'Tüketici', c: '#FC4843' },
];
const KIRILGAN = 1;
// Kaynak akışları: ad, renk, kaynağın dikey konumu (0–1), sağdaki dağılma konumu
const AKIS = [
  { ad: 'su', c: '#1EB4C4', y0: 0.92, y1: 0.95 },
  { ad: 'enerji', c: '#F2A33A', y0: 0.62, y1: 0.40 },
  { ad: 'tarım', c: '#3FBF7F', y0: 0.80, y1: 0.86 },
  { ad: 'lojistik', c: '#E8F1F8', y0: 0.50, y1: 0.68 },
  { ad: 'ekonomi', c: '#9DB9D8', y0: 0.72, y1: 0.56 },
];

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const hex = (h: string, a: number) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

export function CanliZincir({ className, ayar, mobilAyar }: { className?: string; ayar: Ayar; mobilAyar?: Partial<Ayar> }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current!; const ctx = cv.getContext('2d')!;
    const azalt = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, dpr = 1, mob = false, A: Ayar = ayar;
    type P = { s: number; x: number; y: number; px: number; py: number; v: number; o: number; ph: number; j: number };
    let ps: P[] = [];
    const fare = { x: -9999, y: -9999 };
    let raf = 0, calisiyor = false, gorunur = true, t0 = performance.now();

    const geo = () => {
      const zy = A.zincirY * H, gx0 = A.x0 * W, gx1 = A.x1 * W, adim = (gx1 - gx0) / (HALKA.length - 1);
      const R = Math.min(adim * 0.64, H * (W < 640 ? 0.1 : 0.105));
      return { zy, gx0, gx1, adim, R, halka: HALKA.map((h, i) => ({ ...h, x: gx0 + i * adim, y: zy + Math.sin((Math.PI * i) / 4) * R * 0.32, dik: i % 2 === 1 })) };
    };

    const yeniP = (rastgeleX: boolean): P => {
      const s = Math.floor(Math.random() * AKIS.length);
      const x = rastgeleX ? Math.random() * W : -20 - Math.random() * W * 0.2;
      return { s, x, y: 0, px: x, py: 0, v: 0.55 + Math.random() * 0.9, o: (Math.random() - 0.5) * 2, ph: Math.random() * 6.28, j: 0 };
    };

    const boyut = () => {
      const r = cv.getBoundingClientRect();
      W = Math.max(1, r.width); H = Math.max(1, r.height); mob = W < 640;
      A = { ...ayar, ...(mob ? mobilAyar : {}) };
      const el = A.hedef ? document.getElementById(A.hedef) : null;
      if (el) { const er = el.getBoundingClientRect(); A.zincirY = Math.min(0.95, Math.max(0.05, (er.top + er.height / 2 - r.top) / H)); }
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(900, (W * H) / (mob ? 900 : 1500)));
      ps = Array.from({ length: n }, () => yeniP(true));
    };

    // Akış hattının x noktasındaki merkez yüksekliği: kaynaktan zincire yakınsar, zincirden sonra dağılır.
    const hatY = (s: number, x: number, g: ReturnType<typeof geo>, t: number) => {
      const a = AKIS[s];
      const giris = ss(g.gx0 - W * 0.32, g.gx0 - g.R * 0.6, x), cikis = ss(g.gx1 + g.R * 0.6, g.gx1 + W * 0.3, x);
      const zincirde = 1 - cikis;
      const icY = g.zy + Math.sin((x - g.gx0) / g.adim * Math.PI / 2) * g.R * 0.08;
      const kaynak = a.y0 * H + Math.sin(x * 0.006 + t * 0.4 + s) * H * 0.025;
      const hedef = a.y1 * H + Math.sin(x * 0.005 - t * 0.3 + s * 2) * H * 0.03;
      return lerp(lerp(kaynak, icY, giris), hedef, cikis * (giris > 0.99 ? 1 : 0)) * (zincirde ? 1 : 1);
    };

    const ciz = (now: number) => {
      const t = (now - t0) / 1000;
      const g = geo();
      const giris = azalt ? 1 : ss(0, 1.8, t);           // sahnenin ilk açılışı
      // İklim baskısı döngüsü: 11 sn'de bir; 0→1 yükselir, kısa süre kalır, yavaşça söner.
      const c = azalt ? 0 : ((t - 2.5) % 11 + 11) % 11;
      const baski = t < 2.5 ? 0 : c < 2.2 ? ss(0, 2.2, c) : c < 3.6 ? 1 : 1 - ss(3.6, 7, c);
      const fk = g.halka[KIRILGAN];

      ctx.clearRect(0, 0, W, H);

      // Sıcak bölge: kırılgan halkanın üstünde, baskıyla güçlenen parıltı
      const sr = Math.max(W, H) * 0.42;
      const gr = ctx.createRadialGradient(fk.x, fk.y - g.R * 1.6, 0, fk.x, fk.y - g.R * 1.6, sr);
      gr.addColorStop(0, hex('#FC4843', 0.10 + 0.22 * baski)); gr.addColorStop(1, hex('#FC4843', 0));
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);

      // Eş-sıcaklık çizgileri: soldan sağa çizilerek gelir, dalgalanır, baskı anında kırılgan halkanın üstünde çöker
      if (A.baski !== false) {
        const n = mob ? 5 : 7, ust = g.zy - g.R * (mob ? 4.2 : 3.6);
        for (let j = 0; j < n; j++) {
          const y = ust + j * g.R * 0.36;
          const dip = (g.R * (0.45 + 0.9 * baski)) * (1 - j / (n + 2));
          ctx.beginPath();
          const son = W * giris * 1.05;
          for (let x = -10; x <= son; x += 8) {
            const d = Math.exp(-((x - fk.x) ** 2) / (2 * (W * 0.11) ** 2));
            const yy = y + dip * d + Math.sin(x * 0.004 + t * 0.6 + j * 0.8) * g.R * 0.06;
            x === -10 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
          }
          const lg = ctx.createLinearGradient(0, 0, W, 0);
          const a = (0.55 - j * 0.06) * (0.65 + 0.35 * baski);
          lg.addColorStop(0, hex('#FC4843', 0)); lg.addColorStop(0.15, hex('#FC4843', a)); lg.addColorStop(0.6, hex('#F2A33A', a * 0.7)); lg.addColorStop(1, hex('#F2A33A', 0));
          ctx.strokeStyle = lg; ctx.lineWidth = j === 0 ? 2 : 1.2; ctx.stroke();
        }
      }

      // Akış parçacıkları: hız çizgisi (önceki konumdan şimdikine) olarak çizilir; zincir içinde parlar
      ctx.lineCap = 'round';
      const hiz = azalt ? 0 : 1;
      for (const p of ps) {
        p.px = p.x; p.py = p.y;
        const kir = Math.abs(p.x - fk.x) < g.R * 1.1 ? baski : 0;
        p.x += hiz * p.v * (mob ? 1.1 : 1.6) * (1 - 0.78 * kir) * (0.6 + 0.4 * giris);
        p.j = lerp(p.j, kir * (Math.random() - 0.5) * g.R * 1.4, 0.15);
        const icte = ss(g.gx0 - g.R * 1.4, g.gx0 - g.R * 0.4, p.x) * (1 - ss(g.gx1 + g.R * 0.4, g.gx1 + g.R * 1.4, p.x));
        const yay = lerp(0.3 + 0.2 * Math.abs(Math.sin(p.ph + t)), 0.07, icte);
        let y = hatY(p.s, p.x, g, t) + p.o * g.R * yay + p.j;
        const dx = p.x - fare.x, dy = y - fare.y, d2 = dx * dx + dy * dy;
        if (d2 < 120 * 120) { const k = (1 - Math.sqrt(d2) / 120) * 26; y += (dy >= 0 ? 1 : -1) * k; }
        p.y = y;
        if (p.x > W + 30) Object.assign(p, yeniP(false), { px: -20 });
        if (p.px < -10 || azalt) { p.px = p.x - 6; p.py = p.y; }
        const zincirde = p.x > g.gx0 - g.R && p.x < g.gx1 + g.R;
        const renk = kir > 0.3 ? '#FC4843' : AKIS[p.s].c;
        ctx.strokeStyle = hex(renk, (zincirde ? 0.95 : 0.6) * giris);
        ctx.lineWidth = zincirde ? 1.9 : 1.3;
        const iz = zincirde ? 3.2 : 2.2;
        ctx.beginPath(); ctx.moveTo(p.x - (p.x - p.px) * iz - (azalt ? 6 : 0), p.y - (p.y - p.py) * iz); ctx.lineTo(p.x, p.y); ctx.stroke();
      }

      // Halkalar: sırayla yerine oturur, nefes alır; kırılgan halka baskıda gerilir, titrer, çatlağı parlar
      g.halka.forEach((h, i) => {
        const gi = azalt ? 1 : ss(0.25 + i * 0.16, 0.95 + i * 0.16, t);
        if (gi <= 0) return;
        const kir = i === KIRILGAN;
        const nefes = 1 + Math.sin(t * 1.3 - i) * 0.015;
        const ger = kir ? baski : 0;
        const rx = g.R * (kir ? 1.12 : 1) * nefes * (1 + 0.05 * ger) * (0.82 + 0.18 * gi);
        const ry = g.R * (h.dik ? 0.27 : 0.6) * nefes * (1 - 0.06 * ger) * (0.82 + 0.18 * gi);
        const tit = kir ? Math.sin(t * 38) * 2.2 * ger : 0;
        const lw = Math.max(5, g.R * 0.15);
        ctx.save();
        ctx.globalAlpha = gi;
        ctx.translate(h.x + tit, h.y + (1 - gi) * 18);
        ctx.rotate((kir ? -0.07 : 0) + (kir ? Math.sin(t * 2.1) * 0.02 * (0.4 + ger) : 0));
        // akış geçerken yayılan dalga
        const dalga = ((t * 0.55 + i * 0.37) % 1);
        ctx.strokeStyle = hex(kir && ger > 0.2 ? '#FC4843' : h.c, (1 - dalga) * 0.45 * gi);
        ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, rx * (1 + dalga * 0.35), ry * (1 + dalga * 0.6), 0, 0, Math.PI * 2); ctx.stroke();
        // gövde: lacivert boşluk, renkli halka, iç parlaklık
        ctx.lineWidth = lw * 1.9; ctx.strokeStyle = '#001430'; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowColor = hex(h.c, 0.7); ctx.shadowBlur = 14 + (kir ? 22 * ger : 0);
        ctx.lineWidth = lw; ctx.strokeStyle = h.c;
        if (kir) ctx.setLineDash([rx * 2.2, lw * 0.9, rx * 0.9, lw * 1.3, rx * 6]); else ctx.setLineDash([]);
        ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.ellipse(0, -lw * 0.1, rx - lw * 0.45, Math.max(4, ry - lw * 0.45), 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
        if (kir) {
          // akan çatlak çizgisi ve şimşek biçimli kırık
          ctx.setLineDash([6, 10]); ctx.lineDashOffset = -t * 18;
          ctx.strokeStyle = hex('#FC4843', 0.55 + 0.45 * ger); ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
          const k = g.R * 0.22, fl = 0.6 + 0.4 * Math.abs(Math.sin(t * 9)) * (0.3 + ger);
          ctx.strokeStyle = hex('#FF6B66', fl); ctx.lineWidth = 3; ctx.shadowColor = '#FC4843'; ctx.shadowBlur = 10 * (0.3 + ger);
          ctx.beginPath(); ctx.moveTo(-k * 0.6, -ry - k * 0.2); ctx.lineTo(-k * 0.3, -ry + k * 0.25); ctx.lineTo(-k * 0.55, -ry + k * 0.5); ctx.lineTo(-k * 0.15, -ry + k * 0.95); ctx.stroke(); ctx.shadowBlur = 0;
        }
        ctx.restore();
        if (A.etiket !== false) {
          ctx.globalAlpha = ss(0.7 + i * 0.16, 1.3 + i * 0.16, azalt ? 9 : t);
          ctx.fillStyle = kir && ger > 0.4 ? '#FF8C88' : 'rgba(255,255,255,.88)';
          ctx.font = `600 ${mob ? 13 : 15}px "Barlow Semi Condensed", Inter, sans-serif`; ctx.textAlign = 'center';
          ctx.fillText(mob && h.ad === 'Gıda İşletmesi' ? 'İşletme' : h.ad, h.x, h.y + (h.dik ? g.R * 0.27 : g.R * 0.6) + lw + (mob ? 16 : 20));
          ctx.globalAlpha = 1;
        }
      });

      // Zincir boyunca ilerleyen ışık: kırılgan halkada yavaşlar ve söner
      if (!azalt && t > 2.2) {
        const u = ((t - 2.2) % 7) / 7;
        const yol = u < 0.3 ? ss(0, 0.3, u) * 0.27 : u < 0.62 ? 0.27 + ss(0.3, 0.62, u) * 0.09 : 0.36 + ss(0.62, 1, u) * 0.64;
        const lx = lerp(g.gx0 - g.R * 1.4, g.gx1 + g.R * 1.4, yol);
        const ly = g.zy + Math.sin((lx - g.gx0) / g.adim * Math.PI / 4) * g.R * 0.32;
        const sonuk = u > 0.32 && u < 0.6 ? 0.25 + 0.75 * Math.abs(Math.sin(u * 60)) : 1;
        const lr = g.R * 0.55;
        const lg2 = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
        lg2.addColorStop(0, `rgba(255,255,255,${0.95 * sonuk})`); lg2.addColorStop(0.3, `rgba(150,220,228,${0.6 * sonuk})`); lg2.addColorStop(1, 'rgba(30,180,196,0)');
        ctx.fillStyle = lg2; ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.fill();
      }
    };

    const dongu = (now: number) => { ciz(now); if (calisiyor) raf = requestAnimationFrame(dongu); };
    const baslat = () => { if (azalt || calisiyor || !gorunur || document.hidden) return; calisiyor = true; raf = requestAnimationFrame(dongu); };
    const durdur = () => { calisiyor = false; cancelAnimationFrame(raf); };

    boyut();
    if (azalt) ciz(performance.now() + 9000);
    const ro = new ResizeObserver(() => { boyut(); if (!calisiyor) ciz(performance.now()); });
    ro.observe(cv);
    const io = new IntersectionObserver((e) => { gorunur = e[0]?.isIntersecting ?? true; gorunur ? baslat() : durdur(); });
    io.observe(cv);
    const vis = () => (document.hidden ? durdur() : baslat());
    document.addEventListener('visibilitychange', vis);
    const hareket = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); fare.x = e.clientX - r.left; fare.y = e.clientY - r.top; };
    const cik = () => { fare.x = -9999; fare.y = -9999; };
    window.addEventListener('pointermove', hareket, { passive: true });
    window.addEventListener('pointerleave', cik);
    baslat();
    return () => { durdur(); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', vis); window.removeEventListener('pointermove', hareket); window.removeEventListener('pointerleave', cik); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <canvas ref={ref} className={className} role="img" aria-label="Canlı zincir sahnesi: su, enerji, tarım, lojistik ve ekonomi akışları beş aktör halkasından (Üretici, Tedarikçi, Gıda İşletmesi, Kamu, Tüketici) geçiyor; iklim baskısı dalgası geldiğinde Tedarikçi halkası geriliyor ve akış yavaşlıyor." />;
}
