'use client';
// Kaydırınca beliren içerik ve sayaçlar. Hareketi azalt tercihinde içerik doğrudan görünür.
import { useEffect, useRef, useState, type ReactNode } from 'react';

/** Görünür alana girince yükselerek beliren sarmalayıcı. gecikme: sn. */
export function Belir({ children, className, gecikme = 0, as: Tag = 'div' }: { children: ReactNode; className?: string; gecikme?: number; as?: 'div' | 'li' | 'section' }) {
  const ref = useRef<HTMLElement>(null);
  const [gor, setGor] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setGor(true); return; }
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setGor(true); io.disconnect(); } }, { rootMargin: '0px 0px -8% 0px' });
    io.observe(el); return () => io.disconnect();
  }, []);
  const T = Tag as any;
  return <T ref={ref} className={`kz-belir ${gor ? 'kz-belir-on' : ''} ${className || ''}`} style={{ transitionDelay: `${gecikme}s` }}>{children}</T>;
}

/** Görünür alana girince 0'dan hedefe sayan sayı. */
export function Sayac({ hedef, sure = 1.4 }: { hedef: number; sure?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(hedef);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setN(0);
    let raf = 0;
    const io = new IntersectionObserver((e) => {
      if (!e[0].isIntersecting) return; io.disconnect();
      const t0 = performance.now();
      const f = (now: number) => { const t = Math.min(1, (now - t0) / (sure * 1000)); setN(Math.round(hedef * (1 - Math.pow(1 - t, 3)))); if (t < 1) raf = requestAnimationFrame(f); };
      raf = requestAnimationFrame(f);
    });
    io.observe(el); return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [hedef, sure]);
  return <span ref={ref} className="tabular-nums">{n}</span>;
}

/** Açılıştaki 7 aşama şeridi: etkin aşama sırayla ilerler, altındaki çizgi süre gibi dolar (tanıtım amaçlı döngü). */
export function AsamaSeridi({ asamalar, sure = 3.2 }: { asamalar: { k: string; t: string; c: string }[]; sure?: number }) {
  const [i, setI] = useState(0);
  const [hareket, setHareket] = useState(true);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setHareket(false); return; }
    const id = setInterval(() => setI((x) => (x + 1) % asamalar.length), sure * 1000);
    return () => clearInterval(id);
  }, [asamalar.length, sure]);
  return (
    <ol className="flex gap-1 overflow-x-auto [scrollbar-width:none]" aria-label="Simülasyonun yedi aşaması">
      {asamalar.map((a, j) => {
        const on = hareket && j === i, gecti = hareket && j < i;
        return (
          <li key={a.t} aria-current={on ? 'step' : undefined} className={`relative flex min-w-[104px] flex-1 flex-col rounded-2xl px-3 pb-3 pt-2.5 transition-colors duration-500 ${on ? 'bg-white/15' : ''}`}>
            <span className={`text-[11px] font-semibold tracking-wide transition-colors duration-500 ${on ? 'text-accent-200' : 'text-white/55'}`}>{a.k}</span>
            <span className={`font-display text-[17px] font-bold leading-tight transition-colors duration-500 ${on || gecti ? 'text-white' : 'text-white/75'}`}>{a.t}</span>
            <span className="mt-2 block h-[3px] overflow-hidden rounded-full bg-white/15">
              <span key={on ? `on-${i}` : 'off'} className="block h-full rounded-full" style={{ background: a.c, width: on ? undefined : gecti ? '100%' : '22%', opacity: on || gecti ? 1 : 0.55, animation: on ? `kz-dol ${sure}s linear both` : undefined }} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}
