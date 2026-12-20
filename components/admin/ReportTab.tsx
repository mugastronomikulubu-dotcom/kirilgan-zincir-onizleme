'use client';
import { useEffect, useState } from 'react';
import { sb, errText } from '@/lib/supabase';
import { buildReport } from '@/lib/report';
import { buildOrgReport } from '@/lib/orgReport';
import { orgEvents } from '@/lib/orgEcon';
import { normalizeScenario } from '@/lib/scenario';
import OrgReportView from '../OrgReportView';
import { ROLES, roleName, type SimulationRow } from '@/lib/types';
import { Badge, Btn, Card, Notice, cls, inputCls } from '../ui';

export async function loadReportData(sessionId: string) {
  const c = sb();
  const [s, dec, ap, ev, sc] = await Promise.all([
    c.from('sessions').select('*').eq('id', sessionId).single(),
    c.from('decisions').select('*').eq('session_id', sessionId).order('created_at'),
    c.from('approvals').select('*').eq('session_id', sessionId),
    c.from('score_events').select('*').eq('session_id', sessionId).order('seq'),
    c.rpc('admin_session_scores', { p_session: sessionId }),
  ]);
  const e = s.error || dec.error || ap.error || ev.error || sc.error;
  if (e) throw e;
  return { session: s.data, decisions: dec.data!, approvals: ap.data!, events: ev.data!, scores: sc.data };
}

/** Alt sektör / ortak karar / ekonomi kayıtları (yalnızca senaryoda organizasyon veya ekonomi varsa). */
export async function loadOrgReport(sessionId: string, d: Awaited<ReturnType<typeof loadReportData>>) {
  const scn = d.session.scenario;
  if (!scn?.organization?.enabled && !scn?.economy) return null;
  const c = sb();
  const [ss, pr, dr, asg, pub] = await Promise.all([
    c.from('subsectors').select('id,role,name').eq('session_id', sessionId),
    c.from('sub_proposals').select('*').eq('session_id', sessionId),
    c.from('joint_drafts').select('*').eq('session_id', sessionId),
    c.from('leader_assignments').select('*').eq('session_id', sessionId).order('assigned_at'),
    c.rpc('admin_public_org', { p_session: sessionId }),
  ]);
  const err = ss.error || pr.error || dr.error || asg.error || pub.error;
  if (err) throw err;
  const ids = (dr.data || []).map((x: any) => x.id);
  const v = ids.length ? await c.from('joint_votes').select('*').in('draft_id', ids) : { data: [], error: null };
  if (v.error) throw v.error;
  const parts = asg.data?.length ? (await c.from('participants').select('id,subsector_id').in('id', asg.data.map((a: any) => a.participant_id).filter(Boolean))).data || [] : [];
  const assignments = (asg.data || []).map((a: any) => ({ ...a, subsector_name: (ss.data || []).find((x: any) => x.id === parts.find((p: any) => p.id === a.participant_id)?.subsector_id)?.name }));
  return buildOrgReport({ scenario: normalizeScenario(scn), decisions: d.decisions, approvals: d.approvals, subsectors: ss.data!, proposals: pr.data!, drafts: dr.data!,
    votes: v.data as any[], assignments, econEvents: orgEvents(pub.data), finalPeriod: Math.max(0, d.session.current_stage) });
}

export default function ReportTab({ sim }: { sim: SimulationRow }) {
  const [sessions, setSessions] = useState<any[]>([]);
  const [sid, setSid] = useState('');
  const [rep, setRep] = useState<any>(null);
  const [approved, setApproved] = useState(false);
  const [msg, setMsg] = useState<{ k: any; t: string } | null>(null);
  const [aiOn, setAiOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await sb().from('sessions').select('id,mode,status,created_at,archived,report,report_approved').eq('simulation_id', sim.id).order('created_at', { ascending: false });
      setSessions(data || []);
      const first = data?.find((x: any) => x.mode === 'live' && !x.archived) || data?.[0];
      if (first) pick(first);
    })();
    fetch('/api/ai').then((r) => r.json()).then((j) => setAiOn(!!j.enabled)).catch(() => {});
  }, [sim.id]); // eslint-disable-line

  const pick = (s: any) => { setSid(s.id); setRep(s.report); setApproved(s.report_approved); setMsg(null); };

  const generate = async () => {
    setBusy(true);
    try {
      const d = await loadReportData(sid);
      const r: any = buildReport({ scenario: d.session.scenario, decisions: d.decisions, approvals: d.approvals, events: d.events, scores: d.scores });
      const org = await loadOrgReport(sid, d);
      if (org) r.org = org;
      setRep(r); setMsg({ k: 'ok', t: 'Rapor kayıtlardan oluşturuldu. İnceleyip düzenleyin, sonra kaydedin.' });
    } catch (e) { setMsg({ k: 'error', t: errText(e) }); }
    setBusy(false);
  };
  const enrich = async () => {
    setBusy(true);
    try {
      const token = (await sb().auth.getSession()).data.session?.access_token;
      const r = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ action: 'report', report: rep }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const n = { ...rep, overall: j.overall || rep.overall, lessons: j.lessons?.length ? j.lessons : rep.lessons, groups: { ...rep.groups } };
      for (const role of ROLES) if (j.groups?.[role]) n.groups[role] = { ...n.groups[role], notes: j.groups[role] };
      setRep(n); setMsg({ k: 'ok', t: 'Yapay zekâ değerlendirme metinleri eklendi. Puanlar değişmedi; metinleri kontrol edin.' });
    } catch (e) { setMsg({ k: 'error', t: errText(e) }); }
    setBusy(false);
  };
  const save = async (appr: boolean) => {
    const { error } = await sb().from('sessions').update({ report: rep, report_approved: appr }).eq('id', sid);
    if (error) return setMsg({ k: 'error', t: errText(error) });
    await sb().from('audit_log').insert({ simulation_id: sim.id, session_id: sid, actor: 'yonetici', action: appr ? 'rapor_onaylandi' : 'rapor_kaydedildi', detail: {} });
    await sb().rpc('admin_touch', { p_session: sid });
    setApproved(appr); setMsg({ k: 'ok', t: appr ? 'Rapor onaylandı; katılımcılar kendi ekranlarında görebilir.' : 'Rapor kaydedildi (katılımcılara kapalı).' });
  };
  const exportCsv = async () => {
    const d = await loadReportData(sid);
    const sc = d.session.scenario;
    const rows: any[][] = [['zaman', 'asama', 'grup', 'secenek', 'durum', 'sonuc', 'gonderim']];
    for (const x of d.decisions) rows.push([x.created_at, sc.stages.find((s: any) => s.key === x.stage_key)?.title || x.stage_key, roleName(sc, x.role), sc.stages.find((s: any) => s.key === x.stage_key)?.decisions?.[x.role]?.options.find((o: any) => o.key === x.option_key)?.title || x.option_key, x.status, x.outcome || '', x.via]);
    rows.push([]); rows.push(['sira', 'tur', 'grup', 'olcut', 'degisim', 'once', 'sonra', 'gerekce']);
    for (const e of d.events) rows.push([e.seq, e.kind, e.role || '', e.metric, e.delta, e.before_val ?? '', e.after_val ?? '', e.reason || '']);
    const csv = '﻿' + rows.map((r) => r.map((v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `kirilgan-zincir-kayitlar.csv`; a.click();
  };
  const set = (fn: (r: any) => void) => { const n = structuredClone(rep); fn(n); setRep(n); };

  return (
    <div className="space-y-4">
      <Card title="Oturum seçin">
        <div className="flex flex-wrap gap-2">
          {sessions.map((s) => (
            <button key={s.id} onClick={() => pick(s)} className={cls('rounded-lg border px-3 py-1.5 text-sm', sid === s.id && 'border-brand-600 bg-brand-50')}>
              {s.mode === 'live' ? '🎯 Canlı' : '🧪 Prova'} · {new Date(s.created_at).toLocaleString('tr-TR')} {s.archived && '(arşiv)'} {s.report_approved && '✓'}
            </button>
          ))}
          {!sessions.length && <span className="text-sm text-slate-500">Henüz oturum yok.</span>}
        </div>
        {sid && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn disabled={busy} onClick={generate}>{rep ? 'Raporu yeniden oluştur' : 'Final raporu oluştur'}</Btn>
            {rep && aiOn && <Btn kind="ghost" disabled={busy} onClick={enrich}>Gemini ile değerlendirme metni ekle</Btn>}
            {rep && <Btn kind="ghost" onClick={() => save(false)}>Kaydet</Btn>}
            {rep && !approved && <Btn kind="ok" onClick={() => save(true)}>✓ Onayla ve katılımcılara aç</Btn>}
            {approved && <><Badge color="green">Katılımcılara açık</Badge><Btn small kind="ghost" onClick={() => save(false)}>Katılımcılardan gizle</Btn></>}
            {rep && <a className="rounded-lg border px-4 py-2" href={`/yonetici/rapor/${sid}`} target="_blank">PDF olarak yazdır ↗</a>}
            <Btn kind="ghost" onClick={exportCsv}>Kayıtları CSV indir</Btn>
            {rep && <Btn kind="ghost" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rep, null, 2)], { type: 'application/json' })); a.download = 'final-raporu.json'; a.click(); }}>JSON indir</Btn>}
          </div>
        )}
      </Card>
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
      {rep && (
        <>
          <Card title="Genel simülasyon raporu">
            <p className="text-xs text-slate-500">{rep.method}</p>
            <div className="mt-2 grid gap-3 md:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">İstikrar</div><b className="text-xl">{rep.stability.initial} → {rep.stability.final}</b> <span className={rep.stability.change >= 0 ? 'text-emerald-600' : 'text-rose-600'}>({rep.stability.change >= 0 ? '+' : ''}{rep.stability.change})</span></div>
              <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Onay süreçleri</div>{rep.approvals.total} talep · {rep.approvals.approved} onay · {rep.approvals.rejected} ret · {rep.approvals.expired} süre aşımı</div>
              <div className="rounded-lg bg-slate-50 p-3"><div className="text-xs text-slate-500">Güçlü / zayıf</div><div className="text-sm text-emerald-700">{rep.strengths.join(', ') || '—'}</div><div className="text-sm text-rose-700">{rep.weaknesses.join(', ') || '—'}</div></div>
            </div>
            <label className="mt-3 block text-sm font-medium">Genel değerlendirme</label>
            <textarea className={cls(inputCls, 'min-h-[90px]')} value={rep.overall} onChange={(e) => set((r) => { r.overall = e.target.value; })} />
            <label className="mt-3 block text-sm font-medium">Öğrenilen dersler (her satır bir madde)</label>
            <textarea className={cls(inputCls, 'min-h-[90px]')} value={rep.lessons.join('\n')} onChange={(e) => set((r) => { r.lessons = e.target.value.split('\n').filter((x: string) => x.trim()); })} />
            <div className="mt-3 text-sm"><b>Kriz aşamaları ve kararlar</b>
              {rep.stages.map((s: any, i: number) => <div key={i} className="mt-1"><span className="text-slate-500">{i + 1}. {s.title}:</span> {s.decisions.map((d: any) => `${d.role} → ${d.option} (${d.outcome})`).join(' · ') || '—'}</div>)}
            </div>
          </Card>
          {rep.org && <Card title="Alt sektörler, ortak kararlar ve kaynak ekonomisi"><OrgReportView org={rep.org} /></Card>}
          <Card title="Final sıralaması (grup katkı puanı)">
            <ol className="space-y-1">{rep.ranking.map((r: any) => <li key={r.role} className="flex justify-between border-b py-1 text-sm"><span><b>{r.rank}.</b> {r.name} <span className="text-slate-500">– {r.rationale}</span></span><b>{r.score}</b></li>)}</ol>
          </Card>
          <div className="grid gap-3 lg:grid-cols-2">
            {ROLES.map((role) => {
              const g = rep.groups[role];
              return (
                <Card key={role} title={`Karar karnesi: ${g.name}`} right={<b>{g.score} puan</b>}>
                  <div className="space-y-1 text-sm">
                    {g.decisions.map((d: any, i: number) => <div key={i}><span className="text-slate-500">{d.stage}:</span> {d.option} <span className="text-xs text-slate-500">({d.outcome})</span></div>)}
                    <p className="pt-1"><span className="text-emerald-700">Olumlu yönler:</span> {g.positives.join(', ') || '—'}</p>
                    <p><span className="text-rose-700">Eksiklikler:</span> {g.negatives.join(', ') || '—'}</p>
                    {g.effects_on_others.length > 0 && <p><span className="text-slate-500">Diğer gruplara etkiler:</span> {g.effects_on_others.join(' ')}</p>}
                    <p><span className="text-slate-500">İş birliği:</span> {g.cooperation}</p>
                    {g.improvements.length > 0 && <p><span className="text-slate-500">Geliştirilebilecek noktalar:</span> {g.improvements.join(' ')}</p>}
                    {g.alternatives.length > 0 && <ul className="list-disc pl-5">{g.alternatives.map((a: string, i: number) => <li key={i}>{a}</li>)}</ul>}
                    <textarea className={cls(inputCls, 'mt-2 min-h-[60px]')} placeholder="Yönetici değerlendirme notu (katılımcılar görür)" value={g.notes || ''} onChange={(e) => set((r) => { r.groups[role].notes = e.target.value; })} />
                  </div>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
