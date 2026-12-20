'use client';
import { useState, type ReactNode } from 'react';
import { Badge, Btn, Countdown, Gauge, Indicators, Notice, Paragraphs, cls, stageLabel } from './ui';
import { ROLE_COLORS, ROLE_LABELS, type Role } from '@/lib/types';
import { KzLogo } from './Brand';

const apprStatus: Record<string, [string, any]> = {
  pending: ['Yanıt bekleniyor', 'amber'], approved: ['Onaylandı', 'green'], rejected: ['Reddedildi', 'red'],
  expired: ['Süre doldu', 'red'], cancelled: ['İptal', 'slate'],
};

export function outcomeText(d: any): [string, any] {
  if (!d) return ['', 'slate'];
  if (d.status === 'pending_approval') return ['Onay bekleniyor', 'amber'];
  if (d.status === 'rejected_revote') return ['Reddedildi – yeniden karar verin', 'red'];
  if (d.outcome === 'approved') return ['Onaylandı ve uygulandı', 'green'];
  if (d.outcome === 'rejected') return ['Reddedildi', 'red'];
  if (d.outcome?.startsWith('fallback')) return ['Reddedildi – alternatif uygulandı', 'amber'];
  if (d.outcome === 'timeout_default') return ['Süre doldu – varsayılan uygulandı', 'amber'];
  return ['Gönderildi ve uygulandı', 'green'];
}

const DETAIL_FIELDS: [string, string][] = [
  ['rationale', 'Bu kararla ne amaçlanıyor?'],
  ['implementation', 'Nasıl ve hangi koşullarda uygulanır?'],
  ['advantages', 'Avantajları'],
  ['risks', 'Maliyetleri ve riskleri'],
  ['requirements', 'Gerekenler (kaynak, destek, iş birliği)'],
  ['short_term', 'Kısa vadede olabilecekler'],
  ['long_term', 'Uzun vadede olabilecekler'],
  ['effects_on_others', 'Diğer paydaşlara etkisi'],
];

function OptionCard({ o, selected, onSelect, names, disabled }: { o: any; selected: boolean; onSelect: () => void; names: Record<string, string>; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const details = DETAIL_FIELDS.filter(([f]) => o[f]?.trim());
  return (
    <div className={cls('rounded-xl border-2 transition', selected ? 'border-brand-600 bg-brand-50' : 'border-line bg-white')}>
      <button type="button" disabled={disabled} onClick={onSelect} aria-pressed={selected} className="w-full p-3 text-left">
        <div className="flex items-start justify-between gap-2">
          <b className="text-[15px] leading-snug">{o.title}</b>
          <span className={cls('mt-0.5 h-5 w-5 flex-none rounded-full border-2', selected ? 'border-brand-600 bg-brand-600' : 'border-slate-300')} />
        </div>
        {(o.unlocked || o.needs_approval_from?.length > 0) && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {o.unlocked && <Badge color="blue">Önceki bir karar sayesinde açıldı</Badge>}
            {o.needs_approval_from?.length > 0 && <Badge color="amber">Onay gerekir: {o.needs_approval_from.map((r: string) => names[r]).join(', ')}</Badge>}
          </div>
        )}
        {o.description && <p className="mt-1.5 text-[15px] leading-relaxed text-slate-700">{o.description}</p>}
      </button>
      {details.length > 0 && (
        <div className="border-t border-line/70 px-3 pb-3">
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-2 text-sm font-medium text-brand-600 hover:text-brand-700">
            {open ? '▲ Ayrıntıları gizle' : `▼ Ayrıntıları oku (${details.length} başlık)`}
          </button>
          {open && (
            <dl className="mt-2 space-y-2.5">
              {details.map(([f, label]) => (
                <div key={f}>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-accent-700">{label}</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-[15px] leading-relaxed text-slate-800">{o[f]}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

export default function ParticipantView({ state, onSubmit, onRespond, busy, preview, feedbackSlot }: {
  state: any; onSubmit?: (key: string) => Promise<void> | void; onRespond?: (id: string, approve: boolean) => Promise<void> | void; busy?: boolean; preview?: boolean; feedbackSlot?: ReactNode;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const role = state.role as Role;
  const names: Record<string, string> = state.role_names || ROLE_LABELS;
  const st = state.stage;
  const my = state.my_decision;
  const canDecide = state.decision && state.status === 'running' && state.stage_status === 'open' && (!my || my.status === 'rejected_revote');
  const isRep = state.me?.is_rep;

  return (
    <div className="mx-auto max-w-xl space-y-3 pb-16">
      <header className="sticky top-0 z-10 -mx-3 border-b border-line bg-white px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {!preview && <KzLogo priority className="h-9 flex-none" />}
            <div className="min-w-0">
            <div className="truncate text-xs text-muted">{state.simulation_name}</div>
            <div className="flex items-center gap-2">
              <span className={cls('rounded-md px-2 py-0.5 text-sm font-semibold text-white', ROLE_COLORS[role])}>{state.role_name}</span>
              {state.stage_index >= 0 && <span className="text-sm text-muted">{stageLabel(state.stage_index, state.stage_count, state.stage_types).replace(': genel bilgilendirme', '').replace(': sonuçların değerlendirilmesi', '')}</span>}
            </div>
            </div>
          </div>
          <div className="text-right">
            {state.stage_status === 'open' && <Countdown key={state.deadline + state.now} deadline={state.deadline} serverNow={state.now} pausedSec={state.status === 'paused' ? state.paused_remaining_sec : null} />}
            <div className="text-xs text-slate-500">İstikrar: <b className="text-ink">{state.stability ?? '–'}</b></div>
          </div>
        </div>
        <div className="mt-1.5 h-1 w-full rounded bg-brand-50">
          <div className="h-1 rounded bg-accent-600 transition-all" style={{ width: `${state.stage_count ? ((state.stage_index + 1) / state.stage_count) * 100 : 0}%` }} />
        </div>
      </header>

      {state.status === 'paused' && <Notice kind="warn">⏸ Simülasyon yönetici tarafından duraklatıldı.</Notice>}

      {state.requests?.length > 0 && (
        <section className="space-y-2">
          {state.requests.map((r: any) => (
            <div key={r.id} className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3">
              <div className="flex items-center justify-between">
                <b className="text-amber-900">🔔 Onay talebi</b>
                <Countdown deadline={r.deadline} serverNow={state.now} />
              </div>
              <p className="mt-1 text-sm">{r.request_text || `${names[r.requester_role]} grubu şu kararı için onayınızı istiyor. Bu kararı onaylıyor musunuz?`}</p>
              <p className="mt-1 text-sm"><b>{names[r.requester_role]}:</b> {r.option_title}</p>
              {r.option_description && <p className="text-sm text-slate-700">{r.option_description}</p>}
              {r.option_requirements && <p className="mt-1 text-sm"><b>Sizden beklenen / gerekenler:</b> {r.option_requirements}</p>}
              {r.option_effects_on_others && <p className="mt-1 text-sm"><b>Diğer paydaşlara etkisi:</b> {r.option_effects_on_others}</p>}
              {isRep ? (
                <div className="mt-2 flex gap-2">
                  <Btn kind="ok" disabled={busy} onClick={() => onRespond?.(r.id, true)}>✓ Onayla</Btn>
                  <Btn kind="danger" disabled={busy} onClick={() => onRespond?.(r.id, false)}>✕ Reddet</Btn>
                </div>
              ) : <p className="mt-2 text-xs text-slate-600">Yanıtı grup temsilciniz verecek.</p>}
            </div>
          ))}
        </section>
      )}

      {!st && (
        <section className="rounded-xl bg-white p-4 shadow-sm">
          <h2 className="text-lg font-semibold">Hoş geldiniz{state.me?.name ? `, ${state.me.name}` : ''}</h2>
          <p className="mt-1 text-sm text-slate-600">Simülasyonun başlamasını bekliyoruz. Yönetici ilk aşamayı açtığında ekranınız kendiliğinden güncellenecek.</p>
          <Paragraphs text={state.intro} className="mt-3 text-sm" />
          {state.role_responsibilities && <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm"><b>Rolünüzün sorumlulukları:</b><Paragraphs text={state.role_responsibilities} /></div>}
        </section>
      )}

      {st && (
        <section className="rounded-xl bg-white p-4 shadow-sm">
          <h2 className="text-lg font-bold text-ink">{st.title}</h2>
          <Paragraphs text={st.public_text} className="mt-2 text-[15px] leading-relaxed text-slate-800" />
          {st.developments?.length > 0 && (
            <div className="mt-3 rounded-lg border-l-4 border-sky-500 bg-sky-50 p-3 text-sm">
              <b>Önceki kararların sonucu gelişmeler:</b>
              <ul className="mt-1 list-disc pl-5">{st.developments.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul>
            </div>
          )}
          {state.my_developments?.length > 0 && (
            <div className="mt-3 rounded-lg border-l-4 border-brand-600 bg-brand-50 p-3 text-sm">
              <b>🔒 Grubunuza ulaşan gelişmeler:</b>
              <ul className="mt-1 list-disc pl-5">{state.my_developments.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul>
            </div>
          )}
          {state.private_info && (
            <div className="mt-3 rounded-lg border-l-4 border-coral-500 bg-coral-50 p-3 text-sm">
              <b>🔒 Yalnızca grubunuz görüyor:</b>
              <Paragraphs text={state.private_info} />
            </div>
          )}
        </section>
      )}

      {my && (
        <section className="rounded-xl bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <b>Grubunuzun kararı</b>
            <Badge color={outcomeText(my)[1]}>{outcomeText(my)[0]}</Badge>
          </div>
          <p className="mt-1">{my.option_title}</p>
          {my.submitted_by && <p className="text-xs text-slate-500">Gönderen: {my.submitted_by}</p>}
          {my.approvals?.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {my.approvals.map((a: any, i: number) => (
                <li key={i} className="flex items-center justify-between">
                  <span>{names[a.role]} onayı</span>
                  <Badge color={apprStatus[a.status]?.[1]}>{apprStatus[a.status]?.[0]}</Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {st && state.decision && canDecide && (
        <section className="rounded-xl bg-white p-4 shadow-sm">
          <h3 className="font-semibold">{state.decision.prompt || 'Grup kararınızı seçin'}</h3>
          <p className="mb-3 text-sm text-slate-600">Seçenekleri ayrıntılarıyla birlikte okuyun ve grubunuzla tartışın. Hiçbir seçenek tek başına “doğru” değildir; grubunuzun çıkarı ile ülkenin ortak yararı arasında denge kurun. Temsilci ortak kararı gönderir; gönderilen karar kilitlenir.</p>
          <div className="space-y-2">
            {state.decision.options.map((o: any) => (
              <OptionCard key={o.key} o={o} names={names} selected={sel === o.key} onSelect={() => { setSel(o.key); setConfirm(false); }} />
            ))}
          </div>
          <div className="mt-3">
            {isRep ? (
              !confirm ? (
                <Btn disabled={!sel || busy} onClick={() => setConfirm(true)}>Grup kararını gönder</Btn>
              ) : (
                <div className="rounded-lg bg-amber-50 p-3 text-sm">
                  <p>Bu karar grubunuz adına gönderilecek ve kilitlenecek. Emin misiniz?</p>
                  <div className="mt-2 flex gap-2">
                    <Btn kind="ok" disabled={busy} onClick={async () => { await onSubmit?.(sel!); setConfirm(false); setSel(null); }}>Evet, gönder</Btn>
                    <Btn kind="ghost" onClick={() => setConfirm(false)}>Vazgeç</Btn>
                  </div>
                </div>
              )
            ) : (
              <Notice>Kararı grup temsilciniz gönderecek. Gönderildiğinde burada göreceksiniz.</Notice>
            )}
          </div>
        </section>
      )}

      {st && !state.decision && state.status !== 'finished' && (
        <Notice>{st.type === 'intro' ? 'Bu bir bilgilendirme bölümüdür; henüz karar alınmayacak. Metni okuyun, rolünüzü ve krizi grubunuzla konuşun.' : st.type === 'final' ? 'Kriz aşamaları tamamlandı. Sonuçları ortak ekrandan birlikte değerlendiriyoruz.' : 'Bu aşamada grubunuzun karar vermesi gerekmiyor. Tartışmaya katılın ve diğer grupları dinleyin.'}</Notice>
      )}
      {st && state.decision && !canDecide && !my && state.stage_status === 'closed' && <Notice kind="warn">Bu aşamanın karar süresi kapandı.</Notice>}

      {feedbackSlot}

      {state.status === 'finished' && (
        <section className="rounded-xl bg-white p-4 shadow-sm">
          <h3 className="text-lg font-semibold">Simülasyon tamamlandı 🎉</h3>
          {state.report ? <ParticipantReport report={state.report} role={role} /> : <p className="text-sm text-slate-600">Final raporu yönetici onayından sonra burada görünecek.</p>}
        </section>
      )}

      <details className="rounded-xl bg-white p-4 shadow-sm">
        <summary className="cursor-pointer font-medium">Ülke göstergeleri</summary>
        <div className="mt-3"><Gauge value={state.stability} initial={state.initial_stability} size={140} /><div className="mt-3"><Indicators indicators={state.indicators} /></div></div>
      </details>

      <details className="rounded-xl bg-white p-4 shadow-sm">
        <summary className="cursor-pointer font-medium">Grubum ({state.members?.length || 0}/5)</summary>
        <ul className="mt-2 space-y-1 text-sm">
          {state.members?.map((m: any, i: number) => <li key={i}>{m.name} {m.is_rep && <Badge color="blue">Temsilci</Badge>}</li>)}
        </ul>
        {state.history?.length > 0 && (
          <div className="mt-3 text-sm">
            <b>Önceki kararlarımız</b>
            <ul className="mt-1 space-y-1">{state.history.map((h: any, i: number) => <li key={i}><span className="text-slate-500">{h.stage_title}:</span> {h.option_title} <Badge color={outcomeText(h)[1]}>{outcomeText(h)[0]}</Badge></li>)}</ul>
          </div>
        )}
      </details>
      {preview && <p className="text-center text-xs text-slate-400">Önizleme – işlemler kaydedilmez</p>}
    </div>
  );
}

function ParticipantReport({ report, role }: { report: any; role: string }) {
  const g = report.groups?.[role];
  return (
    <div className="mt-2 space-y-3 text-sm">
      <p>{report.overall}</p>
      <div>
        <b>Final sıralaması</b>
        <ol className="mt-1 list-decimal pl-5">{report.ranking?.map((r: any) => <li key={r.role} className={r.role === role ? 'font-bold' : ''}>{r.name} – {r.score} puan</li>)}</ol>
      </div>
      {g && (
        <div className="rounded-lg bg-slate-50 p-3">
          <b>Grubunuzun karnesi</b>
          {g.positives?.length > 0 && <p className="mt-1"><span className="text-emerald-700">Olumlu:</span> {g.positives.join(', ')}</p>}
          {g.negatives?.length > 0 && <p><span className="text-rose-700">Eksik:</span> {g.negatives.join(', ')}</p>}
          <p className="mt-1">{g.cooperation}</p>
          {g.alternatives?.length > 0 && <ul className="mt-1 list-disc pl-5">{g.alternatives.map((a: string, i: number) => <li key={i}>{a}</li>)}</ul>}
          {g.notes && <p className="mt-1 italic">{g.notes}</p>}
        </div>
      )}
      {report.lessons?.length > 0 && <div><b>Öğrenilen dersler</b><ul className="list-disc pl-5">{report.lessons.map((l: string, i: number) => <li key={i}>{l}</li>)}</ul></div>}
    </div>
  );
}
