'use client';
// Sonuç paneli (seyirci ekranı, final ve tamamlanmış oturum): zirve sonuç ekranı düzeninde
// istikrarın başlangıçtan sona değişimi, beş gösterge, kriz × aktör karar matrisi ve karar özeti.
// Yalnızca ekrana gelen kamuya açık veriyi kullanır; hesaplama yapmaz, puanlamayı değiştirmez.
import { ROLES } from '@/lib/types';
import { ActorMark, Icon } from './kimlik';
import { cls } from './ui';
import { outcomeText } from './ParticipantView';

const CHIP: Record<string, string> = { green: 'bg-leaf-500 text-white', amber: 'bg-amber-400 text-ink', red: 'bg-coral-600 text-white', slate: 'bg-slate-200 text-ink' };

export default function ResultPanel({ s, org, names }: { s: any; org: any; names: Record<string, string> }) {
  const start = s?.initial_stability ?? null, end = s?.stability ?? null;
  const delta = start != null && end != null ? Math.round((end - start) * 10) / 10 : 0;
  const verdict = delta >= 5 ? ['Zincir güçlendi', 'text-leaf-200'] : delta > -5 ? ['Zincir dayandı', 'text-accent-200'] : ['Zincir zorlandı', 'text-coral-200'];
  const stages = (org?.stage_econ || []).filter((x: any) => (org?.decisions || []).some((d: any) => d.stage_key === x.key));
  const dec = (k: string, r: string) => (org?.decisions || []).filter((d: any) => d.stage_key === k && d.role === r && d.status !== 'rejected_revote').slice(-1)[0];
  const all = (org?.decisions || []).filter((d: any) => d.status !== 'rejected_revote');
  const ok = all.filter((d: any) => outcomeText(d)[1] === 'green').length;
  const bad = all.filter((d: any) => outcomeText(d)[1] === 'red').length;
  const alt = all.length - ok - bad;
  const R = 54, C = 2 * Math.PI * R;
  return (
    <section className="kz-fade space-y-5" aria-label="Simülasyon sonucu" data-testid="sonuc-paneli">
      <div className="kz-band relative overflow-hidden rounded-[2rem] p-6 text-white lg:p-10">
        <svg aria-hidden viewBox="0 0 200 200" className="pointer-events-none absolute -right-20 -top-20 h-96 w-96 opacity-10"><circle cx="100" cy="100" r="80" fill="none" stroke="#1EB4C4" strokeWidth="14" /><circle cx="150" cy="150" r="46" fill="none" stroke="#FC4843" strokeWidth="10" /></svg>
        <div className="relative grid items-center gap-8 lg:grid-cols-[auto_1fr_auto]">
          <div className="relative mx-auto h-56 w-56">
            <svg viewBox="0 0 128 128" className="h-full w-full -rotate-90">
              <circle cx="64" cy="64" r={R} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="12" />
              {start != null && <circle cx="64" cy="64" r={R} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="2" strokeDasharray={`${(start / 100) * C} ${C}`} />}
              {end != null && <circle cx="64" cy="64" r={R} fill="none" stroke={delta >= 0 ? '#2E9E64' : '#FC4843'} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(end / 100) * C} ${C}`} className="kz-draw" />}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <div className="text-sm font-semibold uppercase tracking-[.14em] text-white/70">İstikrar</div>
              <div className="font-display text-6xl font-bold leading-none">{end ?? '–'}</div>
              <div className={cls('mt-1 font-display text-xl font-bold', delta >= 0 ? 'text-leaf-200' : 'text-coral-200')}>{delta > 0 ? '+' : ''}{delta}</div>
            </div>
          </div>
          <div>
            <div className="text-sm font-semibold uppercase tracking-[.16em] text-accent-200">Simülasyon sonucu</div>
            <h2 className={cls('font-display text-5xl font-bold leading-none lg:text-6xl', verdict[1])}>{verdict[0]}</h2>
            <p className="mt-3 max-w-2xl text-xl text-white/80">Ülke gıda sisteminin istikrarı <b className="text-white">{start ?? '–'}</b> puandan <b className="text-white">{end ?? '–'}</b> puana {delta >= 0 ? 'yükseldi' : 'düştü'}. Beş aktör {stages.length} kriz aşamasında toplam <b className="text-white">{all.length}</b> karar aldı.</p>
          </div>
          <ul className="grid grid-cols-3 gap-3 lg:grid-cols-1">
            {[[ok, 'Kabul / uygulandı', 'bg-leaf-500'], [alt, 'Alternatif / varsayılan', 'bg-amber-400'], [bad, 'Reddedildi', 'bg-coral-600']].map(([n, l, c]) => (
              <li key={l as string} className="rounded-2xl bg-white/10 px-4 py-3"><div className="flex items-center gap-2"><span className={cls('h-3 w-3 rounded-full', c as string)} /><span className="font-display text-3xl font-bold">{n}</span></div><div className="text-sm text-white/70">{l}</div></li>
            ))}
          </ul>
        </div>
      </div>

      {s?.indicators?.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {s.indicators.map((i: any) => {
            const d = Math.round((i.value - i.initial) * 10) / 10;
            return (
              <div key={i.key} className="rounded-3xl border border-line bg-white p-5 shadow-card">
                <div className="text-lg font-semibold text-slate-700">{i.label}</div>
                <div className="mt-1 flex items-baseline gap-2"><span className="font-display text-5xl font-bold">{Math.round(i.value)}</span><span className={cls('font-display text-xl font-bold', d > 0 ? 'text-leaf-600' : d < 0 ? 'text-coral-600' : 'text-muted')}>{d > 0 ? '▲ +' : d < 0 ? '▼ ' : ''}{d}</span></div>
                <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-slate-100">
                  <div className={cls('kz-grow h-full rounded-full', i.value >= 65 ? 'bg-leaf-500' : i.value >= 40 ? 'bg-amber-500' : 'bg-coral-500')} style={{ width: `${Math.max(0, Math.min(100, i.value))}%` }} />
                  <div className="absolute top-0 h-full w-0.5 bg-ink/60" style={{ left: `${i.initial}%` }} />
                </div>
                <div className="mt-1 text-sm text-muted">Başlangıç {Math.round(i.initial)}</div>
              </div>
            );
          })}
        </div>
      )}

      {stages.length > 0 && (
        <div className="overflow-hidden rounded-3xl border border-line bg-white shadow-card">
          <div className="flex items-center gap-2 border-b border-line px-6 py-4 font-display text-2xl font-bold"><Icon name="zincir" className="text-accent-700" />Krizler ve kararlar</div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead><tr className="bg-canvas text-sm uppercase tracking-wider text-muted"><th className="px-5 py-3">Kriz</th>{ROLES.map((r) => <th key={r} className="px-3 py-3"><span className="inline-flex items-center gap-2 normal-case tracking-normal text-ink"><ActorMark role={r} size="sm" /><b>{names[r]}</b></span></th>)}</tr></thead>
              <tbody>
                {stages.map((st: any) => (
                  <tr key={st.key} className="border-t border-line align-top">
                    <td className="px-5 py-3 font-display text-lg font-bold">{st.title}</td>
                    {ROLES.map((r) => {
                      const d = dec(st.key, r);
                      if (!d) return <td key={r} className="px-3 py-3 text-muted">—</td>;
                      const [t, c] = outcomeText(d);
                      return <td key={r} className="px-3 py-3"><div className="text-base leading-snug">{d.title}</div><span className={cls('mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-bold', CHIP[c] || CHIP.slate)}>{t}</span></td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
