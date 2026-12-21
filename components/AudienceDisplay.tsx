'use client';
// Seyirci / konferans ekranı (yalnızca okuma). Kişisel veri göstermez: katılımcı adı, kod veya token yoktur.
// Gösterilecek göstergeler ve öneriler yöneticinin "kamuya açık" ayarlarıyla sınırlanır (sunucuda süzülür).
import { useMemo } from 'react';
import { Countdown, Delta, Gauge, Sparkline, cls, stabilitySeries, stageLabel } from './ui';
import { KzLogo, PartnerStrip } from './Brand';
import { ActorMark, Icon, StageProgress } from './kimlik';
import { ROLES, ROLE_COLORS, ROLE_LABELS } from '@/lib/types';
import { fmt, type ResourceState } from '@/lib/economy';
import { orgEcon, GROUP_LABELS, type OrgEcon } from '@/lib/orgEcon';
import { outcomeText } from './ParticipantView';
import ResultPanel from './ResultPanel';

const RES_ORDER = ['elektrik', 'su', 'su_ham', 'dogalgaz', 'gida', 'tarim_urunu', 'hayvansal_urun', 'gubre', 'yakit'];
const apprText: Record<string, string> = { pending: 'bekliyor', approved: 'onayladı', rejected: 'reddetti', expired: 'süre doldu', cancelled: 'iptal' };
const apprCls: Record<string, string> = { pending: 'bg-amber-100 text-amber-900', approved: 'bg-emerald-100 text-emerald-900', rejected: 'bg-rose-100 text-rose-900', expired: 'bg-rose-100 text-rose-900', cancelled: 'bg-slate-100' };
const toneCls: Record<string, string> = { green: 'bg-emerald-600 text-white', amber: 'bg-amber-500 text-ink', red: 'bg-rose-600 text-white', slate: 'bg-slate-300 text-ink' };

function SupplyBar({ r, prev }: { r: ResourceState; prev?: ResourceState }) {
  const max = Math.max(r.supply, r.demand, 1);
  const short = r.balance < -0.005 * Math.max(1, r.demand);
  const d = prev ? Math.round((r.balance - prev.balance) * 10) / 10 : 0;
  return (
    <div data-testid={`arz-${r.key}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xl font-semibold lg:text-2xl">{r.label}</span>
        <span className={cls('tabular-nums text-lg lg:text-xl', short ? 'font-bold text-rose-600' : 'text-emerald-700')}>
          {short ? `Açık ${fmt(-r.balance)}` : r.balance > 0.005 * Math.max(1, r.demand) ? `Fazla ${fmt(r.balance)}` : 'Dengede'} <span className="text-base text-muted">{r.unit}</span>
          {d !== 0 && <span className="ml-2 text-base"><Delta v={d} /></span>}
        </span>
      </div>
      <div className="mt-1 space-y-1">
        <div className="flex items-center gap-2"><span className="w-14 text-sm text-muted">Arz</span><div className="h-4 flex-1 rounded bg-slate-100"><div className="h-4 rounded bg-brand-600" style={{ width: `${(r.supply / max) * 100}%` }} /></div><span className="w-20 text-right text-sm tabular-nums">{fmt(r.supply)}</span></div>
        <div className="flex items-center gap-2"><span className="w-14 text-sm text-muted">Talep</span><div className="h-4 flex-1 rounded bg-slate-100"><div className={cls('h-4 rounded', short ? 'bg-rose-500' : 'bg-accent-600')} style={{ width: `${(r.demand / max) * 100}%` }} /></div><span className="w-20 text-right text-sm tabular-nums">{fmt(r.demand)}</span></div>
      </div>
      <div className="mt-0.5 text-sm text-muted">Yerli üretim {fmt(r.production)} · İthalat {fmt(r.imports)}{r.exports ? ` · İhracat ${fmt(r.exports)}` : ''}{r.storage ? ` · Depo ${fmt(r.storage)}` : ''}</div>
    </div>
  );
}

export default function AudienceDisplay({ s, org, econ }: { s: any; org: any; econ?: OrgEcon | null }) {
  const names: Record<string, string> = org?.role_names || s?.role_names || ROLE_LABELS;
  // Sunucuda hesaplanan ekonomi varsa o gösterilir; yoksa (eski sürüm uç nokta) aynı motorla burada hesaplanır.
  const eco = useMemo(() => (econ ?? (org ? orgEcon(org) : null)), [econ, org]);
  const series = s ? stabilitySeries(s.history || [], s.indicators || [], s.indicator_weights || {}) : [];
  const progress = s?.stage_count ? ((s.stage_index + 1) / s.stage_count) * 100 : 0;
  const stageKey = s?.stage?.key ?? null;
  const curStageKey = stageKey || (org?.stage_econ || []).slice(-1)[0]?.key;
  // Giriş ve final bölümünde karar yoktur: son karar aşamasının kararları "Son kararlar" olarak gösterilir.
  const noDecStage = s && s.stage_types && s.stage_types[s.stage_index] && s.stage_types[s.stage_index] !== 'decision';
  const lastDecKey = (org?.decisions || []).slice(-1)[0]?.stage_key;
  const decKey = noDecStage && lastDecKey ? lastDecKey : curStageKey;
  const decisions = (org?.decisions || []).filter((d: any) => d.stage_key === decKey);
  const proposals = (org?.public_proposals || []).filter((p: any) => p.stage_key === curStageKey).slice(-6);
  const neg = (org?.negotiation || []).filter((n: any) => n.stage_key === curStageKey);
  const joint = (org?.joint || []).filter((j: any) => j.stage_key === curStageKey && j.kind === 'karar');
  const resources = eco ? RES_ORDER.map((k) => eco.now.resources.find((r) => r.key === k && r.public)).filter(Boolean).slice(0, 5) as ResourceState[] : [];
  const prevRes = (k: string) => eco?.prev?.resources.find((r) => r.key === k);
  const groups = eco ? Object.keys(GROUP_LABELS).map((g) => [g, eco.now.indicators.filter((i) => i.group === g)] as const).filter(([, l]) => l.length) : [];
  const stageDecisionEvents = eco ? eco.events.filter((e) => e.source === 'karar' && e.period === eco.period) : [];

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-line bg-white">
        <div className="kz-stripe h-1.5" />
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-3 lg:px-10">
          <KzLogo priority className="h-14 lg:h-16" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-display text-3xl font-bold lg:text-4xl">{s?.stage?.title || s?.simulation_name}</div>
            <div className="text-lg text-muted lg:text-xl">{s?.simulation_name} · {s ? stageLabel(s.stage_index, s.stage_count, s.stage_types) : ''}
              {s?.status === 'paused' && <span className="ml-3 rounded-md bg-amber-500 px-2 py-0.5 text-base font-semibold">Duraklatıldı</span>}
              {s?.status === 'finished' && <span className="ml-3 rounded-md bg-emerald-600 px-2 py-0.5 text-base font-semibold text-white">Tamamlandı</span>}</div>
          </div>
          {s?.stage_status === 'open' && s.deadline && <div className="rounded-xl border-2 border-brand-600 px-4 py-2"><Countdown key={s.deadline + s.now} big deadline={s.deadline} serverNow={s.now} pausedSec={s.status === 'paused' ? s.paused_remaining_sec : null} /></div>}
        </div>
        {s?.stage_count > 0 && <div className="border-t border-line px-6 pb-3 pt-2 lg:px-10"><StageProgress index={s.stage_index} count={s.stage_count} types={s.stage_types} /></div>}
      </header>

      {(s?.status === 'finished' || (s?.stage_types && s.stage_types[s.stage_index] === 'final')) && <div className="px-5 pt-5 lg:px-8 lg:pt-8"><ResultPanel s={s} org={org} names={names} /></div>}
      <div className="grid flex-1 grid-cols-1 gap-5 p-5 xl:grid-cols-12 lg:p-8">
        {/* Sol: istikrar ve riskler */}
        <div className="space-y-5 xl:col-span-3">
          <section className="rounded-card border border-line bg-white p-5 shadow-card">
            <div className="text-center font-display text-2xl font-bold">Ülke istikrarı</div>
            <div className="mt-1 flex justify-center"><Gauge value={s?.stability ?? null} initial={s?.initial_stability} size={240} /></div>
            <Sparkline data={series} />
          </section>
          {eco && eco.risks.length > 0 && (
            <section className="rounded-card border-2 border-amber-400 bg-amber-50 p-5" data-testid="riskler">
              <div className="flex items-center gap-2 font-display text-xl font-bold"><Icon name="uyari" className="text-amber-600" />Sonraki dönemin riskleri</div>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-lg">{eco.risks.slice(0, 4).map((r, i) => <li key={i}>{r}</li>)}</ul>
            </section>
          )}
          {eco && eco.now.chains.length > 0 && (
            <section className="rounded-card border border-line bg-white p-5 shadow-card" data-testid="zincir">
              <div className="flex items-center gap-2 font-display text-xl font-bold"><Icon name="kirik" className="text-coral-600" />Zincirleme etkiler</div>
              <ul className="mt-2 space-y-1 text-base">{eco.now.chains.slice(0, 4).map((c, i) => <li key={i} className="flex gap-2"><span className="text-rose-600">⛓</span><span>{c.note}</span></li>)}</ul>
            </section>
          )}
        </div>

        {/* Orta: arz-talep, üretim, dış ticaret */}
        <div className="space-y-5 xl:col-span-5">
          {eco ? (
            <section className="rounded-card border border-line bg-white p-5 shadow-card" data-testid="arz-talep">
              <div className="mb-3 flex items-center gap-2 font-display text-2xl font-bold"><Icon name="grafik" className="text-accent-700" />Arz ve talep (dönem {eco.period})</div>
              <div className="space-y-3">{resources.map((r) => <SupplyBar key={r.key} r={r} prev={prevRes(r.key)} />)}</div>
            </section>
          ) : <section className="rounded-card border border-line bg-white p-5 shadow-card text-xl text-muted">Bu senaryoda kaynak ekonomisi tanımlı değil.</section>}
          {eco && eco.now.investments.length > 0 && (
            <section className="rounded-card border border-line bg-white p-5 shadow-card">
              <div className="font-display text-xl font-bold">Yatırımlar</div>
              <ul className="mt-2 space-y-1 text-lg">{eco.now.investments.slice(-6).map((v, i) => <li key={i} className="flex justify-between gap-2"><span>{v.label}</span><span className={v.ready ? 'text-emerald-700' : 'text-amber-700'}>{v.ready ? 'devrede' : `${v.ready_period}. dönemde devreye girecek`}</span></li>)}</ul>
            </section>
          )}
          {stageDecisionEvents.length > 0 && (
            <section className="rounded-card border border-line bg-white p-5 shadow-card">
              <div className="font-display text-xl font-bold">Bu dönemin kararlarının etkileri</div>
              <ul className="mt-2 space-y-1 text-lg">{stageDecisionEvents.map((e, i) => <li key={i}><b>{names[e.role || ''] || e.role}:</b> {e.effects.length} etki{e.effects.some((x) => x.delay) ? ' (bir kısmı gecikmeli)' : ''}</li>)}</ul>
            </section>
          )}
        </div>

        {/* Sağ: kararlar, öneriler, müzakere */}
        <div className="space-y-5 xl:col-span-4">
          <section className="rounded-card border border-line bg-white p-5 shadow-card" data-testid="kararlar">
            <div className="flex items-center gap-2 font-display text-2xl font-bold"><Icon name="oy" className="text-brand-600" />{decKey !== curStageKey ? 'Son kararlar' : 'Kararlar'}</div>
            <ul className="mt-2 space-y-2">
              {ROLES.map((r) => {
                const d = decisions.filter((x: any) => x.role === r && x.status !== 'rejected_revote').slice(-1)[0];
                const j = joint.filter((x: any) => x.role === r).slice(-1)[0];
                const n = neg.find((x: any) => x.role === r);
                const [t, c] = outcomeText(d);
                return (
                  <li key={r} className="rounded-lg border border-line p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-display text-xl font-bold"><ActorMark role={r} size="sm" />{names[r]}</span>
                      {d ? <span className={cls('rounded px-2 py-0.5 text-sm font-semibold', toneCls[c] || toneCls.slate)}>{t}</span>
                        : j?.status === 'acik' ? <span className="rounded bg-sky-100 px-2 py-0.5 text-sm">Ortak karar oylamada {j.support_count}/{j.required_count}</span>
                        : n ? <span className="rounded bg-slate-100 px-2 py-0.5 text-sm">Müzakere: {n.proposals} öneri, {n.options} seçenek</span>
                        : <span className="text-sm text-muted">Bekleniyor</span>}
                    </div>
                    {d && <div className="mt-1 text-lg">{d.title}</div>}
                    {d?.approvals?.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{d.approvals.map((a: any, i: number) => <span key={i} className={cls('rounded px-1.5 py-0.5 text-sm', apprCls[a.status])}>{names[a.role]} {apprText[a.status]}</span>)}</div>}
                  </li>
                );
              })}
            </ul>
          </section>
          {proposals.length > 0 && (
            <section className="rounded-card border border-line bg-white p-5 shadow-card" data-testid="oneriler">
              <div className="font-display text-xl font-bold">Öne çıkan alt sektör önerileri</div>
              <ul className="mt-2 space-y-2 text-lg">{proposals.map((p: any, i: number) => <li key={i}><b>{p.subsector}</b> <span className="text-muted">({names[p.role]})</span>: {p.title}{p.rationale ? <div className="text-base text-slate-600">“{p.rationale.slice(0, 160)}”</div> : null}</li>)}</ul>
            </section>
          )}
        </div>

        {/* Alt: gösterge grupları */}
        {groups.length > 0 && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:col-span-12 xl:grid-cols-5" data-testid="gostergeler">
            {groups.filter(([g]) => g !== 'nufus').map(([g, list]) => (
              <section key={g} className="rounded-card border border-line bg-white p-4">
                <div className="font-display text-xl font-bold">{GROUP_LABELS[g]}</div>
                <ul className="mt-1 space-y-1">
                  {list.slice(0, 6).map((i) => (
                    <li key={i.key} className="border-b border-line/60 pb-1 last:border-0">
                      <div className="truncate text-sm text-slate-600" title={i.source || i.note || i.label}>{i.label}{i.computed ? <span className="ml-1 rounded bg-slate-100 px-1 text-[11px]">{i.source && !i.assumption ? 'model · başlangıç kaynaklı' : 'model'}</span> : i.assumption ? <span className="ml-1 rounded bg-amber-100 px-1 text-[11px] text-amber-900">varsayım</span> : i.source ? <span className="ml-1 rounded bg-sky-100 px-1 text-[11px] text-sky-900">kaynaklı</span> : null}</div>
                      <div className="flex items-baseline justify-end gap-1.5 tabular-nums"><span className="text-lg font-semibold">{fmt(i.value)}</span><span className="text-xs text-muted">{i.unit}</span>{i.delta !== 0 && <Delta v={i.delta} />}</div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
      <div className="flex justify-center border-t border-line bg-white px-6 py-3"><PartnerStrip label={false} maxWidth={360} /></div>
      {eco && <footer className="border-t border-line bg-white px-6 py-2 text-center text-sm text-muted">Değerler simülasyon modeline göre hesaplanır. “Kaynaklı” değerler {eco.eco.reference_year || ''} referans yılı resmi verilerine dayanır. “Model” değerleri simülasyonda hesaplanır, “varsayım” değerleri tahmindir; ikisi de gerçek ölçüm değildir.</footer>}
    </div>
  );
}
