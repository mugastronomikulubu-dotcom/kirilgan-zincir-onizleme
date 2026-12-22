'use client';
// Alt sektör ve lider ekranları (tek uygulama, role göre değişen ekran).
// Veri: get_participant_state (aşama metni, gizli bilgi, istikrar), get_org_state (alt sektör/lider verisi),
// get_public_org (ekonomi; kişisel veri içermez). Tüm yetki denetimleri sunucudadır; bu bileşen yalnızca gösterir.
//
// Deneyim yapısı (2. sürüm): ekran sekmelere bölünür ve her an tek bir "şimdi yapmanız gereken" görevi öne çıkar.
//   Görevim / Masa  → görev, bu krizdeki adımlar, karar durumu, rol
//   Kriz            → ne oldu, kaynaklar (sade dille), göstergeler, gizli bilgi
//   Seçenekler      → her seçeneğin ne olduğu, amacı, artı/eksi, kaynak ve aktör etkisi; öneri / taslak açma
//   Müzakere        → öneri panosu, türlerine göre ayrılmış mesajlar, mesaj yazma
//   Karar           → karar süreci zaman çizelgesi, onay talepleri, taslak oylaması, sonuç, geçmiş
//   Ekip (lider)    → alt sektörler ve üretim durumu
// Sunucu çağrıları (act) ve kuralları önceki sürümle birebir aynıdır.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Badge, Bar, Btn, Countdown, Delta, Notice, Paragraphs, cls, inputCls, stageLabel } from './ui';
import { ROLES, ROLE_LABELS, type Role } from '@/lib/types';
import { describeEffect, fmt, type ActivityState } from '@/lib/economy';
import type { OrgEcon } from '@/lib/orgEcon';
import { outcomeText } from './ParticipantView';
import { KzLogo } from './Brand';
import { ActorMark, ActorTag, Icon, SupportMeter, ACTOR_BG, ACTOR_TEXT, type IconName } from './kimlik';
import { StageProgress } from './AsamaIzi';
import { ACTOR_GUIDE, RESOURCE_GUIDE, INDICATOR_GUIDE, MSG_GUIDE, GLOSSARY } from '@/lib/aktorler';
import { DecisionTimeline, InfoTip, MessageItem, MsgKindChip, Panel, Pill, StepTrack, TabBar, TaskHero, Term, Unit, Welcome, TONE, type Step, type Tab, type TLStep, type TaskTone } from './katilim/Parcalar';

type Act = (rpc: string, args: Record<string, any>, ok: string) => Promise<boolean>;

const GOV_MODE: Record<string, [string, string]> = {
  tek: ['Ana aktör kendi karar verir', 'Bu kararı ana aktörünüz kendi içinde verir; başka aktörün onayı gerekmez.'],
  onayli: ['Seçeneğe göre onay gerekir', 'Bazı seçenekler başka bir ana aktörü doğrudan etkiler; o aktör onaylamadan uygulanmaz. Seçenek kartında belirtilir.'],
  uzlasi: ['Etkilenen aktörlerin uzlaşısı gerekir', 'Bu karar birden çok aktörü etkiler. Diğer aktörlerin görüşünü almanız ve uzlaşmayı gözetmeniz beklenir.'],
};
const SENDABLE_KINDS = ['gorus', 'destek', 'itiraz', 'talep', 'mesaj'] as const;
const prefersReduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function lsGet(k: string) { try { return localStorage.getItem(k); } catch { return null; } }
function lsSet(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* özel tarama */ } }


/** Model etkisinin katılımcıya yönelik sade anlatımı (yalnızca metin; hesaplamayı etkilemez). */
function plainEffect(e: any, eco?: any): { text: string; dir: 'up' | 'down' | 'none' } {
  const al = (k: string) => (eco?.activities.find((a: any) => a.key === k)?.label || k).toLocaleLowerCase('tr-TR');
  const r = (k: string) => eco?.resources.find((x: any) => x.key === k);
  const rl = (k: string) => (r(k)?.label || k).toLocaleLowerCase('tr-TR');
  const u = (k: string) => r(k)?.unit || '';
  const when = `${e.delay ? ` (${e.delay} dönem sonra` : ''}${e.duration ? `${e.delay ? ', ' : ' ('}${e.duration} dönem sürer` : ''}${e.delay || e.duration ? ')' : ''}`;
  const sgn = (v: number) => (v > 0 ? 'up' : v < 0 ? 'down' : 'none') as 'up' | 'down' | 'none';
  const ad = (v: number) => (v > 0 ? 'artar' : 'azalır');
  const n = (v: number) => fmt(Math.abs(Number(v) || 0));
  switch (e.op) {
    case 'capacity': return { dir: sgn(e.delta), text: `${al(e.activity)} kapasitesi ${n(e.delta)} birim ${ad(e.delta)}${when}` };
    case 'level': return { dir: sgn(e.pct), text: `${al(e.activity)} üretimi %${n(e.pct)} ${ad(e.pct)}${when}` };
    case 'efficiency': return { dir: 'up', text: `${al(e.activity)} aynı işi %${n(e.pct)} daha az ${rl(e.input)} ile yapar${when}` };
    case 'import': return { dir: sgn(e.amount), text: `${rl(e.resource)} ithalatı ${n(e.amount)} ${u(e.resource)} ${ad(e.amount)}${when}` };
    case 'export': return { dir: sgn(e.amount), text: `${rl(e.resource)} ihracatı ${n(e.amount)} ${u(e.resource)} ${ad(e.amount)}${when}` };
    case 'demand': { const v = e.pct ? Number(e.pct) : Number(e.amount); return { dir: sgn(-v), text: `${rl(e.resource)} ihtiyacı${e.sector ? ` (${e.sector})` : ''} ${e.pct ? `%${n(e.pct)}` : `${n(e.amount)} ${u(e.resource)}`} ${ad(v)}${when}` }; }
    case 'storage': return { dir: 'up', text: `depodan ${n(e.amount)} ${u(e.resource)} ${rl(e.resource)} kullanılır${when}` };
    case 'indicator': return { dir: sgn(e.delta), text: `${eco?.indicators.find((i: any) => i.key === e.key)?.label || e.key} ${n(e.delta)} ${ad(e.delta)}${when}` };
    case 'new_activity': return { dir: 'up', text: `yeni faaliyet devreye girer: ${e.activity?.label || ''}${when}` };
  }
  return { dir: 'none', text: describeEffect(e, eco) };
}
/* ------------------------------------------------------------ Seçenek ayrıntısı */
function OptionBody({ o, names, eco, affected, prompt }: { o: any; names: Record<string, string>; eco?: OrgEcon | null; affected: string[]; prompt?: string }) {
  const d = o.details || {};
  const has = (v: any) => v !== undefined && v !== null && String(v).trim() !== '';
  const econ = Array.isArray(o.econ) ? o.econ.map((e: any) => { const p = plainEffect(e, eco?.eco); return { ...p, text: p.text.charAt(0).toLocaleUpperCase('tr-TR') + p.text.slice(1) + (e.note ? ` (${e.note})` : '') }; }) : [];
  const resRows: [string, any][] = ([['Enerji ve su', d.energy_water], ['Üretim kapasitesi', d.capacity_effect], ['Kaynak ihtiyacı', d.resource_need], ['Çevre', d.environment]] as [string, any][]).filter(([, v]) => has(v));
  const approvers: string[] = o.needs_approval_from || [];
  const Block = ({ icon, title, tone, children }: { icon: IconName; title: string; tone?: string; children: ReactNode }) => (
    <div className={cls('rounded-xl p-3', tone || 'bg-slate-50')}>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600"><Icon name={icon} className="h-4 w-4" />{title}</div>
      <div className="text-[15px] leading-snug text-slate-800">{children}</div>
    </div>
  );
  return (
    <div className="kz-fade mt-3 grid gap-2 sm:grid-cols-2">
      <Block icon="bilgi" title="Ne anlama geliyor?"><p>{o.description || o.title}</p>{has(o.implementation) && <p className="mt-1 text-sm text-slate-600">{o.implementation}</p>}{has(o.requirements) && <p className="mt-1 text-sm text-slate-600"><b>Gerekenler:</b> {o.requirements}</p>}</Block>
      <Block icon="hedef" title="Hangi sorunu çözmeyi amaçlıyor?">{has(o.rationale) ? o.rationale : prompt ? <>Krizin sorusuna bir yanıt: <i>“{prompt}”</i></> : <span className="text-muted">Kurguda ayrıca belirtilmemiş.</span>}</Block>
      <Block icon="oy" title="Olası avantajlar" tone="bg-leaf-50">{has(o.advantages) ? o.advantages : <span className="text-muted">Kurguda ayrıca belirtilmemiş; sonuçlara bakın.</span>}</Block>
      <Block icon="uyari" title="Olası dezavantajlar ve riskler" tone="bg-coral-50">
        <ul className="space-y-0.5">{has(o.risks) && <li>{o.risks}</li>}{has(d.uncertainty) && d.uncertainty !== o.risks && <li><b>Belirsizlik:</b> {d.uncertainty}</li>}{!has(o.risks) && !has(d.uncertainty) && <li className="text-muted">Belirtilmemiş.</li>}</ul>
      </Block>
      {(has(o.short_term) || has(o.long_term)) && (
        <Block icon="saat" title="Olası sonuçlar">
          <ul className="space-y-0.5">{has(o.short_term) && <li><b>Kısa vadede:</b> {o.short_term}</li>}{has(o.long_term) && <li><b>Uzun vadede:</b> {o.long_term}</li>}</ul>
        </Block>
      )}
      <Block icon="damla" title="Kaynaklara etkisi" tone="bg-accent-50">
        {(has(d.cost) || has(d.duration_periods)) && <p className="mb-1 flex flex-wrap gap-1.5">{has(d.cost) && <Pill tone="blue">Maliyet {fmt(Number(d.cost))} <span className="font-normal">(sim. birimi)</span></Pill>}{has(d.duration_periods) && <Pill tone="blue">{Number(d.duration_periods) > 0 ? `${d.duration_periods} dönemde devreye girer` : 'Hemen etkili'}</Pill>}</p>}
        {resRows.length > 0 && <dl className="space-y-0.5 text-sm">{resRows.map(([k, v]) => <div key={k}><dt className="inline font-semibold">{k}: </dt><dd className="inline">{String(v)}</dd></div>)}</dl>}
        {econ.length > 0 && <><div className="mt-1.5 text-xs font-semibold text-accent-800">Bu karar seçilirse simülasyonda ne değişir?</div><ul className="mt-0.5 space-y-0.5 text-sm">{econ.map((t: any, i: number) => <li key={i} className="flex gap-1.5"><span aria-hidden className={cls('font-bold', t.dir === 'up' ? 'text-leaf-700' : t.dir === 'down' ? 'text-coral-700' : 'text-muted')}>{t.dir === 'up' ? '▲' : t.dir === 'down' ? '▼' : '•'}</span><span>{t.text}</span></li>)}</ul><p className="mt-1 text-[11px] text-muted">▲ / ▼ değerin yönünü gösterir; iyi ya da kötü olduğu bağlama göre değişir.</p></>}
        {!resRows.length && !econ.length && !has(d.cost) && <span className="text-muted">Belirtilmemiş.</span>}
      </Block>
      <Block icon="zincir" title="Diğer aktörlere etkisi" tone="bg-brand-50">
        {has(o.effects_on_others) && <p>{o.effects_on_others}</p>}
        {affected.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1.5">{affected.map((r) => <span key={r} className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 text-xs font-semibold ring-1 ring-line"><ActorMark role={r} size="sm" className="!h-5 !w-5 [&>svg]:!h-3 [&>svg]:!w-3" />{names[r]}</span>)}</div>}
        {approvers.length > 0 && <p className="mt-2 rounded-lg bg-amber-100/70 p-2 text-sm text-amber-900"><Icon name="kilit" className="mr-1 inline h-4 w-4 align-[-3px]" />Bu seçenek <b>{approvers.map((r) => names[r] || r).join(', ')}</b> onaylamadan uygulanmaz. <Term k="Onay talebi">Nasıl işler?</Term></p>}
      </Block>
    </div>
  );
}
// Eski adla dışa aktarım (başka modüller kullanıyorsa kırılmasın).
export function OptionDetail({ o, names, eco }: { o: any; names: Record<string, string>; eco?: OrgEcon | null }) { return <OptionBody o={o} names={names} eco={eco} affected={[]} />; }

/* ------------------------------------------------------------ Kaynak satırı */
/* Kompakt kaynak satırı: tek bakışta durum + krizle ilişkisi; ayrıntı (mevcut/ihtiyaç/fark, tanım) açılır. */
function ResourceRow({ r, base, users, names, mine }: { r: any; base?: any; users: string[]; names: Record<string, string>; mine: boolean }) {
  const g = RESOURCE_GUIDE[r.key];
  const short = r.balance < -0.01;
  const pct = r.demand > 0 ? Math.round((Math.min(r.supply, r.demand) / r.demand) * 100) : 100;
  const mild = short && pct >= 97;
  const ch = base && base.supply > 0 ? Math.round(((r.supply - base.supply) / base.supply) * 100) : 0;
  const rel = short
    ? <>İhtiyacın <b>%{pct}</b>'i karşılanıyor{users.length > 0 && <>; bu kaynağı kullanan {users.map((u) => names[u]).join(', ')} üretimi yavaşlar</>}.</>
    : <>İhtiyaç karşılanıyor{ch !== 0 && <>; arz başlangıca göre <b>{ch > 0 ? '+' : ''}%{ch}</b></>}.</>;
  return (
    <details className={cls('group rounded-xl border bg-white', short && !mild ? 'border-coral-200' : short ? 'border-amber-200' : 'border-line')}>
      <summary className="flex cursor-pointer list-none items-start gap-3 p-3 [&::-webkit-details-marker]:hidden">
        <span className={cls('mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-lg', short ? 'bg-coral-100 text-coral-700' : 'bg-leaf-50 text-leaf-700')}><Icon name={(g?.icon || 'katman') as IconName} className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><b className="leading-tight">{r.label}</b>{short ? (mild ? <Pill tone="amber" icon="uyari">Küçük açık</Pill> : <Pill tone="red" icon="uyari">Açık</Pill>) : <Pill tone="green" icon="oy">Yeterli</Pill>}{mine && <span className="text-[11px] font-semibold text-accent-700">aktörünüzün izlediği</span>}</span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${r.label}: ihtiyacın yüzde ${pct}'i karşılanıyor`}><span className={cls('kz-grow block h-full rounded-full', short && !mild ? 'bg-coral-500' : short ? 'bg-amber-500' : 'bg-leaf-500')} style={{ width: `${pct}%` }} /></span>
          <span className="mt-1 block text-[13px] text-slate-700">{rel}</span>
        </span>
        <Icon name="ok" className="mt-1 h-4 w-4 flex-none rotate-90 text-muted transition group-open:-rotate-90" />
      </summary>
      <div className="border-t border-line px-3 pb-3 pt-2 text-sm">
        <div className="grid grid-cols-3 gap-1 text-center">
          <div><div className="text-[11px] text-muted"><Term k="Arz">Mevcut</Term></div><div className="font-display text-base font-bold tabular-nums">{fmt(r.supply)}</div></div>
          <div><div className="text-[11px] text-muted"><Term k="Talep">İhtiyaç</Term></div><div className="font-display text-base font-bold tabular-nums">{fmt(r.demand)}</div></div>
          <div><div className="text-[11px] text-muted"><Term k="Açık">Fark</Term></div><div className={cls('font-display text-base font-bold tabular-nums', short ? 'text-coral-700' : 'text-leaf-700')}>{r.balance > 0 ? '+' : ''}{fmt(r.balance)}</div></div>
        </div>
        <div className="mt-1 text-center text-[11px] text-muted">Birim: <Unit u={r.unit} /></div>
        {g && <p className="mt-2 text-slate-700"><b>Nedir?</b> {g.what} <b>Neden önemli?</b> {g.why}</p>}
        {users.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted">Kullanan: {users.map((u) => <span key={u} className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 font-semibold text-ink ring-1 ring-line"><span className={cls('h-2 w-2 rounded-full', ACTOR_BG[u])} />{names[u]}</span>)}</div>}
      </div>
    </details>
  );
}

function ActivityRow({ a, eco }: { a: ActivityState; eco: OrgEcon }) {
  const base = eco.base.activities.find((x) => x.key === a.key);
  const rl = (k: string) => eco.eco.resources.find((r) => r.key === k);
  const out = a.output_resource ? rl(a.output_resource) : null;
  const pct = base && base.output ? Math.round((a.output / base.output) * 100) : 100;
  return (
    <div className="rounded-xl border border-line bg-white p-3 text-sm">
      <div className="flex items-start justify-between gap-2"><b>{a.label}{a.added && <Badge color="blue"> yeni</Badge>}</b><span className={cls('font-display text-base font-bold tabular-nums', pct < 98 ? 'text-coral-700' : pct > 102 ? 'text-leaf-700' : 'text-ink')}>%{pct}</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={cls('h-full rounded-full', pct < 98 ? 'bg-coral-500' : 'bg-leaf-500')} style={{ width: `${Math.min(100, pct)}%` }} /></div>
      <div className="mt-1 text-xs text-slate-600">{out ? <>Üretim: <b className="text-ink">{fmt(a.output)}</b> {out.unit} {out.label.toLowerCase()} · </> : null}başlangıca göre</div>
      {a.limited_by && <p className="mt-1 text-xs font-medium text-coral-700"><Icon name="uyari" className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />{rl(a.limited_by)?.label || a.limited_by} yetersiz olduğu için üretim düştü.</p>}
    </div>
  );
}

/* ------------------------------------------------------------ Ana bileşen */
export default function OrgView({ ps, org, eco, act, busy }: { ps: any; org: any; eco: OrgEcon | null; act: Act; busy: boolean }) {
  const role = org.role as Role;
  const names: Record<string, string> = ps?.role_names || ROLE_LABELS;
  const isLeader = org.kind === 'lider';
  const open = org.session.status === 'running' && org.session.stage_status === 'open';
  const opts: any[] = org.options || [];
  const optTitle = (k: string) => opts.find((o) => o.key === k)?.title || k;
  const stage = ps?.stage;
  const stageKey: string = org.session.stage_key || stage?.key || 'yok';
  const sess: string = ps?.session_id || 'x';
  const isDecisionStage = !!stage && opts.length > 0;
  const guide = ACTOR_GUIDE[role];

  const [tab, setTab] = useState<string>('gorev');
  const [sel, setSel] = useState<string | null>(null);
  const [why, setWhy] = useState('');
  const [msg, setMsg] = useState({ kind: 'gorus', body: '', target: '' });
  const [msgFilter, setMsgFilter] = useState('hepsi');
  const [vote, setVote] = useState<Record<string, string>>({});
  const [draftNote, setDraftNote] = useState('');
  const [draftOpt, setDraftOpt] = useState('');
  const [ans, setAns] = useState<Record<string, any>>(org.assessment?.answers || {});
  const [welcome, setWelcome] = useState(false);
  const [seen, setSeen] = useState(false);
  const rulesKey = `kz_kural_${sess}_${isLeader ? 'l' : 'a'}`;
  const [seenRules, setSeenRules] = useState(false);
  useEffect(() => { setSeenRules(!!lsGet(rulesKey)); }, [rulesKey]);
  const welcomeKey = `kz_hg_${sess}_${isLeader ? 'lider' : org.subsector?.id || 'alt'}`;
  const seenKey = `kz_gor_${sess}_${isLeader ? 'l' : 'a'}_${stageKey}`;
  useEffect(() => { if (ps && !lsGet(welcomeKey)) setWelcome(true); }, [ps, welcomeKey]);
  useEffect(() => { setSeen(!!lsGet(seenKey)); }, [seenKey]);
  const closeWelcome = useCallback(() => { lsSet(welcomeKey, '1'); setWelcome(false); }, [welcomeKey]);

  const go = useCallback((t: string) => {
    setTab(t);
    if (t === 'kriz') { lsSet(seenKey, '1'); setSeen(true); }
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: prefersReduced() ? 'auto' : 'smooth' });
  }, [seenKey]);

  const activeProps = (org.proposals || []).filter((p: any) => !p.withdrawn);
  const byOption = useMemo(() => {
    const m = new Map<string, any[]>();
    for (const p of activeProps) m.set(p.option_key, [...(m.get(p.option_key) || []), p]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [activeProps]);
  const maxProps = Math.max(1, ...byOption.map(([, l]) => l.length));
  const openDrafts = (org.drafts || []).filter((d: any) => d.status === 'acik');
  const sentDrafts = (org.drafts || []).filter((d: any) => d.status === 'iletildi');
  const myDecision = (org.stage_decisions || []).find((d: any) => d.role === role);
  const myDecDetail = ps?.my_decision && (!myDecision || ps.my_decision.option_key === myDecision.option_key) ? ps.my_decision : null;
  const messages: any[] = org.messages || [];
  const objections = messages.filter((m) => m.kind === 'itiraz');
  const incoming = messages.filter((m) => m.target_role === role);
  const myProp = activeProps.find((p: any) => p.mine);
  const myMsgs = messages.filter((m) => m.mine);
  const liveDrafts = openDrafts.filter((d: any) => d.kind !== 'onay' || (org.approvals || []).some((a: any) => a.id === d.approval_id));
  const voteNeeded = !isLeader && open ? liveDrafts.find((d: any) => !d.votes.some((v: any) => v.subsector_id === org.subsector?.id)) : null;
  const votedAll = !isLeader && liveDrafts.length > 0 && !voteNeeded;
  const need = org.need || null;
  const approvals: any[] = org.approvals || [];
  const affected: string[] = org.governance?.affected || [];
  const bestDraft = openDrafts.filter((d: any) => d.kind === 'karar').map((d: any) => ({ d, sup: d.votes.filter((v: any) => v.support).length })).sort((a: any, b: any) => b.sup - a.sup)[0];
  const readyDraft = isLeader ? openDrafts.find((d: any) => d.votes.filter((v: any) => v.support).length >= (need?.required ?? 1e9) && (need?.required ?? 0) > 0) : null;

  const myActs: ActivityState[] = useMemo(() => {
    if (!eco) return [];
    const keys: string[] = org.subsector?.profile?.activities || [];
    if (isLeader) return eco.now.activities.filter((a) => a.role === role);
    return eco.now.activities.filter((a) => (keys.length ? keys.includes(a.key) : false) || (a.subsector === org.subsector?.key && a.role === role));
  }, [eco, org, isLeader, role]);

  /* Kaynaklar: açık verenler önce, sonra aktörün izlediği kaynaklar (en çok 6). */
  const resources = useMemo(() => {
    if (!eco) return [] as { r: any; users: string[] }[];
    const pub = eco.now.resources.filter((r) => r.public !== false);
    const pick = [...pub.filter((r) => r.balance < -0.01).sort((a, b) => a.balance / Math.max(1, a.demand) - b.balance / Math.max(1, b.demand)),
      ...guide.resources.map((k) => pub.find((r) => r.key === k)).filter(Boolean) as any[]];
    const uniq: any[] = []; for (const r of pick) if (!uniq.some((u) => u.key === r.key)) uniq.push(r);
    return uniq.slice(0, 6).map((r) => ({ r, users: [...new Set(eco.now.activities.filter((a) => a.inputs?.[r.key]).map((a) => a.role).filter(Boolean) as string[])] }));
  }, [eco, guide]);

  /* ---------------- Şimdi yapmanız gereken */
  type Task = { icon: IconName; title: string; text?: ReactNode; why?: ReactNode; next?: ReactNode; cta?: string; tab?: string; tone?: TaskTone };
  const task: Task = (() => {
    if (org.session.status === 'finished') return { icon: 'hedef', tone: 'done', title: 'Simülasyon tamamlandı', text: 'Kararların sonucunu ve ülke göstergelerini inceleyebilirsiniz.', tab: 'karar', cta: 'Sonuçlara bak' };
    if (org.assessment && !org.assessment.answers && !isLeader) return { icon: 'lider', title: 'Liderlik değerlendirmesini yanıtlayın', text: 'Birkaç kısa soru. Aşağıda, bu ekranda yanıtlayabilirsiniz.', why: 'Ana aktörünüzün lideri bu yanıtlara göre belirlenecek.', next: 'Yönetici lideri atayınca adı ekranınızda görünür.' };
    if (!stage) return { icon: 'saat', tone: 'wait', title: 'Simülasyonun başlamasını bekleyin', text: 'Yönetici ilk aşamayı açtığında ekranınız kendiliğinden güncellenir; sayfayı yenilemenize gerek yok.', why: 'Herkes aynı anda başlar.', next: 'Önce kısa bir başlangıç bilgilendirmesi gelecek.', cta: 'Rolümü tanıyayım', tab: '__rol' };
    if (stage.type === 'intro') return { icon: 'bayrak', title: 'Başlangıç bilgilendirmesini okuyun', text: 'Ülkenin ve gıda zincirinin bugünkü durumu. Bu aşamada karar alınmaz.', why: 'Krizlerde neyin değiştiğini anlamak için başlangıç noktasını bilmelisiniz.', next: 'Yönetici ilk krizi açınca görevleriniz burada belirecek.', cta: 'Durumu incele', tab: 'kriz' };
    if (stage.type === 'final') return { icon: 'hedef', tone: 'done', title: 'Sonuçları inceleyin', text: 'Sonuç bölümü açıldı. Kararlarınızın ülkeye etkisini görün.', cta: 'Sonuçlara bak', tab: 'karar' };
    if (!isDecisionStage) return { icon: 'bilgi', tone: 'wait', title: 'Bu aşamada ana aktörünüzün kararı yok', text: 'Krizi okuyun ve müzakereyi izleyin; diğer aktörlere görüş yazabilirsiniz.', cta: 'Krizi incele', tab: 'kriz' };
    if (myDecision) {
      const [ot] = outcomeText(myDecision);
      const pend = myDecision.status === 'pending_approval';
      const o = myDecision.outcome || '';
      if (!pend && (o === 'rejected' || myDecision.status === 'rejected_revote')) return { icon: 'carpi', tone: 'fail', title: myDecision.status === 'rejected_revote' ? 'Karar reddedildi: yeniden karar verilecek' : 'Karar reddedildi', text: <><b>{myDecision.title || optTitle(myDecision.option_key)}</b> · {ot}</>, why: 'Kararın etkilediği ana aktör onay vermedi ya da süre içinde yanıtlamadı.', next: myDecision.status === 'rejected_revote' ? 'Lideriniz yeni bir taslak açacak; Görevim ekranında oy vermeniz istenecek.' : 'Bu krizde bu karar uygulanmadı. Yönetici sonraki krizi açınca yeni görevleriniz burada belirir.', cta: 'Nedenini gör', tab: 'karar' };
      if (!pend && (o.startsWith('fallback') || o === 'timeout_default')) return { icon: 'uyari', tone: 'alt', title: 'Alternatif karar uygulandı', text: <><b>{myDecision.title || optTitle(myDecision.option_key)}</b> · {ot}</>, why: o === 'timeout_default' ? 'Süre dolduğu için kurgudaki varsayılan karar uygulandı.' : 'İlgili aktör onaylamadığı için kurgudaki alternatif uygulandı.', next: 'Yönetici sonraki krizi açınca yeni görevleriniz burada belirir.', cta: 'Karar sürecini gör', tab: 'karar' };
      return { icon: pend ? 'kilit' : 'kalkan', tone: pend ? 'approval' : 'done', title: pend ? 'Karar diğer aktörlerin onayını bekliyor' : 'Ortak karar iletildi', text: <><b>{myDecision.title || optTitle(myDecision.option_key)}</b> · {ot}</>, why: pend ? 'Seçilen karar başka bir ana aktörü doğrudan etkilediği için onun onayı gerekiyor.' : 'Ana aktörünüzün bu krizdeki kararı kesinleşti.', next: 'Diğer aktörlerin kararları ve göstergeler güncellenir; yönetici sonraki krizi açar.', cta: 'Karar sürecini gör', tab: 'karar' };
    }
    if (!open) return { icon: 'saat', tone: 'wait', title: 'Aşama kapandı', text: 'Bu aşamada yeni öneri ve oy alınmıyor. Yöneticinin sonraki adımı açmasını bekleyin.', cta: 'Karar durumunu gör', tab: 'karar' };
    if (isLeader) {
      if (approvals.some((a) => !openDrafts.some((d: any) => d.kind === 'onay' && d.approval_id === a.id))) return { icon: 'zil', tone: 'alert', title: 'Size gelen onay talebini yanıtlayın', text: 'Başka bir aktörün kararı sizin onayınızı bekliyor. Süre dolarsa varsayılan uygulanır.', why: 'Kararı sizin aktörünüzü doğrudan etkiliyor.', next: 'Onay ya da ret taslağı açarsınız; alt sektörleriniz oylar, siz iletirsiniz.', cta: 'Onay taslağı aç', tab: 'karar' };
      if (readyDraft) return { icon: 'kalkan', title: 'Taslak yeterli desteği aldı: kararı iletin', text: <>Destek eşiği (<b>{need?.required}</b>) aşıldı. Kararı iletince kilitlenir.</>, why: 'Alt sektörlerin çoğunluğu taslağı destekliyor.', next: 'Karar simülasyona uygulanır; onay gerekiyorsa ilgili aktöre gider.', cta: 'Karara git', tab: 'karar' };
      if (openDrafts.length) return { icon: 'oy', tone: 'wait', title: 'Alt sektörlerin oylarını bekleyin', text: <>Oylamadaki taslak: destek <b>{bestDraft?.sup ?? 0}</b> / {need?.required ?? '–'}. İtirazlara müzakerede yanıt verebilirsiniz.</>, why: 'Tek başınıza karar veremezsiniz; eşik kadar destek gerekir.', next: 'Eşik aşılınca “Ortak kararı ilet” düğmesi açılır.', cta: 'Oylamayı izle', tab: 'karar' };
      if (activeProps.length) return { icon: 'katman', title: 'Önerileri değerlendirip taslak açın', text: <><b>{activeProps.length}</b> alt sektör önerisi var{byOption.length > 1 ? <>, <b>{byOption.length}</b> farklı seçenek</> : ''}. İtirazları da okuyun.</>, why: 'Ortak kararın alt sektörlerin önerilerine dayanması beklenir.', next: 'Taslak açınca alt sektörleriniz oy verir.', cta: 'Seçeneklere git', tab: 'secenek' };
      return { icon: 'saat', tone: 'wait', title: 'Alt sektör önerilerini bekleyin', text: 'Bu sırada krizi ve seçenekleri inceleyin; diğer aktörlerin liderlerine mesaj yazabilirsiniz.', why: 'Taslağın önerilere dayanması beklenir.', next: 'Öneriler geldikçe Masa ekranında görünür.', cta: 'Krizi incele', tab: 'kriz' };
    }
    if (voteNeeded) return { icon: 'oy', tone: 'alert', title: 'Ortak karar taslağına oy verin', text: <>Lideriniz <b>{voteNeeded.kind === 'karar' ? optTitle(voteNeeded.option_key) : 'bir onay talebine yanıt'}</b> için taslak açtı.</>, why: <>Taslak ancak en az <b>{need?.required ?? '–'}</b> alt sektör desteklerse iletilebilir.</>, next: 'Destek eşiği aşılırsa lider kararı iletir; aşılmazsa yeni taslak açılabilir.', cta: 'Oy ver', tab: 'karar' };
    if (votedAll) return { icon: 'saat', tone: 'wait', title: 'Oyunuz kaydedildi, sonucu bekleyin', text: 'Diğer alt sektörler oy veriyor. Oyunuzu süre bitene kadar değiştirebilirsiniz.', why: 'Lider kararı ancak eşik kadar destekle iletebilir.', next: 'Karar iletilince Karar sekmesinde sonucu görürsünüz.', cta: 'Oylamayı izle', tab: 'karar' };
    if (!myProp && !seen) return { icon: 'kirik', title: 'Önce krizi inceleyin', text: 'Ne olduğunu, hangi kaynağın azaldığını ve sizi nasıl etkilediğini 1 dakikada görün.', why: 'Seçenekleri değerlendirmek için krizi anlamak gerekir.', next: 'Ardından seçenekleri karşılaştırıp önerinizi vereceksiniz.', cta: 'Krizi incele', tab: 'kriz' };
    if (!myProp) return { icon: 'katman', title: 'Bir seçenek önerin', text: 'Seçenekleri karşılaştırın; alt sektörünüz için en uygun olanı gerekçesiyle önerin.', why: 'Lider ortak karar taslağını alt sektörlerin önerilerine bakarak hazırlar.', next: 'Öneriniz lidere ve diğer alt sektörlere görünür; lider taslak açınca oy vermeniz istenir.', cta: 'Seçeneklere git', tab: 'secenek' };
    return { icon: 'mesaj', tone: 'wait', title: 'Liderin taslağını bekleyin', text: <>Alt sektörünüzün önerisi kayıtlı: <b>{optTitle(myProp.option_key)}</b>. Bu sırada müzakereye katılın.</>, why: 'Görüş ve itirazlarınız liderin taslağı hazırlamasına yardım eder.', next: 'Lider taslak açınca burada “Oy verin” görevi belirir.', cta: 'Müzakereye katıl', tab: 'muzakere' };
  })();

  /* ---------------- Bu krizdeki adımlar */
  const steps: Step[] = isLeader ? [
    { key: 'kriz', label: 'Krizi oku', state: seen || activeProps.length || openDrafts.length || myDecision ? 'done' : 'current' },
    { key: 'secenek', label: 'Önerileri incele', state: openDrafts.length || myDecision || (activeProps.length && tab !== 'gorev' && seen) ? 'done' : activeProps.length ? 'current' : 'todo' },
    { key: 'secenek2', label: 'Taslak aç', state: openDrafts.some((d: any) => d.kind === 'karar') || myDecision ? 'done' : activeProps.length && seen ? 'current' : 'todo' },
    { key: 'karar', label: 'Destek topla', state: myDecision || readyDraft ? 'done' : openDrafts.length ? 'wait' : 'todo' },
    { key: 'karar2', label: 'İlet', state: myDecision ? 'done' : readyDraft ? 'current' : 'todo' },
  ] : [
    { key: 'kriz', label: 'Krizi incele', state: seen || myProp || myDecision ? 'done' : 'current' },
    { key: 'secenek', label: 'Önerini ver', state: myProp || myDecision ? 'done' : seen ? 'current' : 'todo' },
    { key: 'muzakere', label: 'Müzakere', state: myMsgs.length ? 'done' : myProp && !openDrafts.length && !myDecision ? 'current' : 'todo', optional: true },
    { key: 'karar', label: 'Oy ver', state: myDecision || votedAll ? 'done' : voteNeeded ? 'current' : 'todo' },
    { key: 'karar2', label: 'Sonuç', state: myDecision && myDecision.status !== 'pending_approval' ? 'done' : myDecision ? 'wait' : 'todo' },
  ];

  /* ---------------- Karar süreci */
  const timeline: TLStep[] = (() => {
    const t: TLStep[] = [];
    const anyDraft = openDrafts.length > 0 || sentDrafts.length > 0;
    t.push({ key: 'oneri', label: 'Alt sektör önerileri toplanıyor', state: activeProps.length || anyDraft || myDecision ? 'done' : open ? 'current' : 'todo', detail: activeProps.length ? `${activeProps.length} öneri · ${byOption.length} farklı seçenek` : 'Henüz öneri yok.' });
    const sent = sentDrafts.find((d: any) => d.kind === 'karar');
    t.push({ key: 'taslak', label: 'Ortak değerlendirme: taslak oylamada', state: myDecision ? 'done' : openDrafts.some((d: any) => d.kind === 'karar') ? 'current' : 'todo',
      detail: sent ? `${optTitle(sent.option_key)} · destek ${sent.support_count} (eşik ${sent.required_count})` : bestDraft ? <>{optTitle(bestDraft.d.option_key)} · destek <b>{bestDraft.sup}</b> (eşik {need?.required ?? "–"})</> : 'Lider taslak açınca alt sektörler oy verir.' });
    t.push({ key: 'ilet', label: 'Lider ortak kararı iletti', state: myDecision ? 'done' : 'todo', detail: myDecision ? (myDecision.title || optTitle(myDecision.option_key)) : 'Destek eşiği aşılınca lider iletebilir.' });
    const aps: any[] = myDecDetail?.approvals || [];
    if (aps.length || myDecision?.status === 'pending_approval') {
      const rej = aps.some((a) => a.status === 'rejected' || a.status === 'expired');
      const pend = aps.some((a) => a.status === 'pending') || myDecision?.status === 'pending_approval';
      t.push({ key: 'onay', label: 'İlgili aktörlerin onayı', state: rej ? 'fail' : pend ? 'current' : 'done',
        detail: aps.length ? <span className="flex flex-wrap gap-1">{aps.map((a, i) => <Pill key={i} tone={a.status === 'approved' ? 'green' : a.status === 'rejected' ? 'red' : a.status === 'expired' ? 'slate' : 'amber'}>{names[a.role]}: {a.status === 'approved' ? 'onayladı' : a.status === 'rejected' ? 'reddetti' : a.status === 'expired' ? 'yanıt süresi doldu' : 'bekleniyor'}{a.status === 'pending' && a.deadline ? <> · <Countdown sm deadline={a.deadline} serverNow={ps?.now} endedLabel="süre doldu" /></> : null}</Pill>)}</span> : 'Onay bekleniyor.' });
    }
    if (myDecision && myDecision.status !== 'pending_approval') {
      const o = myDecision.outcome || '';
      const fail = o === 'rejected' || myDecision.status === 'rejected_revote';
      const expl = o === 'approved' ? 'Onaylandı ve uygulandı; etkileri göstergelere yansıdı.' : o === 'rejected' ? 'İlgili aktör onaylamadığı için karar uygulanmadı.' : o.startsWith('fallback') ? 'İlgili aktör onaylamadı; kurguda tanımlı alternatif karar uygulandı.' : o === 'timeout_default' ? 'Süre dolduğu için kurgudaki varsayılan karar uygulandı.' : myDecision.status === 'rejected_revote' ? 'Reddedildi; ana aktörünüz yeniden karar verecek.' : 'Karar uygulandı; etkileri göstergelere yansıdı.';
      t.push({ key: 'sonuc', label: fail ? 'Karar reddedildi' : o.startsWith('fallback') || o === 'timeout_default' ? 'Alternatif karar uygulandı' : 'Karar kabul edildi', state: fail ? 'fail' : 'done', detail: expl });
    } else t.push({ key: 'sonuc', label: 'Sonuç', state: 'todo', detail: 'Kabul, ret ya da alternatif karar burada görünür.' });
    return t;
  })();

  /* ---------------- Sekmeler */
  const tabs: Tab[] = [
    { key: 'gorev', label: isLeader ? 'Masa' : 'Görevim', icon: isLeader ? 'lider' : 'hedef', badge: task.tone === 'alert' ? 'dot' : undefined },
    { key: 'kriz', label: stage?.type === 'intro' || stage?.type === 'final' || !stage ? 'Durum' : 'Kriz', icon: 'kirik', badge: isDecisionStage && !seen && !myProp && !isLeader ? 'dot' : undefined },
    ...(isDecisionStage ? [{ key: 'secenek', label: 'Seçenekler', icon: 'katman' as IconName, badge: !isLeader && open && seen && !myProp && !myDecision ? ('dot' as const) : isLeader && open && activeProps.length && !openDrafts.length && !myDecision ? activeProps.length : undefined }] : []),
    { key: 'muzakere', label: 'Müzakere', icon: 'mesaj', badge: isLeader && incoming.length ? incoming.length : undefined },
    { key: 'karar', label: 'Karar', icon: 'oy', badge: voteNeeded ? 'dot' : isLeader && (approvals.length || readyDraft) ? (approvals.length || 'dot') : undefined },
    ...(isLeader ? [{ key: 'ekip', label: 'Ekip', icon: 'kullanicilar' as IconName }] : []),
  ];
  const tabKeys = tabs.map((t) => t.key);
  useEffect(() => { if (!tabKeys.includes(tab)) setTab('gorev'); }, [tabKeys.join(','), tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const onTaskCta = () => { if (task.tab === '__rol') setWelcome(true); else if (task.tab) go(task.tab); };
  const pickStep = (k: string) => go(k.replace(/2$/, ''));

  /* ---------------- Ortak bloklar */
  const stageEyebrow = ps && ps.stage_index >= 0 ? stageLabel(ps.stage_index, ps.stage_count, ps.stage_types).split(':')[0] : '';
  /** Bu aşamanın amacı: "Şu anda simülasyonun hangi aşamasındayım, bu aşamanın amacı ne?" */
  const stagePurpose: ReactNode = !stage ? 'Simülasyon henüz başlamadı. Bu sırada rolünüzü tanıyın.'
    : stage.type === 'intro' ? 'Ülkenin ve zincirin başlangıç durumunu tanımak. Bu aşamada karar alınmaz.'
    : stage.type === 'final' ? 'Alınan kararların ülkeye etkisini birlikte değerlendirmek.'
    : !isDecisionStage ? `Bu krizde ${names[role]} karar vermiyor; diğer aktörlerin kararlarını izleyin ve görüş bildirin.`
    : <>{names[role]} olarak bu krize ortak bir yanıt vermek{org.prompt ? <>: <i>“{org.prompt}”</i></> : '.'}</>;
  const approvalOpts = opts.filter((o) => (o.needs_approval_from || []).length > 0);
  const StatusStrip = (
    <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-[1.2fr_1fr]">
      <div className={cls('rounded-xl p-3', isLeader ? 'bg-white/10' : 'bg-canvas')}>
        <div className={cls('text-[11px] font-semibold uppercase tracking-wider', isLeader ? 'text-accent-200' : 'text-muted')}>{stage ? `Şu anki aşama · ${stageEyebrow}` : 'Şu anki aşama'}</div>
        <div className={cls('font-semibold leading-snug', isLeader ? 'text-white' : 'text-ink')}>{stage?.title || 'Başlamadı'}</div>
        <div className={cls('mt-0.5 leading-snug', isLeader ? 'text-white/80' : 'text-slate-600')}><b>Amaç:</b> {stagePurpose}</div>
      </div>
      <button type="button" onClick={() => go('gorev')} className={cls('kz-press rounded-xl p-3 text-left', isLeader ? 'bg-white/10 hover:bg-white/15' : 'bg-canvas hover:bg-brand-50')}>
        <div className={cls('text-[11px] font-semibold uppercase tracking-wider', isLeader ? 'text-accent-200' : 'text-muted')}>Benden beklenen</div>
        <span className={cls('mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider', TONE[task.tone || 'brand'].chip)}>{TONE[task.tone || 'brand'].label}</span>
        <div className={cls('mt-1 font-semibold leading-snug', isLeader ? 'text-white' : 'text-ink')}>{task.title}</div>
      </button>
    </div>
  );
  /** "Kararımı kime iletirim, onay gerekir mi, karar ne zaman tamamlanır, sonraki aşamaya nasıl geçerim?" */
  const RulesPanel = isDecisionStage && (
    <details className="group rounded-card border border-line bg-white shadow-card" open={!myDecision && !seenRules} onToggle={(e) => { if (!(e.target as HTMLDetailsElement).open) { lsSet(rulesKey, '1'); } }}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 sm:p-5">
        <span className="flex items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-50 text-accent-700"><Icon name="kalkan" /></span><span><span className="block text-[11px] font-semibold uppercase tracking-[.12em] text-accent-700">Kurallar</span><span className="font-display text-xl font-bold leading-tight text-ink">Bu krizde karar nasıl tamamlanır?</span></span></span>
        <Icon name="ok" className="h-5 w-5 flex-none text-muted transition group-open:rotate-90" />
      </summary>
      <ol className="space-y-2.5 px-4 pb-4 text-[15px] sm:px-5 sm:pb-5">
        {(isLeader ? [
          <>Alt sektörleriniz seçeneklerden birini gerekçesiyle <b>önerir</b>; görüş ve itirazlarını yazar.</>,
          <>Siz bir seçenekle <b>ortak karar taslağı</b> açarsınız. Tek başınıza karar veremezsiniz.</>,
          <>Taslak, <b>{need?.eligible ?? '–'}</b> alt sektörden en az <b>{need?.required ?? '–'}</b> tanesi desteklerse <b>iletilebilir</b>. Kararı simülasyona siz iletirsiniz.</>,
          approvalOpts.length ? <>Bazı seçenekler <b>başka aktörün onayını</b> gerektirir ({approvalOpts.map((o) => `${o.title}: ${(o.needs_approval_from || []).map((r: string) => names[r]).join(', ')}`).join(' · ')}). Onay gelmezse ya da süresinde yanıtlanmazsa karar reddedilir; kurguda tanımlıysa alternatif uygulanır.</> : <>Bu krizdeki seçenekler başka aktörün onayını <b>gerektirmez</b>.</>,
          <>Başka aktörlerden size <b>onay talebi</b> gelirse, onay ya da ret taslağı açıp aynı destek kuralıyla yanıtlarsınız.</>,
          <>Karar simülasyona <b>uygulandığında</b> tamamlanmış sayılır. Süre dolarsa kurgudaki varsayılan karar uygulanabilir.</>,
          <>Sonraki aşamayı <b>yönetici</b> açar; ekranınız kendiliğinden güncellenir.</>,
        ] : [
          <>Seçeneklerden birini gerekçesiyle <b>önerirsiniz</b>; isterseniz görüş, itiraz ya da talep yazarsınız.</>,
          <>Kararı siz doğrudan iletmezsiniz: öneriniz ve oyunuz <b>liderinize</b> ({org.leader?.assigned ? org.leader.name : 'henüz atanmadı'}) ulaşır. Lider bir <b>ortak karar taslağı</b> açar.</>,
          <>Taslak, <b>{need?.eligible ?? '–'}</b> alt sektörden en az <b>{need?.required ?? '–'}</b> tanesi desteklerse lider kararı <b>iletir</b>. Alt sektörünüzün oyu bu sayıya dahildir.</>,
          approvalOpts.length ? <>Bazı seçenekler <b>başka aktörün onayını</b> gerektirir ({approvalOpts.map((o) => `${o.title}: ${(o.needs_approval_from || []).map((r: string) => names[r]).join(', ')}`).join(' · ')}). Onay gelmezse ya da süresinde yanıtlanmazsa karar reddedilir; kurguda tanımlıysa alternatif uygulanır.</> : <>Bu krizdeki seçenekler başka aktörün onayını <b>gerektirmez</b>.</>,
          <>Karar simülasyona <b>uygulandığında</b> tamamlanmış sayılır ve Karar sekmesinde “Karar kabul edildi” olarak görünür. Süre dolarsa kurgudaki varsayılan karar uygulanabilir.</>,
          <>Sonraki aşamayı <b>yönetici</b> açar; ekranınız kendiliğinden güncellenir, sayfayı yenilemenize gerek yok.</>,
        ]).map((t, i) => <li key={i} className="flex gap-3"><span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span><span className="text-slate-700">{t}</span></li>)}
      </ol>
    </details>
  );

  const AssessmentForm = org.assessment && (
    <Panel id="degerlendirme" icon="lider" eyebrow="Liderlik" title="Liderlik değerlendirmesi" right={org.assessment.answers ? <Pill tone="green" icon="oy">Yanıtlandı</Pill> : <Pill tone="amber">Yanıt bekleniyor</Pill>}>
      <p className="mb-3 text-sm text-slate-600">Bu sorular ana aktörünüzün liderini belirlemek için kullanılır. Yanıtlarınız yöneticinin tanımladığı ölçütlerle puanlanır; puanlar size gösterilmez.</p>
      <div className="space-y-4">
        {org.assessment.questions.map((q: any, i: number) => (
          <fieldset key={q.key} className="text-sm">
            <legend className="mb-1.5 font-semibold text-ink">{i + 1}. {q.text}</legend>
            {q.type === 'acik' ? (
              <textarea aria-label={q.text} className={inputCls} rows={3} maxLength={1500} value={ans[q.key] || ''} onChange={(e) => setAns({ ...ans, [q.key]: e.target.value })} />
            ) : (
              <div className="space-y-1.5">{(q.choices || []).map((c: string, j: number) => (
                <label key={j} className={cls('kz-press flex min-h-[48px] cursor-pointer items-start gap-2.5 rounded-xl border-2 p-3 transition', ans[q.key] === j ? 'border-brand-600 bg-brand-50' : 'border-line hover:border-brand-200')}><input type="radio" name={q.key} checked={ans[q.key] === j} onChange={() => setAns({ ...ans, [q.key]: j })} className="mt-0.5 h-4 w-4 accent-brand-600" /><span>{c}</span></label>
              ))}</div>
            )}
          </fieldset>
        ))}
      </div>
      <div className="mt-4"><Btn block disabled={busy} onClick={() => act('leader_answer_submit', { p_answers: ans }, 'Yanıtlarınız kaydedildi')}>{org.assessment.answers ? 'Yanıtları güncelle' : 'Yanıtları gönder'}</Btn></div>
    </Panel>
  );

  // Damga, karar sonucunu ayırt eder: onayda / ret / alternatif ya da varsayılan / karar.
  const stamp: [string, string] = !myDecision ? ['', ''] : myDecision.status === 'pending_approval' ? ['Onayda', 'border-amber-500 text-amber-600']
    : (myDecision.outcome || '').startsWith('fallback') ? ['Alternatif', 'border-amber-500 text-amber-700']
    : myDecision.outcome === 'timeout_default' ? ['Varsayılan', 'border-amber-500 text-amber-700']
    : /reject/.test(myDecision.outcome || myDecision.status || '') ? ['Ret', 'border-coral-600 text-coral-600'] : ['Karar', 'border-leaf-600 text-leaf-600'];
  const DecisionCard = myDecision && (
    <Panel icon="kalkan" eyebrow="Ana aktörünüzün kararı" title={myDecision.title || optTitle(myDecision.option_key)} right={<Badge color={outcomeText(myDecision)[1]}>{outcomeText(myDecision)[0]}</Badge>} className="relative overflow-hidden">
      <span aria-hidden className={cls('kz-stamp pointer-events-none absolute bottom-3 right-4 rounded-lg border-[3px] px-3 py-1 font-display text-lg font-black uppercase tracking-wider opacity-80',
        stamp[1])}>
        {stamp[0]}
      </span>
      {sentDrafts.filter((d: any) => d.kind === 'karar').map((d: any) => <p key={d.id} className="pr-24 text-sm text-muted">Ortak karar: <b className="text-ink">{d.support_count}</b> alt sektör desteği (eşik {d.required_count}) · {d.sent_via === 'yonetici_ortak' ? 'yönetici iletti' : 'lider iletti'}</p>)}
    </Panel>
  );

  /* ---------------- Sekme içerikleri */
  const panelGorev = (
    <>
      {org.session.status === 'paused' && <Notice kind="warn">Simülasyon yönetici tarafından duraklatıldı. Süre durdu; devam edince kaldığınız yerden sürer.</Notice>}
      <TaskHero icon={task.icon} eyebrow={task.tone && !['brand', 'alert'].includes(task.tone) ? 'Şu anki durum' : undefined} title={task.title} text={task.text} why={task.why} next={task.next} tone={task.tone} cta={task.cta} onCta={onTaskCta} />
      {isDecisionStage && (
        <Panel icon="zincir" eyebrow={stageEyebrow} title="Bu krizdeki adımların" right={<InfoTip text="Her krizde aynı sırayla ilerlersiniz. Bir adıma dokunarak ilgili bölüme gidebilirsiniz. Müzakere isteğe bağlıdır ama önerilir." />}>
          <StepTrack steps={steps} onPick={pickStep} />
        </Panel>
      )}
      {RulesPanel}
      {!isLeader && org.assessment && AssessmentForm}
      {isLeader && isDecisionStage && (
        <Panel icon="katman" eyebrow="Karar masası" title="Alt sektörler ne öneriyor?" right={<Pill tone="blue">{activeProps.length} öneri</Pill>}>
          {byOption.length === 0 ? <p className="text-sm text-muted">Henüz öneri yok. Alt sektörler önerdikçe burada seçenek seçenek toplanır.</p> : (
            <ul className="space-y-2">{byOption.map(([k, l]) => (
              <li key={k} className="rounded-xl border border-line p-3">
                <div className="flex items-start justify-between gap-2"><b className="leading-snug">{optTitle(k)}</b><Pill tone="violet">{l.length} öneri</Pill></div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="kz-grow h-full rounded-full bg-accent-600" style={{ width: `${(l.length / maxProps) * 100}%` }} /></div>
                <div className="mt-1.5 flex flex-wrap gap-1">{l.map((p: any) => <span key={p.id} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{p.subsector}</span>)}</div>
              </li>))}</ul>
          )}
          {byOption.length > 1 && <div className="mt-2"><Notice kind="warn">Görüş ayrılığı: alt sektörler {byOption.length} farklı seçenek önerdi. İtirazları okuyun ve ortak noktayı arayın.</Notice></div>}
          {open && !myDecision && !openDrafts.some((d: any) => d.kind === 'karar') && <div className="mt-3"><Btn block onClick={() => go('secenek')}>Seçenekleri inceleyip taslak aç</Btn></div>}
        </Panel>
      )}
      {DecisionCard}
    </>
  );

  const gorevSide = (
    <>
      {isDecisionStage && (
        <Panel icon="oy" eyebrow="Karar süreci" title="Ortak karar şu anda nerede?" right={<button type="button" onClick={() => go('karar')} className="text-sm font-semibold text-brand-600 underline underline-offset-2">Ayrıntı</button>}>
          <DecisionTimeline steps={timeline} />
        </Panel>
      )}
      <Panel icon={role} eyebrow={isLeader ? 'Lider olarak rolünüz' : 'Rolün'} title={`${names[role]}${!isLeader && org.subsector?.name ? ' · ' + org.subsector.name : ''}`} right={<button type="button" onClick={() => setWelcome(true)} className="rounded-full px-3 py-1.5 text-sm font-semibold text-brand-600 ring-1 ring-brand-200 hover:bg-brand-50">Tanıtımı aç</button>}>
        <p className="text-[15px] text-slate-700">{guide.mission}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{guide.focus.map((f) => <Pill key={f} tone="blue">{f}</Pill>)}</div>
        {!isLeader && org.subsector?.profile?.problems && <p className="mt-2 text-sm text-slate-600"><b>Alt sektörünüzün sorunu:</b> {org.subsector.profile.problems}</p>}
        {!isLeader && org.subsector?.represents?.length > 0 && <p className="mt-2 text-sm text-slate-600">Alt sektörünüz ayrıca şunları temsil ediyor (kendi katılımcıları yokken oyunuz onlar için de sayılır): <b>{org.subsector.represents.join(', ')}</b>.</p>}
      </Panel>
      {!stage && ps?.intro && <Panel icon="bayrak" title="Kurgu hakkında"><Paragraphs text={ps.intro} className="text-sm text-slate-700" /></Panel>}
    </>
  );

  const panelKriz = (
    <>
      {stage ? (
        <Panel icon={stage.type === 'intro' ? 'bayrak' : stage.type === 'final' ? 'hedef' : 'kirik'} eyebrow={stageEyebrow} title={stage.title}>
          <Paragraphs text={stage.public_text} className="text-[16px] leading-relaxed text-slate-800" />
          {stage.developments?.length > 0 && <div className="mt-3 rounded-xl border-l-4 border-accent-500 bg-accent-50 p-3 text-sm"><b>Önceki kararların sonucu olan gelişmeler</b><ul className="mt-1 list-disc pl-5">{stage.developments.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul></div>}
          {ps.my_developments?.length > 0 && <div className="mt-3 rounded-xl border-l-4 border-brand-600 bg-brand-50 p-3 text-sm"><b className="inline-flex items-center gap-1"><Icon name="kilit" className="h-4 w-4" />Ana aktörünüze ulaşan gelişmeler</b><ul className="mt-1 list-disc pl-5">{ps.my_developments.map((d: string, i: number) => <li key={i}>{d}</li>)}</ul></div>}
          {ps.private_info && <div className="mt-3 rounded-xl border-l-4 border-coral-500 bg-coral-50 p-3 text-sm"><b className="inline-flex items-center gap-1"><Icon name="kilit" className="h-4 w-4" /><Term k="Gizli bilgi">Yalnızca ana aktörünüz görüyor</Term></b><Paragraphs text={ps.private_info} /></div>}
        </Panel>
      ) : <Panel icon="saat" title="Simülasyon henüz başlamadı"><p className="text-sm text-slate-600">Yönetici aşamayı açtığında ekran kendiliğinden güncellenir.</p></Panel>}

      {isDecisionStage && (
        <Panel icon={role} eyebrow={`${names[role]} için`} title="Bu kriz sizin için ne anlama geliyor?" tone="soft">
          {org.prompt && <p className="rounded-xl bg-white p-3 font-display text-lg font-semibold leading-snug text-ink ring-1 ring-line">“{org.prompt}”</p>}
          <ul className="mt-2 space-y-1 text-sm text-slate-700">
            <li><b>Dikkat etmeniz gerekenler:</b> {guide.focus.join(', ').toLocaleLowerCase('tr-TR')}.</li>
            {affected.length > 0 && <li><b>Bu karardan etkilenen aktörler:</b> {affected.map((r) => names[r]).join(', ')}.</li>}
            {org.governance?.consulted?.length > 0 && <li><b>Görüşü alınacak:</b> {org.governance.consulted.map((r: string) => names[r]).join(', ')}.</li>}
            {org.governance?.mode && <li><b>Karar kuralı:</b> {GOV_MODE[org.governance.mode]?.[0]} <InfoTip text={GOV_MODE[org.governance.mode]?.[1]} /></li>}
            {org.governance?.note && <li>{org.governance.note}</li>}
          </ul>
        </Panel>
      )}

      {eco && (myActs.length > 0 || (!isLeader && org.subsector?.profile)) && (
        <details className="rounded-card border border-line bg-white p-4 shadow-card">
          <summary className="cursor-pointer font-display text-lg font-bold">{isLeader ? 'Ana aktörünüzün üretim durumu' : 'Alt sektörünüzün profili ve üretimi'}</summary>
          {!isLeader && org.subsector?.description && <p className="mt-2 text-sm text-slate-700">{org.subsector.description}</p>}
          {!isLeader && org.subsector?.profile && (
            <dl className="mt-2 space-y-1 text-sm">
              {org.subsector.profile.problems && <div><dt className="text-xs font-semibold text-accent-700">Sorunlar</dt><dd>{org.subsector.profile.problems}</dd></div>}
              {org.subsector.profile.dependencies && <div><dt className="text-xs font-semibold text-accent-700">Bağımlılıklar</dt><dd>{org.subsector.profile.dependencies}</dd></div>}
              {org.subsector.profile.notes && <div><dt className="text-xs font-semibold text-accent-700">Notlar</dt><dd>{org.subsector.profile.notes}</dd></div>}
            </dl>
          )}
          {myActs.length > 0 ? <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">{myActs.map((a) => <ActivityRow key={a.key} a={a} eco={eco} />)}</div> : <p className="mt-2 text-sm text-muted">Bu alt sektöre bağlı üretim faaliyeti tanımlanmamış.</p>}
        </details>
      )}
    </>
  );

  const krizSide = (
    <>
      {resources.length > 0 && (
        <Panel icon="damla" eyebrow="Kaynaklar" title="Karar için önemli kaynaklar" right={<InfoTip text={<>Her satır bir kaynağın ülkedeki <b>mevcut</b> miktarının <b>ihtiyacı</b> ne kadar karşıladığını gösterir. Kırmızı: açık var, o kaynağı kullanan faaliyetlerin üretimi düşer. Satıra dokununca rakamlar ve kaynağın tanımı açılır.</>} />}>
          <p className="mb-2 text-sm text-slate-600">Önce bu krizde açık veren ve aktörünüzün izlediği kaynaklar gösterilir. Seçenekleri değerlendirmeden önce bu satırlara göz atın.</p>
          <div className="space-y-2">{resources.slice(0, 3).map(({ r, users }) => <ResourceRow key={r.key} r={r} base={eco!.base.resources.find((b) => b.key === r.key)} users={users} names={names} mine={guide.resources.includes(r.key)} />)}</div>
          {resources.length > 3 && <details className="mt-2"><summary className="cursor-pointer text-sm font-semibold text-brand-600">İzlenen diğer {resources.length - 3} kaynak</summary><div className="mt-2 space-y-2">{resources.slice(3).map(({ r, users }) => <ResourceRow key={r.key} r={r} base={eco!.base.resources.find((b) => b.key === r.key)} users={users} names={names} mine={guide.resources.includes(r.key)} />)}</div></details>}
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer font-semibold text-brand-600">Bütün kaynakların arz–talep tablosu</summary>
            <div className="mt-2 overflow-x-auto"><table className="w-full min-w-[420px] text-xs"><thead><tr className="text-left text-muted"><th className="py-1">Kaynak</th><th className="text-right">Mevcut</th><th className="text-right">İhtiyaç</th><th className="text-right">Fark</th></tr></thead>
              <tbody>{eco!.now.resources.filter((r) => r.public !== false).map((r) => <tr key={r.key} className="border-t border-line"><td className="py-1">{r.label} <span className="text-muted">({r.unit})</span></td><td className="text-right tabular-nums">{fmt(r.supply)}</td><td className="text-right tabular-nums">{fmt(r.demand)}</td><td className={cls('text-right font-semibold tabular-nums', r.balance < -0.01 ? 'text-coral-700' : 'text-leaf-700')}>{fmt(r.balance)}</td></tr>)}</tbody></table></div>
            <p className="mt-1 text-[11px] text-muted">Değerler simülasyon modelinin hesaplamasıdır; başlangıç değerleri kaynaklı ya da varsayım olarak işaretlenmiştir.</p>
          </details>
        </Panel>
      )}

      {ps?.indicators?.length > 0 && (
        <Panel icon="grafik" eyebrow="Ülke" title="Ülke göstergeleri" right={ps.stability != null ? <Pill tone="brand">İstikrar {Math.round(ps.stability)}<span className="font-normal opacity-80"> / 100</span></Pill> : undefined}>
          <p className="mb-3 text-sm text-slate-600"><Term k="İstikrar">İstikrar puanı</Term> bu beş göstergeden hesaplanır. Çizgi başlangıç değerini gösterir.{ps.initial_stability != null && <> Başlangıç: <b>{Math.round(ps.initial_stability)}</b> <Delta v={(ps.stability ?? 0) - ps.initial_stability} /></>}</p>
          <div className="space-y-3">{ps.indicators.map((i: any) => (
            <div key={i.key}>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm"><span className="font-semibold text-ink">{i.label}{INDICATOR_GUIDE[i.key] && <InfoTip text={INDICATOR_GUIDE[i.key]} label={`${i.label} nedir?`} />}</span><span className="flex items-center gap-2"><b className="font-display text-lg tabular-nums">{Math.round(i.value)}</b><Delta v={i.value - i.initial} /></span></div>
              <Bar value={i.value} initial={i.initial} />
            </div>))}</div>
        </Panel>
      )}

    </>
  );

  const panelSecenek = isDecisionStage && (
    <>
      <Panel id="secenekler" icon="katman" eyebrow={isLeader ? 'Karar masası' : 'Karar seçenekleri'} title={isLeader ? 'Seçenekler ve alt sektör önerileri' : 'Seçenekleri karşılaştırın'}
        right={org.governance?.mode ? <span className="inline-flex items-center"><Pill tone="blue">{GOV_MODE[org.governance.mode]?.[0]}</Pill><InfoTip text={GOV_MODE[org.governance.mode]?.[1]} /></span> : undefined}>
        {org.prompt && <p className="mb-2 font-display text-lg font-semibold leading-snug text-ink">{org.prompt}</p>}
        <p className="mb-3 text-sm text-slate-600">{isLeader
          ? 'Bir seçeneğe dokunun: ayrıntıları, hangi alt sektörlerin önerdiğini görün ve isterseniz o seçenekle ortak karar taslağı açın.'
          : <>Her kartta kararın ne olduğu, artısı, eksisi ve kimi etkilediği yazıyor. Uygun gördüğünüz seçeneğe dokunup <b>gerekçenizle önerin</b>. Önerinizi daha sonra geri çekebilirsiniz.</>}</p>
        {isLeader && byOption.length > 1 && <div className="mb-3"><Notice kind="warn">Görüş ayrılığı: alt sektörler {byOption.length} farklı seçenek önerdi. Ortak çıkarları ve itirazları değerlendirin.</Notice></div>}
        {!isLeader && myProp && !myDecision && <div className="mb-3"><Notice kind="ok">Alt sektörünüzün önerisi kayıtlı: <b>{optTitle(myProp.option_key)}</b>. Alt sektörünüzdeki her katılımcı öneri ekleyebilir; kendi önerinizi kartından geri çekebilirsiniz.</Notice></div>}
        <div className="space-y-3">
          {opts.map((o) => {
            const ps2 = activeProps.filter((p: any) => p.option_key === o.key);
            const expanded = sel === o.key;
            const approvers: string[] = o.needs_approval_from || [];
            const mineHere = ps2.some((p: any) => p.mine);
            return (
              <article key={o.key} className={cls('rounded-2xl border-2 bg-white transition', expanded ? 'border-brand-600 shadow-lift' : mineHere ? 'border-leaf-500' : 'border-line hover:border-brand-200')}>
                <button type="button" className="kz-press w-full p-4 text-left" aria-expanded={expanded} onClick={() => { setSel(expanded ? null : o.key); setWhy(''); }}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-bold leading-snug text-ink">{o.title}</h3>
                    <span className={cls('flex h-8 w-8 flex-none items-center justify-center rounded-full transition', expanded ? 'rotate-90 bg-brand-600 text-white' : 'bg-brand-50 text-brand-600')}><Icon name="ok" className="h-4 w-4" /></span>
                  </div>
                  {o.description && <p className="mt-1 text-[15px] text-slate-700">{o.description}</p>}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {mineHere && <Pill tone="green" icon="oy">Alt sektörünüz önerdi</Pill>}
                    {ps2.length > 0 && <Pill tone="violet">{ps2.length} alt sektör önerdi</Pill>}
                    {approvers.length > 0 && <Pill tone="amber" icon="kilit">Onay: {approvers.map((r) => names[r]).join(', ')}</Pill>}
                    {o.details?.cost != null && o.details.cost !== '' && <Pill>Maliyet {fmt(Number(o.details.cost))}</Pill>}
                    {o.unlocked && <Pill tone="blue">Koşulla açıldı</Pill>}
                  </div>
                  {activeProps.length > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden><div className="h-full rounded-full bg-accent-600" style={{ width: `${(ps2.length / maxProps) * 100}%` }} /></div>}
                  <span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">{expanded ? 'Kapat' : isLeader ? 'Ayrıntılar ve öneriler' : 'Ayrıntıları gör ve öner'}</span>
                </button>
                {expanded && (
                  <div className="border-t border-line px-4 pb-4">
                    <OptionBody o={o} names={names} eco={eco} affected={affected} prompt={org.prompt} />
                    {ps2.length > 0 && (
                      <div className="mt-3"><div className="text-xs font-bold uppercase tracking-wider text-slate-600">Bu seçeneği önerenler</div>
                        <ul className="mt-1 space-y-1 text-sm">{ps2.map((p: any) => <li key={p.id} className="rounded-lg bg-slate-50 p-2"><b>{p.subsector}</b>{p.rationale ? `: ${p.rationale}` : ''}{p.mine && !isLeader && open && <button className="ml-2 text-sm font-semibold text-coral-700 underline" onClick={() => act('sub_withdraw', { p_proposal: p.id }, 'Öneri geri çekildi')}>geri çek</button>}</li>)}</ul></div>
                    )}
                    {!isLeader && open && !myDecision && (
                      <div className="kz-fade mt-3 rounded-xl bg-brand-50 p-3">
                        <label className="mb-1 block text-sm font-semibold text-ink" htmlFor={`why-${o.key}`}>Neden bu seçeneği öneriyorsunuz?</label>
                        <textarea id={`why-${o.key}`} aria-label="Öneri gerekçesi" className={inputCls} rows={3} maxLength={1500} placeholder="Örn. Alt sektörümüz için en dengeli seçenek; şu koşulla destekleriz…" value={why} onChange={(e) => setWhy(e.target.value)} />
                        <p className="mt-1 text-xs text-muted">Gerekçeniz lidere ve diğer alt sektörlere görünür. Gerekçe yazmadan öneri gönderilemez.</p>
                        <div className="mt-2"><Btn block disabled={busy || !why.trim()} onClick={async () => { if (await act('sub_propose', { p_option: o.key, p_rationale: why }, 'Öneriniz kaydedildi')) { setWhy(''); setSel(null); } }}>Bu seçeneği öner</Btn></div>
                      </div>
                    )}
                    {isLeader && open && !myDecision && (
                      <div className="kz-fade mt-3 rounded-xl bg-brand-50 p-3">
                        <label className="mb-1 block text-sm font-semibold text-ink" htmlFor={`not-${o.key}`}>Taslak notu (isteğe bağlı)</label>
                        <textarea id={`not-${o.key}`} aria-label="Taslak notu" className={inputCls} rows={2} maxLength={1500} placeholder="Hangi öneriler birleştirildi, itirazlar nasıl karşılandı?" value={draftOpt === o.key ? draftNote : ''} onChange={(e) => { setDraftOpt(o.key); setDraftNote(e.target.value); }} />
                        <p className="mt-1 text-xs text-muted">Taslak açılınca alt sektörleriniz oy verir. En az {need?.required ?? '–'} destek gelince iletebilirsiniz.</p>
                        <div className="mt-2"><Btn block disabled={busy} onClick={() => act('joint_draft_create', { p_kind: 'karar', p_option: o.key, p_approval: null, p_approve: null, p_note: draftOpt === o.key ? draftNote : '' }, 'Ortak karar taslağı oylamaya açıldı')}>Bu seçenekle ortak karar taslağı aç</Btn></div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </Panel>
      {isLeader && objections.length > 0 && (
        <Panel icon="carpi" eyebrow="Dikkat" title="İtirazlar"><ul className="space-y-2">{objections.map((m: any) => <MessageItem key={m.id} m={m} who={m.from_leader ? `${names[m.from_role]} lideri` : m.from} whoRole={m.from_role} />)}</ul></Panel>
      )}
    </>
  );

  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const m of messages) c[m.kind] = (c[m.kind] || 0) + 1; return c; }, [messages]);
  const shownMsgs = messages.filter((m) => m.target_role !== role).filter((m) => msgFilter === 'hepsi' || m.kind === msgFilter);
  const panelMuzakere = (
    <>
      {isDecisionStage && (
        <Panel icon="katman" eyebrow="Öneri panosu" title="Hangi seçenek destek görüyor?" right={<InfoTip text="Alt sektörlerin verdiği öneriler seçenek seçenek toplanır. Çubuk, en çok önerilen seçeneğe göre oranı gösterir." />}>
          {byOption.length === 0 ? <p className="text-sm text-muted">Henüz öneri yok.</p> : (
            <ul className="space-y-2">{byOption.map(([k, l]) => (
              <li key={k}>
                <div className="flex items-start justify-between gap-2 text-sm"><b className="leading-snug">{optTitle(k)}</b><span className="flex-none font-display font-bold">{l.length}</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className="kz-grow h-full rounded-full bg-accent-600" style={{ width: `${(l.length / maxProps) * 100}%` }} /></div>
                <div className="mt-1 flex flex-wrap gap-1">{l.map((p: any) => <span key={p.id} className={cls('rounded-full px-2 py-0.5 text-xs', p.mine ? 'bg-leaf-100 font-semibold text-leaf-800' : 'bg-slate-100')}>{p.subsector}</span>)}</div>
              </li>))}</ul>
          )}
          {openDrafts.filter((d: any) => d.kind === 'karar').length > 0 && <p className="mt-3 rounded-lg bg-brand-50 p-2 text-sm"><Icon name="oy" className="mr-1 inline h-4 w-4 align-[-3px]" />Ortak karar sürecine giren: <b>{openDrafts.filter((d: any) => d.kind === 'karar').map((d: any) => optTitle(d.option_key)).join(', ')}</b> (oylamada)</p>}
        </Panel>
      )}
      {incoming.length > 0 && (
        <Panel icon="zil" eyebrow="Diğer aktörlerden" title={isLeader ? 'Size gelen mesajlar' : 'Ana aktörünüze gelen mesajlar'}>
          <ul className="space-y-2">{incoming.map((m) => <MessageItem key={m.id} m={m} who={`${names[m.from_role]} lideri`} whoRole={m.from_role} isLeaderMsg />)}</ul>
        </Panel>
      )}
      <Panel id="muzakere" icon="mesaj" eyebrow="Müzakere" title={isLeader ? 'Müzakere ve talepler' : 'Görüşler ve itirazlar'}>
        <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Mesaj türüne göre süz">
          {[['hepsi', 'Tümü', messages.filter((m) => m.target_role !== role).length], ...SENDABLE_KINDS.map((k) => [k, MSG_GUIDE[k].label, counts[k] || 0])].map(([k, l, n]) => (
            <button key={k as string} type="button" onClick={() => setMsgFilter(k as string)} aria-pressed={msgFilter === k}
              className={cls('kz-press flex-none rounded-full px-3 py-1.5 text-sm font-semibold ring-1', msgFilter === k ? 'bg-brand-600 text-white ring-brand-600' : 'bg-white text-slate-700 ring-line hover:bg-brand-50')}>{l as string} <span className="opacity-70">{n as number}</span></button>
          ))}
        </div>
        <ul className="max-h-[28rem] space-y-2 overflow-y-auto pr-1" aria-live="polite">
          {shownMsgs.map((m) => <MessageItem key={m.id} m={m} who={m.from_leader ? 'Lider' : m.from} whoRole={m.from_role} mine={m.mine} isLeaderMsg={m.from_leader} to={m.target_role ? `${names[m.target_role]} lideri` : undefined} />)}
          {shownMsgs.length === 0 && <li className="rounded-xl bg-slate-50 p-4 text-center text-sm text-muted">{messages.length === 0 ? 'Bu aşamada henüz mesaj yok. İlk görüşü siz yazın.' : 'Bu türde mesaj yok.'}</li>}
        </ul>
        {org.session.status !== 'finished' && (
          <div className="mt-4 rounded-xl border border-line bg-canvas p-3">
            <div className="mb-2 text-sm font-semibold text-ink">Mesajınızın türü</div>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Mesaj türü">
              {SENDABLE_KINDS.map((k) => (
                <button key={k} type="button" role="radio" aria-checked={msg.kind === k} onClick={() => setMsg({ ...msg, kind: k })}
                  className={cls('kz-press rounded-full ring-2 transition', msg.kind === k ? 'ring-brand-600' : 'ring-transparent opacity-80 hover:opacity-100')}><MsgKindChip kind={k} /></button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-muted">{MSG_GUIDE[msg.kind]?.hint}</p>
            {isLeader && (
              <label className="mt-2 block text-sm"><span className="mb-1 block font-semibold text-ink">Kime?</span>
                <select aria-label="Alıcı" className={inputCls} value={msg.target} onChange={(e) => setMsg({ ...msg, target: e.target.value })}>
                  <option value="">Kendi alt sektörlerim</option>
                  {ROLES.filter((r) => r !== role).map((r) => <option key={r} value={r}>{names[r]} lideri</option>)}
                </select>
              </label>
            )}
            <textarea aria-label="Mesaj" className={cls(inputCls, 'mt-2')} rows={3} maxLength={1000} placeholder={msg.kind === 'itiraz' ? 'Hangi seçeneğe, neden karşı çıkıyorsunuz?' : msg.kind === 'talep' ? 'Ne istiyorsunuz, kimden?' : 'Görüşünüzü yazın'} value={msg.body} onChange={(e) => setMsg({ ...msg, body: e.target.value })} />
            <div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs text-muted">{msg.body.length}/1000</span>
              <Btn disabled={busy || !msg.body.trim()} onClick={async () => { if (await act('org_message', { p_kind: msg.kind, p_body: msg.body, p_target_proposal: null, p_target_role: msg.target || null }, 'Mesaj gönderildi')) setMsg({ ...msg, body: '' }); }}>Gönder</Btn></div>
            <p className="mt-1 text-xs text-muted">{isLeader ? (msg.target ? `Mesaj ${names[msg.target]} liderine gider.` : 'Mesaj kendi alt sektörlerinize görünür.') : 'Mesajınız ana aktörünüzün bütün alt sektörlerine ve liderinize görünür.'}</p>
          </div>
        )}
      </Panel>
    </>
  );

  const panelKarar = (
    <>
      {isDecisionStage && <Panel icon="oy" eyebrow="Karar süreci" title="Ortak kararın durumu"><DecisionTimeline steps={timeline} /></Panel>}
      {DecisionCard}
      {approvals.length > 0 && (
        <Panel icon="zil" eyebrow="Yanıt bekleniyor" title="Diğer aktörlerden onay talepleri" right={<InfoTip text={GLOSSARY['Onay talebi']} />}>
          <div className="space-y-2">
            {approvals.map((a: any) => {
              const dr = openDrafts.find((d: any) => d.kind === 'onay' && d.approval_id === a.id);
              return (
                <div key={a.id} className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="inline-flex items-center gap-2"><ActorMark role={a.requester_role} size="sm" /><b>{names[a.requester_role]}: {a.option_title}</b></span>{a.deadline && <span className="inline-flex items-center gap-1.5 text-xs text-muted">Yanıt için kalan süre <Countdown deadline={a.deadline} serverNow={ps?.now} endedLabel="Yanıt süresi doldu" /></span>}</div>
                  {a.request_text && <p className="mt-1">{a.request_text}</p>}
                  {dr ? <p className="mt-1 text-xs">Lider taslağı: <b>{dr.approve ? 'Onayla' : 'Reddet'}</b> – aşağıdaki ortak karar taslaklarında oylanıyor.</p>
                    : isLeader && open ? (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <Btn kind="ok" disabled={busy} onClick={() => act('joint_draft_create', { p_kind: 'onay', p_option: null, p_approval: a.id, p_approve: true, p_note: '' }, 'Onay taslağı oylamaya açıldı')}>Onay taslağı aç</Btn>
                        <Btn kind="danger" disabled={busy} onClick={() => act('joint_draft_create', { p_kind: 'onay', p_option: null, p_approval: a.id, p_approve: false, p_note: '' }, 'Ret taslağı oylamaya açıldı')}>Ret taslağı aç</Btn>
                      </div>
                    ) : <p className="mt-1 text-xs text-muted">Yanıt, lider taslağı ve alt sektörlerin desteğiyle ortak olarak verilir.</p>}
                </div>
              );
            })}
          </div>
        </Panel>
      )}
      {openDrafts.length > 0 && (
        <Panel id="taslaklar" icon="oy" eyebrow="Oylamada" title="Ortak karar taslakları" right={<InfoTip text={<>{GLOSSARY['Ortak karar taslağı']} <b>Destek eşiği:</b> {need?.required ?? '–'} / {need?.eligible ?? '–'} alt sektör.</>} />}>
          <div className="space-y-3">
            {openDrafts.map((d: any) => {
              const sup = d.votes.filter((v: any) => v.support).length;
              const mine = d.votes.find((v: any) => v.subsector_id === org.subsector?.id);
              const req = need?.required ?? 0;
              const ap = d.kind === 'onay' ? approvals.find((a: any) => a.id === d.approval_id) : null;
              const o = d.kind === 'karar' ? opts.find((x) => x.key === d.option_key) : null;
              return (
                <article key={d.id} className="rounded-2xl border-2 border-brand-200 bg-white p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-accent-700">{d.kind === 'karar' ? 'Karar taslağı' : 'Onay talebine yanıt'}</div>
                  <h3 className="font-display text-xl font-bold leading-snug">{d.kind === 'karar' ? optTitle(d.option_key) : `${ap ? names[ap.requester_role] + ' talebine' : 'Onay talebine'} yanıt: ${d.approve ? 'ONAYLA' : 'REDDET'}`}</h3>
                  {d.note && <p className="mt-1 rounded-lg bg-slate-50 p-2 text-sm text-slate-700"><b>Lider notu:</b> {d.note}</p>}
                  <SupportMeter support={sup} required={req} total={need?.eligible} className="mt-3" />
                  <p className="mt-1 text-sm text-slate-600">{sup >= req && req > 0 ? <b className="text-leaf-700">Destek eşiği aşıldı; lider iletebilir.</b> : <>İletmek için <b>{Math.max(0, req - sup)}</b> alt sektörün daha desteği gerekiyor.</>}</p>
                  {o && <details className="mt-2 text-sm"><summary className="cursor-pointer font-semibold text-brand-600">Bu seçenek neyi değiştirir?</summary><OptionBody o={o} names={names} eco={eco} affected={affected} prompt={org.prompt} /></details>}
                  <ul className="mt-2 space-y-1 text-sm">
                    {d.votes.map((v: any) => <li key={v.subsector_id} className="flex items-start gap-2"><Pill tone={v.support ? 'green' : 'red'} icon={v.support ? 'oy' : 'carpi'}>{v.support ? 'Destek' : 'Karşı'}</Pill><span><b>{v.subsector}</b>{v.comment ? `: ${v.comment}` : ''}</span></li>)}
                    {d.votes.length === 0 && <li className="text-muted">Henüz oy yok.</li>}
                  </ul>
                  {!isLeader && open && (
                    <div className="mt-3 space-y-2 rounded-xl bg-brand-50 p-3">
                      {mine && <p className="kz-pop flex items-center gap-2 text-sm font-semibold"><span className={cls('flex h-6 w-6 items-center justify-center rounded-full text-white', mine.support ? 'bg-leaf-600' : 'bg-coral-600')}><Icon name={mine.support ? 'oy' : 'carpi'} className="h-4 w-4" /></span>Alt sektörünüzün oyu: {mine.support ? 'destek' : 'karşı'}. Süre bitene kadar değiştirebilirsiniz.</p>}
                      <input aria-label="Oy gerekçesi" className={inputCls} placeholder="Gerekçe veya koşul (isteğe bağlı)" value={vote[d.id] ?? mine?.comment ?? ''} onChange={(e) => setVote({ ...vote, [d.id]: e.target.value })} maxLength={600} />
                      <div className="grid grid-cols-2 gap-2">
                        <Btn kind="ok" disabled={busy} onClick={() => act('joint_vote', { p_draft: d.id, p_support: true, p_comment: vote[d.id] ?? mine?.comment ?? '' }, 'Desteğiniz kaydedildi')}>✓ Destekle</Btn>
                        <Btn kind="danger" disabled={busy} onClick={() => act('joint_vote', { p_draft: d.id, p_support: false, p_comment: vote[d.id] ?? mine?.comment ?? '' }, 'Karşı oyunuz kaydedildi')}>✕ Karşı çık</Btn>
                      </div>
                      <p className="text-xs text-muted">Destek: taslağın iletilmesini istiyorsunuz. Karşı: iletilmemesini istiyorsunuz; gerekçenizi yazmanız önerilir.</p>
                    </div>
                  )}
                  {d.kind === 'onay' && !ap && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900"><Icon name="uyari" className="mr-1 inline h-4 w-4 align-[-3px]" />Bu talep artık yanıt beklemiyor (süresi dolmuş ya da sonuçlanmış). {isLeader ? 'Taslağı geri çekebilirsiniz.' : 'Oy vermenize gerek yok.'}</p>}
                  {isLeader && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Btn disabled={busy || sup < req || req === 0 || (d.kind === 'onay' && !ap)} onClick={() => confirm('Ortak karar mevcut simülasyon motoruna iletilecek ve kilitlenecek. Emin misiniz?') && act('leader_send', { p_draft: d.id }, 'Ortak karar iletildi')}>Ortak kararı ilet</Btn>
                      <Btn small kind="ghost" disabled={busy} onClick={() => act('joint_draft_withdraw', { p_draft: d.id }, 'Taslak geri çekildi')}>Taslağı geri çek</Btn>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </Panel>
      )}
      {isDecisionStage && !openDrafts.length && !myDecision && open && (
        <Notice>{isLeader ? 'Oylamada taslak yok. Seçenekler sekmesinden bir seçenekle taslak açın.' : 'Şu anda oylanacak bir taslak yok. Lider taslak açınca burada görünür ve Görevim ekranında “Oy verin” görevi belirir.'}</Notice>
      )}
      {(org.stage_decisions || []).filter((d: any) => d.role !== role).length > 0 && (
        <Panel icon="zincir" eyebrow="Bu aşamada" title="Diğer aktörlerin kararları">
          <ul className="space-y-2">{org.stage_decisions.filter((d: any) => d.role !== role).map((d: any, i: number) => <li key={i} className="flex items-start gap-2 text-sm"><ActorMark role={d.role} size="sm" /><div className="min-w-0 flex-1"><div><b>{names[d.role]}</b>: {d.title}</div><div className="mt-0.5"><Badge color={outcomeText(d)[1]}>{outcomeText(d)[0]}</Badge></div></div></li>)}</ul>
        </Panel>
      )}
      {stage?.type === 'final' && ps?.indicators?.length > 0 && (
        <Panel icon="grafik" eyebrow="Sonuç" title="Ülke göstergeleri: başlangıçtan bugüne" right={ps.stability != null ? <Pill tone="brand">İstikrar {Math.round(ps.stability)}</Pill> : undefined}>
          <div className="space-y-3">{ps.indicators.map((i: any) => <div key={i.key}><div className="mb-1 flex justify-between text-sm"><span className="font-semibold">{i.label}</span><span><b className="tabular-nums">{Math.round(i.value)}</b> <Delta v={i.value - i.initial} /></span></div><Bar value={i.value} initial={i.initial} /></div>)}</div>
        </Panel>
      )}
      {(org.history || []).length > 0 && (
        <Panel icon="belge" eyebrow="Geçmiş" title="Önceki aşamalardaki kararlarınız">
          <ol className="space-y-2">
            {org.history.map((h: any) => (
              <li key={h.stage_key} className="rounded-xl border border-line p-3 text-sm">
                <div className="text-xs font-semibold text-muted">{h.title}</div>
                {h.decision ? <div className="mt-0.5 flex flex-wrap items-center gap-2"><b>{h.decision.title}</b><Badge color={outcomeText(h.decision)[1]}>{outcomeText(h.decision)[0]}</Badge></div> : <div className="mt-0.5 text-muted">Karar yok</div>}
                {(h.joint || h.proposals > 0) && <div className="mt-0.5 text-xs text-muted">{h.joint ? `Ortak destek ${h.joint.support_count}/${h.joint.required_count}` : ''}{h.joint && h.proposals > 0 ? ' · ' : ''}{h.proposals > 0 ? `${h.proposals} alt sektör önerisi` : ''}</div>}
              </li>
            ))}
          </ol>
        </Panel>
      )}
    </>
  );

  const panelEkip = isLeader && (
    <>
      <Panel icon="kullanicilar" eyebrow="Ekibiniz" title="Alt sektörler" right={need ? <Pill tone="blue">Destek eşiği {need.required} / {need.eligible}</Pill> : undefined}>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(org.subsectors || []).filter((s: any) => s.enabled).map((s: any) => {
            const voted = openDrafts.some((d: any) => d.votes.some((v: any) => v.subsector_id === s.id));
            const proposed = activeProps.some((p: any) => p.subsector_id === s.id);
            return (
              <li key={s.id} className="rounded-xl border border-line p-3 text-sm">
                <div className="flex items-start justify-between gap-2"><b>{s.name}</b><span className="text-xs text-muted">{s.members} kişi</span></div>
                {s.represented_by && !s.members && <div className="text-xs text-muted">Temsil eden: {s.represented_by}</div>}
                <div className="mt-1 flex flex-wrap gap-1">{proposed ? <Pill tone="violet">Önerdi</Pill> : <Pill>Öneri yok</Pill>}{openDrafts.length > 0 && (voted ? <Pill tone="green" icon="oy">Oy verdi</Pill> : <Pill tone="amber">Oy bekleniyor</Pill>)}</div>
              </li>
            );
          })}
        </ul>
      </Panel>
      {eco && myActs.length > 0 && <Panel icon="grafik" eyebrow="Üretim" title="Ana aktörün faaliyetleri"><div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{myActs.map((a) => <ActivityRow key={a.key} a={a} eco={eco} />)}</div></Panel>}
    </>
  );

  const content: Record<string, ReactNode> = { gorev: panelGorev, kriz: panelKriz, secenek: panelSecenek, muzakere: panelMuzakere, karar: panelKarar, ekip: panelEkip };
  // Masaüstünde (≥1024 px) yalnızca Görevim ve Durum sekmeleri iki sütunlu: sağda hep göz önünde kalması gereken bilgiler.
  const side: Record<string, ReactNode> = { gorev: gorevSide, kriz: krizSide };

  /* ---------------- Yerleşim */
  return (
    <div className="mx-auto max-w-4xl pb-24 sm:pb-10 lg:max-w-6xl">
      <header className="sticky top-0 z-30 -mx-3 border-b border-line bg-white/95 px-3 py-2 backdrop-blur md:py-3">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 lg:max-w-6xl">
          <div className="flex min-w-0 items-center gap-2">
            <KzLogo priority className="h-8 flex-none md:h-9" />
            <ActorTag role={role} name={names[role]} className="max-w-[40vw] truncate sm:max-w-none" />
            {isLeader && <span className="inline-flex flex-none items-center gap-1 rounded-full bg-coral-600 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-white"><Icon name="lider" className="h-3.5 w-3.5" /><span className="max-[379px]:sr-only">Lider</span></span>}
          </div>
          <div className="flex flex-none items-center gap-2">
            <button type="button" onClick={() => setWelcome(true)} className="hidden rounded-full px-3 py-1.5 text-sm font-semibold text-brand-600 ring-1 ring-brand-200 hover:bg-brand-50 sm:inline-flex">Rolüm</button>
            <div className="text-right">
              {org.session.stage_status === 'open' && ps && <Countdown key={ps.deadline + ps.now} deadline={ps.deadline} serverNow={ps.now} pausedSec={ps.status === 'paused' ? ps.paused_remaining_sec : null} />}
              {ps && ps.stage_index >= 0 && <div className="whitespace-nowrap text-[11px] text-muted">{stageEyebrow}</div>}
            </div>
          </div>
        </div>
      </header>

      {isLeader ? (
        <section className="kz-band kz-topo relative -mx-3 overflow-hidden px-4 pb-4 pt-4 text-white sm:mx-0 sm:mt-3 sm:rounded-card sm:px-6">
          <div className="relative">
            <div className="text-[11px] font-semibold uppercase tracking-[.14em] text-accent-200">{ps?.simulation_name}</div>
            <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl">{names[role]} lider ekranı</h1>
            <p className="mt-0.5 max-w-2xl text-sm text-white/80">Önerileri toplayın, ortak karar taslağı açın ve alt sektörlerin en az <b className="text-white">{need?.required ?? '–'}</b> / {need?.eligible ?? '–'} desteğiyle iletin. <b className="text-white">Tek başınıza karar veremezsiniz.</b></p>
            {ps && ps.stage_count > 0 && <StageProgress index={ps.stage_index} count={ps.stage_count} types={ps.stage_types} tone="dark" className="mt-3" />}
            {StatusStrip}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([['mesaj', 'Alt sektör önerisi', activeProps.length, 'secenek'], ['oy', 'Oylamadaki taslak', openDrafts.length, 'karar'], ['zil', 'Onay talebi', approvals.length, 'karar'], ['kullanicilar', 'Gelen mesaj', incoming.length, 'muzakere']] as [IconName, string, number, string][]).map(([ic, l, v, t]) => (
                <button key={l} type="button" onClick={() => go(t)} className="kz-press rounded-xl bg-white/10 p-2.5 text-left hover:bg-white/15">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/70"><Icon name={ic} className="h-3.5 w-3.5" />{l}</div>
                  <div className={cls('mt-0.5 font-display text-2xl font-bold leading-none', ic === 'zil' && v ? 'text-amber-300' : 'text-white')}>{v}</div>
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="relative -mx-3 overflow-hidden border-b border-line bg-white px-4 pb-4 pt-4 sm:mx-0 sm:mt-3 sm:rounded-card sm:border sm:px-6 sm:shadow-card">
          <span aria-hidden className={cls('absolute inset-y-0 left-0 w-1.5', ACTOR_BG[role])} />
          <div className="flex items-start gap-3">
            <ActorMark role={role} size="lg" className="hidden sm:inline-flex" />
            <div className="min-w-0 flex-1">
              <div className={cls('text-[11px] font-semibold uppercase tracking-[.14em]', ACTOR_TEXT[role])}>{ps?.me?.name ? `Merhaba ${ps.me.name}` : names[role]} · {names[role]}</div>
              <h1 className="font-display text-2xl font-bold leading-tight sm:text-3xl">{org.subsector?.name}</h1>
              {org.leader?.assigned ? <p className="mt-0.5 text-sm text-muted"><Icon name="lider" className="mr-1 inline h-4 w-4 align-[-3px] text-coral-600" />Lider: <b className="text-ink">{org.leader.name}</b>{org.leader.subsector ? ` (${org.leader.subsector})` : ''}</p>
                : <p className="mt-0.5 text-sm text-muted">Ana aktörünüzün lideri henüz atanmadı.</p>}
            </div>
            <button type="button" onClick={() => setWelcome(true)} className="flex-none rounded-full px-3 py-1.5 text-xs font-semibold text-brand-600 ring-1 ring-brand-200 sm:hidden">Rolüm</button>
          </div>
          {ps && ps.stage_count > 0 && <StageProgress index={ps.stage_index} count={ps.stage_count} types={ps.stage_types} className="mt-3" />}
          {StatusStrip}
        </section>
      )}

      <div className="mt-3"><TabBar tabs={tabs} active={tab} onChange={go} /></div>
      <div id="kz-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} key={tab} className={cls('kz-fade mt-3', side[tab] ? 'grid gap-3 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start' : 'mx-auto max-w-4xl space-y-3')}>
        {side[tab] ? <>
          <div className="min-w-0 space-y-3">{content[tab]}</div>
          <aside className="min-w-0 space-y-3" aria-label="Özet bilgiler">{side[tab]}</aside>
        </> : content[tab]}
      </div>

      {welcome && <Welcome role={role} roleName={names[role]} subsector={org.subsector?.name} leaderName={org.leader?.assigned ? org.leader.name : null} isLeader={isLeader} simName={ps?.simulation_name} responsibilities={ps?.role_responsibilities} need={need} names={names} onClose={closeWelcome} />}
    </div>
  );
}

