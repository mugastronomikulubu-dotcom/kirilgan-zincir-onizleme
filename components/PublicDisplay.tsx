'use client';
import { Countdown, Gauge, Indicators, Paragraphs, Sparkline, stabilitySeries, stageLabel } from './ui';
import { KzLogo, PartnerStrip } from './Brand';

// Ortak simülasyon (projeksiyon) ekranı: açık zemin, uzaktan okunur büyük yazı, tek KZ logosu başlıkta,
// paydaş şeridi alt bilgide.
export default function PublicDisplay({ s, joinUrl, qr }: { s: any; joinUrl?: string; qr?: string }) {
  const series = stabilitySeries(s.history, s.indicators, s.indicator_weights || {});
  const progress = s.stage_count ? ((s.stage_index + 1) / s.stage_count) * 100 : 0;
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-3 lg:px-10">
          <KzLogo priority className="h-14 lg:h-20" />
          <div className="min-w-0 flex-1 text-right">
            <div className="truncate text-2xl font-bold lg:text-3xl">{s.simulation_name}</div>
            <div className="mt-1 text-lg text-muted lg:text-xl">
              {stageLabel(s.stage_index, s.stage_count, s.stage_types)}
              {s.status === 'paused' && <span className="ml-3 rounded-md bg-amber-500 px-2 py-0.5 text-base font-semibold text-ink">Duraklatıldı</span>}
              {s.status === 'finished' && <span className="ml-3 rounded-md bg-emerald-600 px-2 py-0.5 text-base font-semibold text-white">Tamamlandı</span>}
            </div>
          </div>
        </div>
        <div className="h-2 bg-brand-50" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-2 bg-accent-600 transition-all duration-700" style={{ width: `${progress}%` }} />
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-5 lg:p-10">
        <div className="space-y-6 lg:col-span-3">
          <section className="rounded-card border border-line bg-white p-6 lg:p-8">
            {s.stage ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <h2 className="text-3xl font-bold leading-tight lg:text-4xl">{s.stage.title}</h2>
                  {s.stage_status === 'open' && (
                    <div className="rounded-xl border-2 border-brand-600 px-4 py-2">
                      <Countdown key={s.deadline + s.now} big deadline={s.deadline} serverNow={s.now} pausedSec={s.status === 'paused' ? s.paused_remaining_sec : null} />
                    </div>
                  )}
                </div>
                <Paragraphs text={s.stage.public_text} className="mt-4 text-xl leading-relaxed text-ink lg:text-2xl" />
                {s.stage.developments?.length > 0 && (
                  <ul className="mt-5 space-y-2 border-l-4 border-accent-600 pl-5 text-xl text-brand-600 lg:text-2xl">
                    {s.stage.developments.map((d: string, i: number) => <li key={i}>{d}</li>)}
                  </ul>
                )}
                {s.deciding_total > 0 && <div className="mt-6 text-xl text-muted lg:text-2xl">Karar gönderen grup: <b className="text-ink">{s.decided} / {s.deciding_total}</b></div>}
              </>
            ) : (
              <div className="text-2xl text-muted lg:text-3xl">{s.status === 'finished' ? 'Simülasyon tamamlandı.' : 'Simülasyon birazdan başlayacak.'}</div>
            )}
          </section>

          {joinUrl && qr && s.stage_index < 0 && (
            <section className="flex flex-col items-center gap-6 rounded-card border border-line bg-white p-6 sm:flex-row">
              <img src={qr} alt="Katılım QR kodu" className="h-56 w-56 flex-none" />
              <div className="min-w-0">
                <div className="text-3xl font-bold">Katılmak için okutun</div>
                <div className="mt-2 break-all font-mono text-xl text-brand-600">{joinUrl}</div>
              </div>
            </section>
          )}
        </div>

        <div className="space-y-6 lg:col-span-2">
          <section className="rounded-card border border-line bg-white p-6">
            <div className="text-center text-2xl font-semibold">Ülke Gıda Sistemi İstikrarı</div>
            <div className="mt-2 flex justify-center"><Gauge value={s.stability} initial={s.initial_stability} size={320} /></div>
            <div className="mt-2"><Sparkline data={series} /></div>
          </section>
          <section className="rounded-card border border-line bg-white p-6 [&_.text-sm]:text-lg"><Indicators indicators={s.indicators} big={false} /></section>
        </div>
      </div>

      <footer className="border-t border-line bg-white px-6 py-4">
        <PartnerStrip label={false} maxWidth={520} className="mx-auto" />
      </footer>
    </div>
  );
}
