'use client';
import { useEffect, useState, type ReactNode } from 'react';

export function cls(...a: (string | false | null | undefined)[]) { return a.filter(Boolean).join(' '); }

export function Btn({ children, onClick, kind = 'primary', disabled, small, type = 'button', title, block }: {
  children: ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'ok' | 'light' | 'accent'; disabled?: boolean; small?: boolean; type?: 'button' | 'submit'; title?: string; block?: boolean;
}) {
  const k = {
    primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 active:bg-brand-800',
    accent: 'bg-accent-700 text-white shadow-sm hover:bg-accent-800',
    ok: 'bg-leaf-600 text-white shadow-sm hover:bg-leaf-700',
    danger: 'bg-coral-600 text-white shadow-sm hover:bg-coral-700',
    ghost: 'border border-line bg-white text-ink hover:border-brand-200 hover:bg-brand-50',
    light: 'bg-brand-50 text-brand-600 hover:bg-brand-100',
  }[kind];
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick}
      className={cls('kz-press inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40', small ? 'min-h-[36px] px-3 py-1.5 text-sm' : 'min-h-[46px] px-4 py-2.5', block && 'w-full', k)}>
      {children}
    </button>
  );
}

export function Card({ children, className, title, right }: { children?: ReactNode; className?: string; title?: ReactNode; right?: ReactNode }) {
  return (
    <section className={cls('rounded-card border border-line bg-surface p-4 shadow-card sm:p-5', className)}>
      {(title || right) && <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-display text-lg font-bold leading-tight text-ink">{title}</h3>{right}</div>}
      {children}
    </section>
  );
}

export function Badge({ children, color = 'slate' }: { children: ReactNode; color?: 'slate' | 'green' | 'red' | 'amber' | 'blue' | 'violet' }) {
  const c = { slate: 'bg-slate-100 text-slate-700 ring-slate-200', green: 'bg-emerald-50 text-emerald-800 ring-emerald-200', red: 'bg-coral-50 text-coral-700 ring-coral-200', amber: 'bg-amber-50 text-amber-800 ring-amber-200', blue: 'bg-accent-50 text-accent-800 ring-accent-200', violet: 'bg-coral-50 text-coral-700 ring-coral-100' }[color];
  return <span className={cls('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', c)}>{children}</span>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputCls = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-base shadow-[inset_0_1px_2px_rgb(0_20_48/0.04)] sm:text-sm focus:border-accent-600 focus:outline-none focus:ring-4 focus:ring-accent-100';

export function Countdown({ deadline, serverNow, pausedSec, big, endedLabel, sm }: { deadline: string | null; serverNow?: string; pausedSec?: number | null; big?: boolean; endedLabel?: string; sm?: boolean }) {
  const [offset] = useState(() => (serverNow ? new Date(serverNow).getTime() - Date.now() : 0));
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(i); }, []);
  let sec: number | null = null;
  if (pausedSec != null) sec = pausedSec;
  else if (deadline) sec = Math.max(0, Math.round((new Date(deadline).getTime() - (Date.now() + offset)) / 1000));
  if (sec == null) return null;
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  const low = sec <= 30;
  if (sec === 0 && endedLabel) return <span className={cls('inline-flex items-center rounded-full bg-coral-50 px-2 py-0.5 font-semibold text-coral-700 ring-1 ring-coral-200', big ? 'text-base' : 'text-xs')} role="status">{endedLabel}</span>;
  return (
    <span className={cls('inline-flex items-center gap-1 font-display font-bold tabular-nums', big ? 'text-4xl' : sm ? 'text-xs' : 'text-xl', sec === 0 ? 'text-coral-600' : low ? 'text-amber-600' : 'text-ink')} aria-label={`Kalan süre ${mm}:${ss}`}>
      <svg viewBox="0 0 24 24" className={big ? 'h-8 w-8' : sm ? 'h-3 w-3' : 'h-[18px] w-[18px]'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>{pausedSec != null ? <path d="M8 5.5v13M16 5.5v13" /> : <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 1.5M10 2.5h4" /></>}</svg>{mm}:{ss}
    </span>
  );
}

export function Delta({ v, suffix = '' }: { v: number; suffix?: string }) {
  if (!v) return <span className="text-slate-400">0{suffix}</span>;
  return <span className={v > 0 ? 'font-semibold text-emerald-600' : 'font-semibold text-rose-600'}>{v > 0 ? '▲ +' : '▼ '}{Math.round(v * 10) / 10}{suffix}</span>;
}

export function Bar({ value, initial }: { value: number; initial?: number }) {
  const color = value >= 65 ? 'bg-emerald-500' : value >= 40 ? 'bg-amber-500' : 'bg-rose-500';
  return (
    <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
      <div className={cls('h-full rounded-full transition-all duration-700', color)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
      {initial != null && <div className="absolute top-0 h-full w-0.5 bg-slate-600/60" style={{ left: `${initial}%` }} title="Başlangıç" />}
    </div>
  );
}

export function Indicators({ indicators, big }: { indicators: { key: string; label: string; value: number; initial: number }[]; big?: boolean }) {
  return (
    <div className={cls('grid gap-3', big ? 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3' : 'grid-cols-1')}>
      {indicators?.map((i) => (
        <div key={i.key}>
          <div className={cls('mb-1 flex items-center justify-between', big ? 'text-xl' : 'text-sm')}>
            <span className="text-slate-700">{i.label}</span>
            <span className="flex items-center gap-2"><b className="tabular-nums">{Math.round(i.value)}</b><Delta v={i.value - i.initial} /></span>
          </div>
          <Bar value={i.value} initial={i.initial} />
        </div>
      ))}
    </div>
  );
}

export function Gauge({ value, initial, size = 160 }: { value: number | null; initial?: number | null; size?: number }) {
  const v = value ?? 0;
  const r = 70, c = Math.PI * r;
  const color = v >= 65 ? '#10b981' : v >= 40 ? '#f59e0b' : '#e11d48';
  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size * 0.62} viewBox="0 0 180 110">
        <path d="M20 95 A70 70 0 0 1 160 95" fill="none" stroke="#e2e8f0" strokeWidth="16" strokeLinecap="round" />
        <path d="M20 95 A70 70 0 0 1 160 95" fill="none" stroke={color} strokeWidth="16" strokeLinecap="round"
          strokeDasharray={`${(c * v) / 100} ${c}`} style={{ transition: 'stroke-dasharray .8s' }} />
        <text x="90" y="88" textAnchor="middle" fontSize="34" fontWeight="700" fill="#001430">{value == null ? '–' : Math.round(v * 10) / 10}</text>
      </svg>
      {initial != null && value != null && <div className="-mt-1 text-sm"><Delta v={v - initial} /> <span className="text-slate-500">başlangıca göre</span></div>}
    </div>
  );
}

export function stabilitySeries(history: { m: string; v: number }[], indicators: { key: string; initial: number }[], weights: Record<string, number>) {
  const cur: Record<string, number> = {};
  (indicators || []).forEach((i) => (cur[i.key] = i.initial));
  const calc = () => {
    let n = 0, d = 0;
    for (const k of Object.keys(cur)) { const w = weights[k] ?? 1; n += cur[k] * w; d += w; }
    return d ? n / d : 0;
  };
  const out = [calc()];
  for (const h of history || []) { cur[h.m] = Number(h.v); out.push(calc()); }
  return out;
}

export function Sparkline({ data, height = 60 }: { data: number[]; height?: number }) {
  if (!data || data.length < 2) return <div className="text-xs text-slate-400">Henüz değişim yok</div>;
  const w = 300, min = Math.min(...data) - 2, max = Math.max(...data) + 2;
  const pts = data.map((d, i) => `${(i / (data.length - 1)) * w},${height - ((d - min) / (max - min || 1)) * height}`).join(' ');
  const up = data[data.length - 1] >= data[0];
  return (
    <svg viewBox={`0 0 ${w} ${height}`} className="h-16 w-full" preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke={up ? '#10b981' : '#e11d48'} strokeWidth="3" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'error' | 'ok' | 'warn'; children: ReactNode }) {
  const c = { info: 'border-accent-500 bg-accent-50 text-accent-900', error: 'border-coral-500 bg-coral-50 text-coral-900', ok: 'border-emerald-500 bg-emerald-50 text-emerald-900', warn: 'border-amber-500 bg-amber-50 text-amber-900' }[kind];
  const ic = { info: 'M12 11v5.5M12 7.8v.3', error: 'M6 6l12 12M18 6 6 18', ok: 'M4 12.5 9 17 20 6.5', warn: 'M12 9v4.5M12 16.5v.3' }[kind];
  return (
    <div className={cls('flex items-start gap-2 rounded-xl border-l-4 px-3 py-2.5 text-sm', c)} role={kind === 'error' ? 'alert' : undefined}>
      <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 flex-none" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d={ic} /></svg>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Paragraphs({ text, className }: { text?: string | null; className?: string }) {
  if (!text) return null;
  return <div className={cls('space-y-2 whitespace-pre-line', className)}>{text}</div>;
}

/** Aşama etiketi: başlangıç ve final ayrı adlandırılır, kriz aşamaları kendi içinde numaralanır. */
export function stageLabel(index: number, count: number, types?: string[] | null): string {
  if (index < 0) return 'Başlamak üzere';
  if (!types || types.length !== count) return `Aşama ${index + 1} / ${count}`;
  const t = types[index];
  if (t === 'intro') return 'Başlangıç: genel bilgilendirme';
  if (t === 'final') return 'Final: sonuçların değerlendirilmesi';
  const crisis = types.map((x, i) => [x, i] as const).filter(([x]) => x !== 'intro' && x !== 'final');
  const k = crisis.findIndex(([, i]) => i === index);
  return `Kriz aşaması ${k + 1} / ${crisis.length}`;
}
