'use client';
// Alt sektör ve lider ekranları (tek uygulama, role göre değişen ekran).
// Veri: get_participant_state (aşama metni, gizli bilgi, istikrar), get_org_state (alt sektör/lider verisi),
// get_public_org (ekonomi; kişisel veri içermez). Tüm yetki denetimleri sunucudadır; bu bileşen yalnızca gösterir.
import { useMemo, useState } from 'react';
import { Badge, Btn, Countdown, Delta, Notice, Paragraphs, cls, inputCls, stageLabel } from './ui';
import { ROLES, ROLE_COLORS, ROLE_LABELS, type Role } from '@/lib/types';
import { describeEffect, fmt, type ActivityState } from '@/lib/economy';
import type { OrgEcon } from '@/lib/orgEcon';
import { outcomeText } from './ParticipantView';
import { KzLogo } from './Brand';
import { ActorTag, Icon, SectionHead, StageProgress, SupportMeter, ACTOR_BG, ACTOR_TEXT, type IconName } from './kimlik';

type Act = (rpc: string, args: Record<string, any>, ok: string) => Promise<boolean>;

const MSG_KIND: Record<string, [string, any]> = {
  mesaj: ['Mesaj', 'slate'], gorus: ['Görüş', 'blue'], destek: ['Destek', 'green'], itiraz: ['İtiraz', 'red'], talep: ['Talep', 'amber'],
};
const DETAIL_LABELS: [string, string][] = [
  ['cost', 'Ekonomik maliyet'], ['duration_periods', 'Uygulama süresi (dönem)'], ['resource_need', 'Kaynak ihtiyacı'],
  ['capacity_effect', 'Üretim kapasitesine etkisi'], ['energy_water', 'Enerji ve su ihtiyacı'], ['environment', 'Çevresel etkisi'],
  ['uncertainty', 'Riskler ve belirsizlikler'],
];
const TEXT_LABELS: [string, string][] = [
  ['rationale', 'Amaç'], ['advantages', 'Avantajlar'], ['risks', 'Maliyet ve riskler'], ['requirements', 'Gerekenler'],
  ['short_term', 'Kısa vadede'], ['long_term', 'Uzun vadede'], ['effects_on_others', 'Diğer aktörlere etkisi'],
];
const GOV_MODE: Record<string, string> = { tek: 'Grup kendi karar verir', onayli: 'Seçeneğe göre onay gerekir', uzlasi: 'Etkilenen tüm aktörlerin uzlaşısı gerekir' };

function Section({ title, children, right, id, icon, eyebrow, className }: { title: string; children: React.ReactNode; right?: React.ReactNode; id?: string; icon?: IconName; eyebrow?: string; className?: string }) {
  return (
    <section id={id} className={cls('scroll-mt-20 rounded-card border border-line bg-white p-4 shadow-card', className)}>
      <SectionHead title={title} icon={icon} eyebrow={eyebrow} right={right} />
      {children}
    </section>
  );
}

/** Alt sektör katılımcısı için "şimdi ne yapmalıyım" kartı: tek bir net görev ve ilgili bölüme bağlantı. */
function TaskCard({ icon, title, text, href, tone = 'brand' }: { icon: IconName; title: string; text: string; href?: string; tone?: 'brand' | 'amber' | 'green' | 'slate' }) {
  const t = { brand: 'border-accent-500 bg-accent-50', amber: 'border-amber-500 bg-amber-50', green: 'border-emerald-500 bg-emerald-50', slate: 'border-line bg-white' }[tone];
  const inner = (
    <div className={cls('flex items-center gap-3 rounded-card border-l-4 p-3.5 shadow-card', t)}>
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm"><Icon name={icon} /></span>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-accent-800">Şimdi yapmanız gereken</div>
        <div className="font-display text-lg font-bold leading-tight">{title}</div>
        <p className="text-sm text-slate-700">{text}</p>
      </div>
      {href && <Icon name="ok" className="h-5 w-5 flex-none text-brand-600" />}
    </div>
  );
  return href ? <a href={href} className="block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500">{inner}</a> : inner;
}

function MiniStat({ icon, label, value, tone }: { icon: IconName; label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-xl bg-white/10 p-2.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/70"><Icon name={icon} className="h-3.5 w-3.5" />{label}</div>
      <div className={cls('mt-0.5 font-display text-xl font-bold leading-none', tone || 'text-white')}>{value}</div>
    </div>
  );
}

export function OptionDetail({ o, names, eco }: { o: any; names: Record<string, string>; eco?: OrgEcon | null }) {
  const det = DETAIL_LABELS.filter(([k]) => o.details?.[k] !== undefined && o.details?.[k] !== '' && o.details?.[k] !== null);
  const txt = TEXT_LABELS.filter(([k]) => o[k]?.trim?.());
  return (
    <div className="mt-2 space-y-2 text-sm">
      {det.length > 0 && (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {det.map(([k, l]) => <div key={k}><dt className="text-xs font-semibold text-accent-700">{l}</dt><dd className="whitespace-pre-line">{k === 'cost' ? `${fmt(Number(o.details[k]))} milyar TL (simülasyon birimi)` : String(o.details[k])}</dd></div>)}
        </dl>
      )}
      {Array.isArray(o.econ) && o.econ.length > 0 && (
        <div><div className="text-xs font-semibold text-accent-700">Kaynak ve üretim etkileri (simülasyon modeli)</div>
          <ul className="list-disc pl-5">{o.econ.map((e: any, i: number) => <li key={i}>{describeEffect(e, eco?.eco)}{e.note ? ` – ${e.note}` : ''}</li>)}</ul></div>
      )}
      {txt.map(([k, l]) => <div key={k}><div className="text-xs font-semibold text-accent-700">{l}</div><p className="whitespace-pre-line">{o[k]}</p></div>)}
      {o.needs_approval_from?.length > 0 && <p><Badge color="amber">Onay gerekir: {o.needs_approval_from.map((r: string) => names[r] || r).join(', ')}</Badge></p>}
    </div>
  );
}

function ActivityRow({ a, eco }: { a: ActivityState; eco: OrgEcon }) {
  const base = eco.base.activities.find((x) => x.key === a.key);
  const rl = (k: string) => eco.eco.resources.find((r) => r.key === k);
  const out = a.output_resource ? rl(a.output_resource) : null;
  const pct = base && base.output ? Math.round((a.output / base.output) * 100) : 100;
  return (
    <div className="rounded-lg border border-line p-2.5 text-sm">
      <div className="flex items-start justify-between gap-2">
        <b>{a.label}{a.added && <Badge color="blue"> yeni</Badge>}</b>
        <span className={cls('tabular-nums', pct < 98 ? 'text-rose-600' : pct > 102 ? 'text-emerald-700' : '')}>%{pct}</span>
      </div>
      <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-slate-600">
        {out && <span>Üretim: <b className="text-ink">{fmt(a.output)}</b> {out.unit} {out.label.toLowerCase()}</span>}
        <span>Kapasite: {fmt(a.capacity)}</span>
        {Object.entries(a.inputs).filter(([, v]) => v).map(([k, v]) => <span key={k}>{rl(k)?.label || k}: {fmt(v)} {rl(k)?.unit}</span>)}
        {a.water_consumption > 0 && <span>Su tüketimi: {fmt(a.water_consumption)}</span>}
        {a.co2 !== 0 && <span>CO₂: {fmt(a.co2)} Mt</span>}
        {a.cost > 0 && <span>Maliyet: {fmt(a.cost)}</span>}
      </div>
      {a.limited_by && <p className="mt-1 text-xs text-rose-700">Kısıt: {rl(a.limited_by)?.label || a.limited_by} yetersiz, üretim düştü.</p>}
    </div>
  );
}

export default function OrgView({ ps, org, eco, act, busy }: { ps: any; org: any; eco: OrgEcon | null; act: Act; busy: boolean }) {
  const role = org.role as Role;
  const names: Record<string, string> = ps?.role_names || ROLE_LABELS;
  const isLeader = org.kind === 'lider';
  const open = org.session.status === 'running' && org.session.stage_status === 'open';
  const opts: any[] = org.options || [];
  const optTitle = (k: string) => opts.find((o) => o.key === k)?.title || k;
  const [sel, setSel] = useState<string | null>(null);
  const [why, setWhy] = useState('');
  const [msg, setMsg] = useState({ kind: 'mesaj', body: '', target: '' });
  const [vote, setVote] = useState<Record<string, string>>({});
  const [draftNote, setDraftNote] = useState('');
  const [draftOpt, setDraftOpt] = useState('');
  const [ans, setAns] = useState<Record<string, any>>(org.assessment?.answers || {});

  const activeProps = (org.proposals || []).filter((p: any) => !p.withdrawn);
  const byOption = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const p of activeProps) m.set(p.option_key, [...(m.get(p.option_key) || []), p]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [activeProps]);
  const openDrafts = (org.drafts || []).filter((d: any) => d.status === 'acik');
  const sentDrafts = (org.drafts || []).filter((d: any) => d.status === 'iletildi');
  const myDecision = (org.stage_decisions || []).find((d: any) => d.role === role);
  const objections = (org.messages || []).filter((m: any) => m.kind === 'itiraz');
  const incoming = (org.messages || []).filter((m: any) => m.target_role === role);

  const myActs: ActivityState[] = useMemo(() => {
    if (!eco) return [];
    const keys: string[] = org.subsector?.profile?.activities || [];
    const list = eco.now.activities.filter((a) => (keys.length ? keys.includes(a.key) : false) || (!isLeader && a.subsector === org.subsector?.key && a.role === role));
    return isLeader ? eco.now.activities.filter((a) => a.role === role) : list;
  }, [eco, org, isLeader, role]);

  return (
    <div className="mx-auto max-w-3xl space-y-3 pb-16">
      <header className="sticky top-0 z-20 -mx-3 border-b border-line bg-white/95 px-3 py-2 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <KzLogo priority className="h-8 flex-none" />
            <ActorTag role={role} name={names[role]} className="max-w-[46vw] truncate sm:max-w-none" />
            {isLeader && <span className="inline-flex flex-none items-center gap-1 rounded-full bg-coral-600 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-white"><Icon name="lider" className="h-3.5 w-3.5" />Lider</span>}
          </div>
          <div className="flex-none text-right">
            {org.session.stage_status === 'open' && ps && <Countdown key={ps.deadline + ps.now} deadline={ps.deadline} serverNow={ps.now} pausedSec={ps.status === 'paused' ? ps.paused_remaining_sec : null} />}
            {ps && ps.stage_index >= 0 && <div className="whitespace-nowrap text-[11px] text-muted">{stageLabel(ps.stage_index, ps.stage_count, ps.stage_types).split(':')[0]}</div>}
          </div>
        </div>
      </header>

      {isLeader ? (
        <section className="kz-band -mx-3 px-4 pb-4 pt-3 text-white sm:mx-0 sm:rounded-card">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-accent-200">{ps?.simulation_name}</div>
              <h1 className="font-display text-2xl font-bold leading-tight">{names[role]} lider ekranı</h1>
              <p className="mt-0.5 text-sm text-white/75">Önerileri toplayın, ortak karar taslağı açın ve alt sektörlerin en az <b className="text-white">{org.need?.required ?? '–'}</b> / {org.need?.eligible ?? '–'} desteğiyle iletin. Tek başınıza karar veremezsiniz.</p>
            </div>
            <span className={cls('hidden h-12 w-12 flex-none items-center justify-center rounded-2xl text-white ring-2 ring-white/30 sm:flex', ACTOR_BG[role])}><Icon name="lider" className="h-6 w-6" /></span>
          </div>
          {ps && ps.stage_count > 0 && <StageProgress index={ps.stage_index} count={ps.stage_count} types={ps.stage_types} tone="dark" className="mt-3" />}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MiniStat icon="mesaj" label="Alt sektör önerisi" value={activeProps.length} />
            <MiniStat icon="oy" label="Oylamadaki taslak" value={openDrafts.length} />
            <MiniStat icon="zil" label="Onay talebi" value={(org.approvals || []).length} tone={(org.approvals || []).length ? 'text-amber-300' : undefined} />
            <MiniStat icon="kullanicilar" label="Gelen mesaj" value={incoming.length} />
          </div>
        </section>
      ) : (
        <section className={cls('-mx-3 border-b border-line bg-white px-4 pb-4 pt-3 sm:mx-0 sm:rounded-card sm:border', '')}>
          <div className="flex items-start gap-3">
            <span className={cls('mt-0.5 h-12 w-1.5 flex-none rounded-full', ACTOR_BG[role])} />
            <div className="min-w-0 flex-1">
              <div className={cls('text-[11px] font-semibold uppercase tracking-wider', ACTOR_TEXT[role])}>{names[role]} · alt sektörünüz</div>
              <h1 className="font-display text-2xl font-bold leading-tight">{org.subsector?.name}</h1>
              {org.leader?.assigned ? <p className="mt-0.5 text-sm text-muted"><Icon name="lider" className="mr-1 inline h-4 w-4 align-[-3px] text-coral-600" />Lider: <b className="text-ink">{org.leader.name}</b>{org.leader.subsector ? ` (${org.leader.subsector})` : ''}. Lider tek başına karar veremez; ortak karar için alt sektörlerin desteği gerekir.</p>
                : <p className="mt-0.5 text-sm text-muted">Ana aktörünüzün lideri henüz atanmadı.</p>}
            </div>
          </div>
          {ps && ps.stage_count > 0 && <StageProgress index={ps.stage_index} count={ps.stage_count} types={ps.stage_types} className="mt-3" />}
        </section>
      )}

      {org.session.status === 'paused' && <Notice kind="warn">Simülasyon yönetici tarafından duraklatıldı.</Notice>}
      {!isLeader && org.subsector?.represents?.length > 0 && <Notice>Alt sektörünüz ayrıca şunları temsil ediyor (kendi katılımcıları yokken oyunuz onlar için de sayılır): <b>{org.subsector.represents.join(', ')}</b>.</Notice>}
      {!isLeader && (() => {
        const myVoteNeeded = open && openDrafts.find((d: any) => !d.votes.some((v: any) => v.subsector_id === org.subsector?.id));
        const myProp = activeProps.some((p: any) => p.mine);
        if (org.assessment && !org.assessment.answers) return <TaskCard icon="lider" title="Liderlik değerlendirmesini yanıtlayın" text="Ana aktörünüzün lideri bu yanıtlara göre belirlenecek." href="#degerlendirme" />;
        if (myDecision) return <TaskCard icon="kalkan" tone="green" title="Ortak karar iletildi" text="Sonuçları aşağıda ve ortak ekranda izleyin; müzakereye katkı sunabilirsiniz." />;
        if (myVoteNeeded) return <TaskCard icon="oy" tone="amber" title="Ortak karar taslağına oy verin" text="Lider bir taslak açtı. Destekleyin ya da gerekçenizle karşı çıkın." href="#taslaklar" />;
        if (open && opts.length > 0 && !myProp) return <TaskCard icon="mesaj" title="Bir seçenek önerin" text="Alt sektörünüz için en uygun seçeneği gerekçesiyle önerin." href="#secenekler" />;
        if (open && opts.length > 0) return <TaskCard icon="saat" tone="slate" title="Liderin taslağını bekleyin" text="Öneriniz kaydedildi. Bu sırada müzakereye görüş ya da itiraz yazabilirsiniz." href="#muzakere" />;
        return null;
      })()}

      {ps?.stage ? (
        <Section title={ps.stage.title} icon={ps.stage.type === 'intro' ? 'bayrak' : ps.stage.type === 'final' ? 'hedef' : 'kirik'} eyebrow={stageLabel(ps.stage_index, ps.stage_count, ps.stage_types).split(':')[0]}>
          <Paragraphs text={ps.stage.public_text} className="text-[15px] leading-relaxed text-slate-800" />
          {ps.stage.developments?.length > 0 && <div className="mt-3 rounded-xl border-l-4 border-accent-500 bg-accent-50 p-3 text-sm"><b>Önceki kararların sonucu gelişmeler:</b><ul className="mt-1 list-disc pl-5">{ps.stage.developments.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul></div>}
          {ps.my_developments?.length > 0 && <div className="mt-3 rounded-xl border-l-4 border-brand-600 bg-brand-50 p-3 text-sm"><b className="inline-flex items-center gap-1"><Icon name="kilit" className="h-4 w-4" />Ana aktörünüze ulaşan gelişmeler:</b><ul className="mt-1 list-disc pl-5">{ps.my_developments.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul></div>}
          {ps.private_info && <div className="mt-3 rounded-xl border-l-4 border-coral-500 bg-coral-50 p-3 text-sm"><b className="inline-flex items-center gap-1"><Icon name="kilit" className="h-4 w-4" />Yalnızca ana aktörünüz görüyor:</b><Paragraphs text={ps.private_info} /></div>}
        </Section>
      ) : (
        <Section title="Hoş geldiniz" icon="bayrak">
          <p className="text-sm text-slate-600">Simülasyonun başlamasını bekliyoruz. Yönetici aşamayı açtığında ekran kendiliğinden güncellenir.</p>
          {ps?.intro && <Paragraphs text={ps.intro} className="mt-2 text-sm" />}
        </Section>
      )}

      {org.assessment && (
        <Section title="Liderlik değerlendirmesi" id="degerlendirme" icon="lider">
          <p className="mb-2 text-sm text-slate-600">Bu sorular ana aktörünüzün liderini belirlemek için kullanılır. Yanıtlarınız yöneticinin tanımladığı ölçütlerle puanlanır; puanlar size gösterilmez.</p>
          <div className="space-y-3">
            {org.assessment.questions.map((q: any, i: number) => (
              <div key={q.key} className="text-sm">
                <div className="font-medium">{i + 1}. {q.text}</div>
                {q.type === 'acik' ? (
                  <textarea aria-label={q.text} className={cls(inputCls, 'mt-1')} rows={3} maxLength={1500} value={ans[q.key] || ''} onChange={(e) => setAns({ ...ans, [q.key]: e.target.value })} />
                ) : (
                  <div className="mt-1.5 space-y-1.5">{(q.choices || []).map((c: string, j: number) => (
                    <label key={j} className={cls('flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition', ans[q.key] === j ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-brand-200')}><input type="radio" name={q.key} checked={ans[q.key] === j} onChange={() => setAns({ ...ans, [q.key]: j })} className="mt-1 accent-brand-600" /><span>{c}</span></label>
                  ))}</div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3"><Btn disabled={busy} onClick={() => act('leader_answer_submit', { p_answers: ans }, 'Yanıtlarınız kaydedildi')}>{org.assessment.answers ? 'Yanıtları güncelle' : 'Yanıtları gönder'}</Btn></div>
        </Section>
      )}

      {myDecision && (
        <Section title="Ana aktörün iletilen kararı" icon="kalkan" right={<Badge color={outcomeText(myDecision)[1]}>{outcomeText(myDecision)[0]}</Badge>}>
          <p className="font-display text-lg font-semibold">{myDecision.title || optTitle(myDecision.option_key)}</p>
          {sentDrafts.filter((d: any) => d.kind === 'karar').map((d: any) => <p key={d.id} className="text-xs text-muted">Ortak karar: {d.support_count}/{d.required_count} alt sektör desteği · {d.sent_via === 'yonetici_ortak' ? 'yönetici iletti' : 'lider iletti'}</p>)}
        </Section>
      )}

      {(org.approvals || []).length > 0 && (
        <Section title="Diğer aktörlerden onay talepleri" icon="zil" eyebrow="Yanıt bekleniyor">
          <div className="space-y-2">
            {org.approvals.map((a: any) => {
              const dr = openDrafts.find((d: any) => d.kind === 'onay' && d.approval_id === a.id);
              return (
                <div key={a.id} className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2"><b>{names[a.requester_role]}: {a.option_title}</b>{a.deadline && <Countdown deadline={a.deadline} serverNow={ps?.now} />}</div>
                  {a.request_text && <p className="mt-1">{a.request_text}</p>}
                  {dr ? <p className="mt-1 text-xs">Lider taslağı: <b>{dr.approve ? 'Onayla' : 'Reddet'}</b> – aşağıdaki ortak karar taslaklarında oylanıyor.</p>
                    : isLeader && open ? (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <Btn small kind="ok" disabled={busy} onClick={() => act('joint_draft_create', { p_kind: 'onay', p_option: null, p_approval: a.id, p_approve: true, p_note: '' }, 'Onay taslağı oylamaya açıldı')}>Onay taslağı aç</Btn>
                        <Btn small kind="danger" disabled={busy} onClick={() => act('joint_draft_create', { p_kind: 'onay', p_option: null, p_approval: a.id, p_approve: false, p_note: '' }, 'Ret taslağı oylamaya açıldı')}>Ret taslağı aç</Btn>
                      </div>
                    ) : <p className="mt-1 text-xs text-muted">Yanıt, lider taslağı ve alt sektörlerin desteğiyle ortak olarak verilir.</p>}
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {openDrafts.length > 0 && (
        <Section title="Ortak karar taslakları" id="taslaklar" icon="oy" eyebrow="Oylamada">
          <div className="space-y-3">
            {openDrafts.map((d: any) => {
              const sup = d.votes.filter((v: any) => v.support).length;
              const mine = d.votes.find((v: any) => v.subsector_id === org.subsector?.id);
              const req = org.need?.required ?? 0;
              const ap = d.kind === 'onay' ? org.approvals.find((a: any) => a.id === d.approval_id) : null;
              return (
                <div key={d.id} className="rounded-xl border-2 border-brand-200 bg-brand-50/30 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b>{d.kind === 'karar' ? optTitle(d.option_key) : `${ap ? names[ap.requester_role] + ' talebine' : 'Onay talebine'} yanıt: ${d.approve ? 'ONAYLA' : 'REDDET'}`}</b>
                    <Badge color={sup >= req && req > 0 ? 'green' : 'amber'}>Destek {sup} / {req}</Badge>
                  </div>
                  <SupportMeter support={sup} required={req} total={org.need?.eligible} className="mt-2" />
                  {d.note && <p className="mt-1 text-slate-700">Lider notu: {d.note}</p>}
                  {d.kind === 'karar' && (() => { const o = opts.find((x) => x.key === d.option_key); return o ? <details className="mt-1"><summary className="cursor-pointer text-xs text-brand-600">Seçeneğin ekonomik sonuçları, kaynak ihtiyacı ve riskleri</summary><OptionDetail o={o} names={names} eco={eco} /></details> : null; })()}
                  <ul className="mt-2 space-y-0.5 text-xs">
                    {d.votes.map((v: any) => <li key={v.subsector_id}><Badge color={v.support ? 'green' : 'red'}>{v.support ? 'Destek' : 'Karşı'}</Badge> {v.subsector}{v.comment ? `: ${v.comment}` : ''}</li>)}
                    {d.votes.length === 0 && <li className="text-muted">Henüz oy yok.</li>}
                  </ul>
                  {!isLeader && open && (
                    <div className="mt-2 space-y-2">
                      <input aria-label="Oy gerekçesi" className={inputCls} placeholder="Gerekçe veya koşul (isteğe bağlı)" value={vote[d.id] ?? mine?.comment ?? ''} onChange={(e) => setVote({ ...vote, [d.id]: e.target.value })} maxLength={600} />
                      <div className="grid grid-cols-2 gap-2">
                        <Btn kind="ok" disabled={busy} onClick={() => act('joint_vote', { p_draft: d.id, p_support: true, p_comment: vote[d.id] ?? mine?.comment ?? '' }, 'Desteğiniz kaydedildi')}>✓ Destekle</Btn>
                        <Btn kind="danger" disabled={busy} onClick={() => act('joint_vote', { p_draft: d.id, p_support: false, p_comment: vote[d.id] ?? mine?.comment ?? '' }, 'Karşı oyunuz kaydedildi')}>✕ Karşı çık</Btn>
                      </div>
                      {mine && <p className="text-xs text-muted">Alt sektörünüzün oyu: <b className={mine.support ? 'text-emerald-700' : 'text-coral-700'}>{mine.support ? 'destek' : 'karşı'}</b>. Oyunuzu değiştirebilirsiniz.</p>}
                    </div>
                  )}
                  {isLeader && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Btn disabled={busy || sup < req || req === 0} onClick={() => confirm('Ortak karar mevcut simülasyon motoruna iletilecek ve kilitlenecek. Emin misiniz?') && act('leader_send', { p_draft: d.id }, 'Ortak karar iletildi')}>Ortak kararı ilet</Btn>
                      <Btn small kind="ghost" disabled={busy} onClick={() => act('joint_draft_withdraw', { p_draft: d.id }, 'Taslak geri çekildi')}>Taslağı geri çek</Btn>
                      {sup < req && <span className="self-center text-xs text-muted">İletmek için {req - sup} alt sektörün daha desteği gerekiyor.</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Section>
      )}

      {ps?.stage && opts.length > 0 && (
        <Section id="secenekler" icon="katman" eyebrow={isLeader ? 'Karar masası' : 'Karar seçenekleri'} title={isLeader ? 'Seçenekler ve alt sektör önerileri' : 'Seçenekler ve önerileriniz'} right={org.governance?.mode ? <Badge color="blue">{GOV_MODE[org.governance.mode]}</Badge> : undefined}>
          {org.prompt && <p className="mb-2 text-sm text-slate-700">{org.prompt}</p>}
          {org.governance && (org.governance.affected?.length > 0 || org.governance.consulted?.length > 0 || org.governance.note) && (
            <p className="mb-2 text-xs text-slate-600">
              {org.governance.affected?.length > 0 && <>Etkilenen: {org.governance.affected.map((r: string) => names[r]).join(', ')}. </>}
              {org.governance.consulted?.length > 0 && <>Görüşü alınacak: {org.governance.consulted.map((r: string) => names[r]).join(', ')}. </>}
              {org.governance.note}
            </p>
          )}
          {isLeader && byOption.length > 1 && <Notice kind="warn">Görüş ayrılığı: alt sektörler {byOption.length} farklı seçenek önerdi. Ortak çıkarları ve itirazları değerlendirin.</Notice>}
          <div className="mt-2 space-y-2">
            {opts.map((o) => {
              const ps2 = activeProps.filter((p: any) => p.option_key === o.key);
              const expanded = sel === o.key;
              return (
                <div key={o.key} className={cls('rounded-xl border-2 p-3 transition', expanded ? 'border-brand-600 bg-brand-50/40 shadow-card' : 'border-line hover:border-brand-200')}>
                  <button type="button" className="w-full text-left" aria-expanded={expanded} onClick={() => { setSel(expanded ? null : o.key); setWhy(''); }}>
                    <div className="flex items-start justify-between gap-2">
                      <b className="leading-snug">{o.title}</b>
                      <span className="flex flex-none gap-1">{ps2.length > 0 && <Badge color="violet">{ps2.length} öneri</Badge>}{o.unlocked && <Badge color="blue">Koşulla açıldı</Badge>}</span>
                    </div>
                    {o.description && <p className="mt-1 text-sm text-slate-700">{o.description}</p>}
                    {activeProps.length > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden><div className="h-full rounded-full bg-accent-600" style={{ width: `${(ps2.length / Math.max(1, ...byOption.map(([, l]) => l.length))) * 100}%` }} /></div>}
                    <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-600">{expanded ? 'Ayrıntıları gizle' : 'Ayrıntılar ve olası sonuçlar'}<Icon name="ok" className={cls('h-3.5 w-3.5 transition', expanded ? '-rotate-90' : 'rotate-90')} /></span>
                  </button>
                  {ps2.length > 0 && <ul className="mt-1 space-y-0.5 text-xs">{ps2.map((p: any) => <li key={p.id}><b>{p.subsector}</b>{p.rationale ? `: ${p.rationale}` : ''}{p.mine && !isLeader && open && <button className="ml-2 text-rose-600 underline" onClick={() => act('sub_withdraw', { p_proposal: p.id }, 'Öneri geri çekildi')}>geri çek</button>}</li>)}</ul>}
                  {expanded && (
                    <div className="mt-2 border-t border-line pt-2">
                      <OptionDetail o={o} names={names} eco={eco} />
                      {!isLeader && open && !myDecision && (
                        <div className="mt-3 space-y-2">
                          <textarea aria-label="Öneri gerekçesi" className={inputCls} rows={3} maxLength={1500} placeholder="Alt sektörünüz bu seçeneği neden öneriyor? Hangi koşullarla?" value={why} onChange={(e) => setWhy(e.target.value)} />
                          <Btn small disabled={busy || !why.trim()} onClick={async () => { if (await act('sub_propose', { p_option: o.key, p_rationale: why }, 'Öneriniz kaydedildi')) { setWhy(''); setSel(null); } }}>Bu seçeneği öner</Btn>
                        </div>
                      )}
                      {isLeader && open && !myDecision && (
                        <div className="mt-3 space-y-2">
                          <textarea aria-label="Taslak notu" className={inputCls} rows={2} maxLength={1500} placeholder="Ortak karar notu: hangi öneriler birleştirildi, itirazlar nasıl karşılandı?" value={draftOpt === o.key ? draftNote : ''} onChange={(e) => { setDraftOpt(o.key); setDraftNote(e.target.value); }} />
                          <Btn small disabled={busy} onClick={() => act('joint_draft_create', { p_kind: 'karar', p_option: o.key, p_approval: null, p_approve: null, p_note: draftOpt === o.key ? draftNote : '' }, 'Ortak karar taslağı oylamaya açıldı')}>Bu seçenekle ortak karar taslağı aç</Btn>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {isLeader && objections.length > 0 && (
            <div className="mt-3 rounded-lg bg-rose-50 p-3 text-sm"><b>İtirazlar</b><ul className="mt-1 list-disc pl-5">{objections.map((m: any) => <li key={m.id}><b>{m.from}</b>: {m.body}</li>)}</ul></div>
          )}
        </Section>
      )}
      {ps?.stage && opts.length === 0 && <Notice kind={ps.stage.type === 'final' ? 'ok' : 'info'}>{ps.stage.type === 'intro' ? 'Bu bir bilgilendirme bölümüdür; karar alınmayacak.' : ps.stage.type === 'final' ? 'Kriz aşamaları tamamlandı. Sonuçlar ortak ekranda değerlendiriliyor.' : 'Bu aşamada ana aktörünüzün karar vermesi gerekmiyor.'}</Notice>}

      <Section id="muzakere" icon="mesaj" title={isLeader ? 'Müzakere ve diğer aktörlerin talepleri' : 'Müzakere'}>
        {incoming.length > 0 && <div className="mb-2 rounded-lg bg-amber-50 p-2 text-sm"><b>Diğer aktörlerden gelen:</b><ul className="mt-1 space-y-1">{incoming.map((m: any) => <li key={m.id}><Badge color={MSG_KIND[m.kind]?.[1]}>{MSG_KIND[m.kind]?.[0]}</Badge> <b>{names[m.from_role]} lideri</b>: {m.body}</li>)}</ul></div>}
        <ul className="max-h-80 space-y-1.5 overflow-y-auto text-sm">
          {(org.messages || []).filter((m: any) => m.target_role !== role).map((m: any) => (
            <li key={m.id} className={cls('rounded-xl p-2.5', m.mine ? 'ml-6 bg-brand-50 ring-1 ring-brand-100' : 'mr-6 bg-slate-50', m.kind === 'itiraz' && 'ring-1 ring-coral-200')}>
              <div className="flex flex-wrap items-center gap-1 text-xs text-muted"><Badge color={MSG_KIND[m.kind]?.[1]}>{MSG_KIND[m.kind]?.[0]}</Badge> <b className="text-ink">{m.from_leader ? 'Lider' : m.from}</b>{m.target_role && <> → {names[m.target_role]}</>} · {new Date(m.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</div>
              <p className="mt-0.5 whitespace-pre-line">{m.body}</p>
            </li>
          ))}
          {(org.messages || []).length === 0 && <li className="text-muted">Bu aşamada henüz mesaj yok.</li>}
        </ul>
        {org.session.status !== 'finished' && (
          <div className="mt-2 space-y-2">
            <div className="flex flex-wrap gap-2">
              <select aria-label="Mesaj türü" className={cls(inputCls, 'w-auto py-1.5')} value={msg.kind} onChange={(e) => setMsg({ ...msg, kind: e.target.value })}>
                {Object.entries(MSG_KIND).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
              </select>
              {isLeader && (
                <select aria-label="Alıcı" className={cls(inputCls, 'w-auto py-1.5')} value={msg.target} onChange={(e) => setMsg({ ...msg, target: e.target.value })}>
                  <option value="">Kendi alt sektörlerim</option>
                  {ROLES.filter((r) => r !== role).map((r) => <option key={r} value={r}>{names[r]} lideri</option>)}
                </select>
              )}
            </div>
            <textarea aria-label="Mesaj" className={inputCls} rows={2} maxLength={1000} placeholder="Görüşünüzü, itirazınızı ya da talebinizi yazın" value={msg.body} onChange={(e) => setMsg({ ...msg, body: e.target.value })} />
            <Btn small disabled={busy || !msg.body.trim()} onClick={async () => { if (await act('org_message', { p_kind: msg.kind, p_body: msg.body, p_target_proposal: null, p_target_role: msg.target || null }, 'Mesaj gönderildi')) setMsg({ ...msg, body: '' }); }}>Gönder</Btn>
          </div>
        )}
      </Section>

      {eco && (
        <Section icon="grafik" title={isLeader ? 'Ana aktörün üretim durumu' : 'Alt sektör profili ve üretim durumu'}>
          {!isLeader && org.subsector?.description && <p className="mb-2 text-sm text-slate-700">{org.subsector.description}</p>}
          {!isLeader && org.subsector?.profile && (
            <dl className="mb-2 space-y-1 text-sm">
              {org.subsector.profile.problems && <div><dt className="text-xs font-semibold text-accent-700">Sorunlar</dt><dd>{org.subsector.profile.problems}</dd></div>}
              {org.subsector.profile.dependencies && <div><dt className="text-xs font-semibold text-accent-700">Bağımlılıklar</dt><dd>{org.subsector.profile.dependencies}</dd></div>}
              {org.subsector.profile.notes && <div><dt className="text-xs font-semibold text-accent-700">Notlar</dt><dd>{org.subsector.profile.notes}</dd></div>}
            </dl>
          )}
          {isLeader ? (
            <details><summary className="cursor-pointer text-sm text-brand-600">Faaliyetleri göster ({myActs.length}; kısıtlı: {myActs.filter((a) => a.limited_by).length})</summary>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">{myActs.map((a) => <ActivityRow key={a.key} a={a} eco={eco} />)}</div></details>
          ) : <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{myActs.map((a) => <ActivityRow key={a.key} a={a} eco={eco} />)}</div>}
          {myActs.length === 0 && <p className="text-sm text-muted">Bu alt sektöre bağlı üretim faaliyeti tanımlanmamış.</p>}
          <details className="mt-2 text-sm"><summary className="cursor-pointer text-brand-600">Ülke arz–talep dengesi</summary>
            <table className="mt-1 w-full text-xs"><thead><tr className="text-left text-muted"><th>Kaynak</th><th className="text-right">Arz</th><th className="text-right">Talep</th><th className="text-right">Denge</th></tr></thead>
              <tbody>{eco.now.resources.filter((r) => r.public).map((r) => <tr key={r.key} className="border-t"><td>{r.label} ({r.unit})</td><td className="text-right tabular-nums">{fmt(r.supply)}</td><td className="text-right tabular-nums">{fmt(r.demand)}</td><td className={cls('text-right tabular-nums', r.balance < -0.01 ? 'text-rose-600' : '')}>{fmt(r.balance)}</td></tr>)}</tbody></table>
            <p className="mt-1 text-[11px] text-muted">Değerler simülasyon modelinin hesaplamasıdır; başlangıç değerleri kaynaklı ya da varsayım olarak işaretlenmiştir.</p>
          </details>
        </Section>
      )}

      {isLeader && (
        <Section title="Alt sektörler" icon="kullanicilar">
          <ul className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
            {(org.subsectors || []).filter((s: any) => s.enabled).map((s: any) => {
              const voted = openDrafts.some((d: any) => d.votes.some((v: any) => v.subsector_id === s.id));
              return <li key={s.id} className="flex justify-between gap-2 border-b py-1"><span>{s.name}{s.represented_by && !s.members ? <span className="text-xs text-muted"> (temsil: {s.represented_by})</span> : null}</span><span className="text-xs text-muted">{s.members} kişi{voted ? ' · oy verdi' : ''}</span></li>;
            })}
          </ul>
        </Section>
      )}

      {(org.stage_decisions || []).length > 0 && (
        <Section title="Bu aşamada diğer aktörlerin kararları" icon="zincir">
          <ul className="space-y-1 text-sm">{org.stage_decisions.filter((d: any) => d.role !== role).map((d: any, i: number) => <li key={i} className="flex justify-between gap-2"><span><b>{names[d.role]}</b>: {d.title}</span><Badge color={outcomeText(d)[1]}>{outcomeText(d)[0]}</Badge></li>)}</ul>
        </Section>
      )}

      {(org.history || []).length > 0 && (
        <details className="rounded-card border border-line bg-white p-4 shadow-card">
          <summary className="cursor-pointer font-display text-lg font-bold">Geçmiş aşamalar</summary>
          <ul className="mt-2 space-y-1 text-sm">
            {org.history.map((h: any) => (
              <li key={h.stage_key}><span className="text-muted">{h.title}:</span> {h.decision ? <>{h.decision.title} <Badge color={outcomeText(h.decision)[1]}>{outcomeText(h.decision)[0]}</Badge></> : 'karar yok'}
                {h.joint && <span className="text-xs text-muted"> · ortak destek {h.joint.support_count}/{h.joint.required_count}</span>}
                {h.proposals > 0 && <span className="text-xs text-muted"> · {h.proposals} alt sektör önerisi</span>}</li>
            ))}
          </ul>
        </details>
      )}

      {eco && (
        <details className="rounded-card border border-line bg-white p-4 shadow-card">
          <summary className="cursor-pointer font-display text-lg font-bold">Ülke göstergeleri</summary>
          <div className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
            {eco.now.indicators.map((i) => <div key={i.key} className="flex justify-between gap-2 border-b py-1"><span>{i.label}{i.assumption && <span className="text-[10px] text-amber-700"> (varsayım)</span>}</span><span className="tabular-nums">{fmt(i.value)} {i.unit} <Delta v={i.delta} /></span></div>)}
          </div>
        </details>
      )}
    </div>
  );
}
