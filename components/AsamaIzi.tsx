'use client';
// Aşama göstergesi. Aşama sayısı sabit değildir: kurguda kaç aşama varsa o kadar çizilir, yönetici aşama eklediğinde uzar.
// Sığmayan aşamalar yatay kaydırılır ve etkin aşama kendiliğinden görünür alana gelir. Henüz açılmamış bağlantılar
// kesik çizgilidir: akışın orada bittiği ya da sayının kesin olduğu izlenimi verilmez. Oturumu yalnızca yönetici sonlandırır.
import { useEffect, useRef } from 'react';
import { krizMi, stageShort } from '@/lib/asamalar';
import { Icon } from './kimlik';

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export function StageProgress({ index, count, types, tone = 'light', labels = true, className }: {
  index: number; count: number; types?: string[] | null; tone?: 'light' | 'dark'; labels?: boolean; className?: string;
}) {
  const kutu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = kutu.current, e = k?.querySelector<HTMLElement>('[aria-current="step"]');
    // Yalnızca göstergenin kendisi kayar; sayfa yerinden oynamaz.
    if (k && e) k.scrollLeft = e.offsetLeft - (k.clientWidth - e.offsetWidth) / 2;
  }, [index, count]);
  if (!count) return null;
  const dark = tone === 'dark';
  const bilinen = types && types.length === count ? types : null;
  const dolu = dark ? 'bg-accent-500' : 'bg-accent-600';
  const bos = cx('kz-kesik', dark ? 'text-white/35' : 'text-brand-200');
  return (
    <div ref={kutu} className={cx('kz-seritsiz relative w-full overflow-x-auto', className)}>
      <ol className="flex w-full items-start pt-1" aria-label="Simülasyonun aşamaları">
        {Array.from({ length: count }, (_, i) => {
          const done = i < index, cur = i === index, t = bilinen?.[i];
          return (
            <li key={i} className="flex min-w-[52px] flex-1 flex-col items-center" aria-current={cur ? 'step' : undefined}>
              <div className="flex h-8 w-full items-center">
                <span className={cx('h-0.5 flex-1', i === 0 ? 'opacity-0' : done || cur ? dolu : bos)} />
                <span className={cx('relative flex flex-none items-center justify-center rounded-full font-display font-bold transition-all duration-500',
                  cur ? 'h-7 w-7 text-sm ring-4' : 'h-5 w-5 text-[11px]',
                  cur ? (dark ? 'bg-white text-brand-700 ring-accent-500/50' : 'bg-brand-600 text-white ring-accent-100')
                    : done ? (dark ? 'bg-accent-500 text-brand-800' : 'bg-accent-600 text-white')
                    : dark ? 'bg-white/15 text-white/80' : 'bg-white text-muted ring-1 ring-line')}>
                  {done ? <Icon name="oy" className="h-3 w-3" /> : t === 'intro' ? <Icon name="bayrak" className="h-3 w-3" /> : t === 'final' ? <Icon name="hedef" className="h-3 w-3" />
                    : t === 'info' ? <Icon name="bilgi" className="h-3 w-3" /> : bilinen ? bilinen.slice(0, i + 1).filter(krizMi).length : i + 1}
                </span>
                {/* Kurgu bir sonuç bölümüyle bitmiyorsa son aşamadan sonra da çizgi sürer: yeni aşama eklenebilir. */}
                <span className={cx('h-0.5 flex-1', i === count - 1 && t === 'final' ? 'opacity-0' : done ? dolu : bos)} />
              </div>
              {labels && <span className={cx('mt-0.5 whitespace-nowrap px-0.5 text-center text-[11px] leading-tight sm:text-xs', cur ? (dark ? 'font-semibold text-white' : 'font-semibold text-ink') : dark ? 'text-white/70' : 'text-muted')}>{stageShort(i, types, count)}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
