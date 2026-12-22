'use client';
// Canlı/prova oturumunda alt sektör ve liderlik yönetimi (yalnızca yönetici; RLS admin_all ve admin_* RPC'leri).
// Kodlar yalnızca burada ve yazdırılabilir kod sayfasında görünür; seyirci ekranına ve raporlara yazılmaz.
import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { sb, errText, useLiveRefresh } from '@/lib/supabase';
import { ROLES, roleName, type Role, type Scenario } from '@/lib/types';
import { Badge, Btn, Card, Notice, cls } from '../ui';
import { orgEcon } from '@/lib/orgEcon';
import { fmt } from '@/lib/economy';

const esc = (t: string) => t.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as any)[c]);

export default function OrgLivePanel({ sessionId, sc, view = 'all' }: { sessionId: string; sc: Scenario; view?: 'all' | 'org' | 'taslak' }) {
  const [slug, setSlug] = useState<string | undefined>();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<Role>('uretici');
  const [shownCode, setShownCode] = useState<Record<string, boolean>>({});
  const [qr, setQr] = useState<{ title: string; url: string; img: string } | null>(null);

  const load = useCallback(async () => {
    const c = sb();
    const [s, g, ss, p, la, asg, pr, dr, v] = await Promise.all([
      c.from('sessions').select('id,leader_assessment_open,status,current_stage,mode,simulation_id').eq('id', sessionId).single(),
      c.from('groups').select('id,role,code,leader_code,leader_code_active,leader_participant_id,leader_login_id').eq('session_id', sessionId),
      c.from('subsectors').select('*').eq('session_id', sessionId).order('sort'),
      c.from('participants').select('id,display_name,kind,active,subsector_id,group_id,last_seen').eq('session_id', sessionId),
      c.from('leader_answers').select('*').eq('session_id', sessionId),
      c.from('leader_assignments').select('*').eq('session_id', sessionId).order('assigned_at'),
      c.from('sub_proposals').select('*').eq('session_id', sessionId).order('created_at'),
      c.from('joint_drafts').select('*').eq('session_id', sessionId).order('created_at'),
      c.from('joint_votes').select('*'),
    ]);
    const e = s.error || g.error || ss.error || p.error || la.error || asg.error || pr.error || dr.error;
    if (e) return setErr(errText(e));
    if (!slug && s.data?.mode === 'live') { const sim = await c.from('simulations').select('join_slug').eq('id', s.data.simulation_id).single(); if (sim.data) setSlug(sim.data.join_slug); }
    const draftIds = new Set((dr.data || []).map((x: any) => x.id));
    setD({ s: s.data, groups: g.data, subs: ss.data, parts: p.data, answers: la.data, assign: asg.data, props: pr.data, drafts: dr.data, votes: (v.data || []).filter((x: any) => draftIds.has(x.draft_id)) });
  }, [sessionId, slug]);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(sessionId, load, 12000);

  const run = async (fn: () => PromiseLike<{ data?: any; error: any }>, after?: (data: any) => void) => {
    setBusy(true); setErr('');
    const { data, error } = await fn();
    setBusy(false);
    if (error) setErr(errText(error)); else after?.(data);
    load();
  };
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const codeUrl = (code: string) => `${origin}/k/${slug || ''}?kod=${encodeURIComponent(code)}`;
  const showQr = async (title: string, code: string) => setQr({ title, url: codeUrl(code), img: await QRCode.toDataURL(codeUrl(code), { width: 360, margin: 1 }) });

  const printSheet = async (r: Role) => {
    const g = d.groups.find((x: any) => x.role === r);
    const subs = d.subs.filter((x: any) => x.role === r && x.enabled);
    const rows = await Promise.all(subs.map(async (x: any) => `<div class="c"><img src="${await QRCode.toDataURL(codeUrl(x.code), { width: 220, margin: 1 })}"/><div><b>${esc(x.name)}</b><div class="k">${esc(x.code)}</div><small>${esc(codeUrl(x.code))}</small></div></div>`));
    const lead = g?.leader_code_active && g.leader_code ? `<h2>Lider kodu (yalnızca liderin kendisine verin)</h2><div class="c"><img src="${await QRCode.toDataURL(codeUrl(g.leader_code), { width: 220, margin: 1 })}"/><div><div class="k">${esc(g.leader_code)}</div></div></div>` : '';
    const w = window.open('', '_blank'); if (!w) return setErr('Tarayıcı yeni pencereyi engelledi.');
    w.document.write(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${esc(roleName(sc, r))} kodları</title><style>body{font-family:system-ui,sans-serif;margin:24px}h1{font-size:22px}.c{display:flex;gap:16px;align-items:center;border:1px solid #ccc;border-radius:8px;padding:10px;margin:8px 0;break-inside:avoid}.c img{width:140px;height:140px}.k{font:700 26px monospace;letter-spacing:3px}small{color:#555;word-break:break-all}@media print{button{display:none}}</style></head><body><button onclick="print()">Yazdır</button><h1>${esc(roleName(sc, r))}: alt sektör giriş kodları</h1><p>Her kod yalnızca ilgili alt sektörün ekranını açar. Bu sayfayı katılımcılar dışındaki kişilerle paylaşmayın.</p>${rows.join('')}${lead}</body></html>`);
    w.document.close();
  };

  if (!d) return <Card title="Alt sektör ve liderlik">{err ? <Notice kind="error">{err}</Notice> : 'Yükleniyor…'}</Card>;
  const g = d.groups.find((x: any) => x.role === role);
  const subs = d.subs.filter((x: any) => x.role === role);
  const parts = d.parts.filter((x: any) => x.group_id === g?.id && x.kind === 'alt_sektor');
  const activeN = parts.filter((x: any) => x.active).length;
  const cap = sc.organization?.max_active_per_role ?? 10;
  const leader = d.parts.find((x: any) => x.id === g?.leader_participant_id);
  const answers = d.answers.filter((x: any) => x.role === role).sort((a: any, b: any) => Number(b.total) - Number(a.total));
  const qs = sc.leadership?.questions || [];
  const pname = (id: string) => d.parts.find((x: any) => x.id === id)?.display_name || '—';
  const sname = (id: string) => d.subs.find((x: any) => x.id === id)?.name || '—';
  const drafts = d.drafts.filter((x: any) => x.role === role).slice(-8).reverse();
  const props = d.props.filter((x: any) => x.role === role).slice(-30).reverse();
  const optTitle = (stage: string, k: string) => sc.stages.find((x) => x.key === stage)?.decisions?.[role]?.options.find((o) => o.key === k)?.title || k;

  return (
    <Card title={view === 'taslak' ? 'Ortak karar taslakları ve alt sektör önerileri' : 'Alt sektörler, liderler ve temsilciler (canlı)'} right={<div className="flex flex-wrap gap-1">{ROLES.map((r) => <Btn key={r} small kind={r === role ? 'primary' : 'light'} onClick={() => setRole(r)}>{roleName(sc, r)}</Btn>)}</div>}>
      {err && <div className="mb-2"><Notice kind="error">{err}</Notice></div>}
      {view !== 'taslak' && <>
      {d.s.mode !== 'live' && <div className="mb-2"><Notice>Prova oturumu: alt sektör ve lider kodlarıyla giriş yalnızca yayındaki (canlı) oturumda çalışır. Provada kararları yukarıdaki yönetici araçlarıyla gruplar adına verebilirsiniz.</Notice></div>}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Badge color={activeN >= cap ? 'red' : 'blue'}>Aktif katılımcı {activeN} / {cap}</Badge>
        <Badge color={d.s.leader_assessment_open ? 'green' : 'slate'}>Lider değerlendirmesi {d.s.leader_assessment_open ? 'açık' : 'kapalı'}</Badge>
        <Btn small kind="ghost" disabled={busy} onClick={() => run(() => sb().rpc('admin_leader_assessment', { p_session: sessionId, p_open: !d.s.leader_assessment_open }))}>{d.s.leader_assessment_open ? 'Değerlendirmeyi kapat' : 'Değerlendirmeyi aç (tüm aktörler)'}</Btn>
        <Btn small kind="ghost" disabled={!slug} onClick={() => printSheet(role)}>🖨 Kod ve QR sayfası</Btn>
      </div>

      {qr && (
        <div className="mb-3 flex items-center gap-4 rounded-lg border p-3">
          <img src={qr.img} alt={`${qr.title} QR kodu`} className="h-40 w-40" />
          <div className="min-w-0 text-sm"><b>{qr.title}</b><div className="break-all text-xs text-slate-500">{qr.url}</div><Btn small kind="light" onClick={() => setQr(null)}>Kapat</Btn></div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 xl:grid-cols-2">
        <div>
          <h4 className="mb-1 font-semibold">Lider</h4>
          <div className="rounded-lg border p-2 text-sm">
            {leader ? <>Lider: <b>{leader.display_name}</b> ({sname(leader.subsector_id)}) {g.leader_login_id ? <Badge color="green">giriş yaptı</Badge> : <Badge>henüz giriş yok</Badge>}</> : <span className="text-slate-500">Lider atanmadı.</span>}
            {leader && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="font-mono">{shownCode['L' + role] ? g.leader_code : '••••••••'}</span>
                <Badge color={g.leader_code_active ? 'green' : 'red'}>{g.leader_code_active ? 'etkin' : 'kapalı'}</Badge>
                <Btn small kind="light" onClick={() => setShownCode({ ...shownCode, ['L' + role]: !shownCode['L' + role] })}>{shownCode['L' + role] ? 'Gizle' : 'Göster'}</Btn>
                <Btn small kind="light" disabled={!g.leader_code_active} onClick={() => showQr(`${roleName(sc, role)} lider kodu`, g.leader_code)}>QR</Btn>
                <Btn small kind="light" disabled={busy} onClick={() => confirm('Lider kodu yenilensin mi? Eski kod ve açık lider oturumu hemen geçersiz olur.') && run(() => sb().rpc('admin_leader_code', { p_session: sessionId, p_role: role, p_action: 'yenile' }))}>Kodu yenile</Btn>
                {g.leader_code_active ? <Btn small kind="light" disabled={busy} onClick={() => run(() => sb().rpc('admin_leader_code', { p_session: sessionId, p_role: role, p_action: 'kapat' }))}>Kodu kapat</Btn>
                  : <Btn small kind="light" disabled={busy} onClick={() => run(() => sb().rpc('admin_leader_code', { p_session: sessionId, p_role: role, p_action: 'ac' }))}>Kodu aç</Btn>}
                <Btn small kind="danger" disabled={busy} onClick={() => { const why = prompt('Liderliği sonlandırma gerekçesi:'); if (why !== null) run(() => sb().rpc('admin_end_leader', { p_session: sessionId, p_role: role, p_reason: why })); }}>Liderliği sonlandır</Btn>
              </div>
            )}
          </div>

          <h4 className="mb-1 mt-3 font-semibold">Değerlendirme sonuçları</h4>
          {answers.length === 0 ? <p className="text-sm text-slate-500">Henüz yanıt yok.</p> : (
            <ul className="space-y-1.5 text-sm">
              {answers.map((a: any, i: number) => {
                const p = d.parts.find((x: any) => x.id === a.participant_id);
                return (
                  <li key={a.id} className="rounded-lg border p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>{i + 1}. <b>{p?.display_name}</b> <span className="text-xs text-slate-500">({sname(p?.subsector_id)})</span>{!p?.active && <Badge color="red">pasif</Badge>}</span>
                      <span className="flex items-center gap-2"><b className="tabular-nums">{Number(a.total ?? 0).toLocaleString('tr-TR')} puan</b>
                        <Btn small disabled={busy || !p?.active || g?.leader_participant_id === p?.id} onClick={() => { const why = prompt(`${p?.display_name} lider olarak atansın mı? Gerekçe:`, 'Değerlendirmede en yüksek puan'); if (why !== null) run(() => sb().rpc('admin_assign_leader', { p_session: sessionId, p_role: role, p_participant: p.id, p_reason: why })); }}>{g?.leader_participant_id === p?.id ? 'Lider' : 'Lider ata'}</Btn></span>
                    </div>
                    <details className="mt-1 text-xs"><summary className="cursor-pointer text-slate-500">Yanıtlar ve açık uçlu puanlama</summary>
                      <ul className="mt-1 space-y-1">{qs.map((q) => (
                        <li key={q.key}><b>{q.text}</b>: {q.type === 'acik' ? <>
                          <span className="whitespace-pre-line">{a.answers?.[q.key] || '—'}</span>
                          <span className="ml-2 inline-flex items-center gap-1">puan <input aria-label="Açık uçlu puan" type="number" min={0} max={q.max_points} defaultValue={a.admin_scores?.[q.key] ?? ''} className="w-14 rounded border px-1" onBlur={(e) => e.target.value !== '' && run(() => sb().rpc('admin_leader_score', { p_answer: a.id, p_question: q.key, p_points: Number(e.target.value) }))} />/ {q.max_points}</span></>
                          : <>{q.choices?.[a.answers?.[q.key]]?.text ?? '—'} <span className="text-slate-500">({a.auto_scores?.[q.key] ?? 0} p)</span></>}</li>
                      ))}</ul>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
          {d.assign.filter((x: any) => x.role === role).length > 0 && (
            <details className="mt-2 text-xs"><summary className="cursor-pointer text-slate-500">Liderlik geçmişi</summary>
              <ul className="mt-1 space-y-0.5">{d.assign.filter((x: any) => x.role === role).map((x: any) => <li key={x.id}>{new Date(x.assigned_at).toLocaleTimeString('tr-TR')} · {x.display_name} ({x.total ?? '—'} p) · {x.reason || ''}{x.ended_at ? ` → ${new Date(x.ended_at).toLocaleTimeString('tr-TR')} bitti: ${x.end_reason}` : ' · görevde'}</li>)}</ul>
            </details>
          )}
        </div>

        <div>
          <h4 className="mb-1 font-semibold">Alt sektörler, kodlar ve katılımcılar</h4>
          <ul className="space-y-1.5 text-sm">
            {subs.map((x: any) => {
              const ps = parts.filter((p: any) => p.subsector_id === x.id);
              return (
                <li key={x.id} className={cls('rounded-lg border p-2', !x.enabled && 'bg-slate-50 opacity-70')}>
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="basis-full leading-snug">{x.name}</b>
                    <span className="font-mono text-xs">{shownCode[x.id] ? x.code : '••••••'}</span>
                    <Btn small kind="light" onClick={() => setShownCode({ ...shownCode, [x.id]: !shownCode[x.id] })}>{shownCode[x.id] ? 'Gizle' : 'Göster'}</Btn>
                    <Btn small kind="light" disabled={!x.enabled} onClick={() => showQr(x.name, x.code)}>QR</Btn>
                    <Btn small kind="light" disabled={busy} onClick={() => confirm('Kod yenilensin mi? Eski kodla yeni giriş yapılamaz (mevcut girişler sürer).') && run(() => sb().rpc('admin_subsector_regen_code', { p_subsector: x.id }))}>Kodu yenile</Btn>
                    <select aria-label={`${x.name} temsil eden`} title="Kendi katılımcısı yoksa oyunu verecek alt sektör" className="max-w-[11rem] rounded border px-1 text-xs" value={x.represented_by || ''} disabled={busy}
                      onChange={(e) => run(() => sb().rpc('admin_subsector_represent', { p_subsector: x.id, p_by: e.target.value || null }))}>
                      <option value="">temsil: yok</option>
                      {subs.filter((y: any) => y.id !== x.id && !y.represented_by).map((y: any) => <option key={y.id} value={y.id}>temsil: {y.name}</option>)}
                    </select>
                    <Btn small kind={x.enabled ? 'light' : 'ok'} disabled={busy} onClick={() => run(() => sb().rpc('admin_subsector_upsert', { p_session: sessionId, p_role: role, p_key: x.key, p_name: x.name, p_desc: x.description, p_enabled: !x.enabled, p_sort: x.sort }))}>{x.enabled ? 'Kapat' : 'Aç'}</Btn>
                  </div>
                  {ps.length > 0 && (
                    <ul className="mt-1 space-y-0.5 pl-2 text-xs">{ps.map((p: any) => (
                      <li key={p.id} className="flex flex-wrap items-center gap-2">
                        <span className={cls(!p.active && 'text-slate-400 line-through')}>{p.display_name}</span>
                        {g?.leader_participant_id === p.id && <Badge color="violet">lider</Badge>}
                        <select aria-label="Alt sektörü değiştir" className="rounded border px-1" value={p.subsector_id} onChange={(e) => run(() => sb().rpc('admin_participant_set', { p_participant: p.id, p_active: p.active, p_subsector: e.target.value }))}>
                          {subs.map((y: any) => <option key={y.id} value={y.id}>{y.name}</option>)}
                        </select>
                        <button className="text-brand-600 underline" disabled={busy} onClick={() => run(() => sb().rpc('admin_participant_set', { p_participant: p.id, p_active: !p.active, p_subsector: null }))}>{p.active ? 'pasifleştir' : 'etkinleştir'}</button>
                      </li>
                    ))}</ul>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="mt-2"><Btn small kind="ghost" disabled={busy} onClick={() => { const n = prompt('Yeni alt sektör adı:'); if (n?.trim()) run(() => sb().rpc('admin_subsector_upsert', { p_session: sessionId, p_role: role, p_key: 'ek_' + Date.now().toString(36), p_name: n.trim(), p_desc: '', p_enabled: true, p_sort: subs.length + 1 })); }}>+ Bu oturuma alt sektör ekle</Btn></div>
        </div>
      </div>

      </>}
      {view !== 'org' && <>
      <div className={view === 'taslak' ? 'grid grid-cols-1 gap-4 [&>*]:min-w-0 xl:grid-cols-2' : 'mt-4 grid grid-cols-1 gap-4 [&>*]:min-w-0 xl:grid-cols-2'}>
        <div>
          <h4 className="mb-1 font-semibold">Ortak karar taslakları</h4>
          {drafts.length === 0 ? <p className="text-sm text-slate-500">Taslak yok.</p> : (
            <ul className="space-y-1.5 text-sm">{drafts.map((x: any) => {
              const vs = d.votes.filter((v: any) => v.draft_id === x.id);
              return (
                <li key={x.id} className="rounded-lg border p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>{x.kind === 'karar' ? optTitle(x.stage_key, x.option_key) : `Onay yanıtı: ${x.approve ? 'onay' : 'ret'}`} <span className="text-xs text-slate-500">({x.stage_key})</span></span>
                    <Badge color={x.status === 'iletildi' ? 'green' : x.status === 'acik' ? 'amber' : 'slate'}>{x.status === 'iletildi' ? `iletildi ${x.support_count}/${x.required_count}${x.sent_via === 'yonetici_ortak' ? ' (yönetici)' : ''}` : x.status === 'acik' ? `açık · destek ${vs.filter((v: any) => v.support).length}` : 'geri çekildi'}</Badge>
                  </div>
                  {vs.length > 0 && <div className="mt-1 text-xs text-slate-600">{vs.map((v: any) => `${sname(v.subsector_id)}: ${v.support ? 'destek' : 'karşı'}`).join(' · ')}</div>}
                  {x.status === 'acik' && <Btn small kind="danger" disabled={busy} onClick={() => { const why = prompt('Yönetici olarak, destek eşiğine bakılmadan iletme gerekçesi (kayda geçer):'); if (why?.trim()) run(() => sb().rpc('admin_send_joint', { p_draft: x.id, p_reason: why })); }}>Yönetici olarak ilet</Btn>}
                </li>
              );
            })}</ul>
          )}
        </div>
        <div>
          <h4 className="mb-1 font-semibold">Alt sektör önerileri ve seyirci ekranı</h4>
          {props.length === 0 ? <p className="text-sm text-slate-500">Öneri yok.</p> : (
            <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">{props.map((x: any) => (
              <li key={x.id} className={cls('rounded border p-1.5', x.withdrawn && 'text-slate-400 line-through')}>
                <div className="flex items-start justify-between gap-2">
                  <span><b>{sname(x.subsector_id)}</b> → {optTitle(x.stage_key, x.option_key)} <span className="text-xs text-slate-500">({x.stage_key}, {pname(x.participant_id)})</span></span>
                  <label className="flex flex-none items-center gap-1 text-xs"><input type="checkbox" checked={!!x.is_public} disabled={busy || x.withdrawn} onChange={(e) => run(() => sb().rpc('admin_proposal_public', { p_proposal: x.id, p_public: e.target.checked }))} /> seyirciye göster</label>
                </div>
                {x.rationale && <div className="text-xs text-slate-600">{x.rationale}</div>}
              </li>
            ))}</ul>
          )}
        </div>
      </div>
      </>}
      <p className="mt-3 text-xs text-slate-500">Seyirci ekranı: <a className="underline" href={slug ? `/seyirci/${slug}` : '#'} target="_blank">/seyirci/{slug}</a>. Seyirci ekranında katılımcı adı ve kod gösterilmez; öneriler yalnızca “seyirciye göster” işaretlenirse görünür.</p>
    </Card>
  );
}

/** Yönetici canlı panelinde kaynak ekonomisi özeti (prova oturumları dahil; admin_public_org). */
export function EconLiveCard({ sessionId }: { sessionId: string }) {
  const [pub, setPub] = useState<any>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await sb().rpc('admin_public_org', { p_session: sessionId });
    if (error) setErr(errText(error)); else { setErr(''); setPub(data); }
  }, [sessionId]);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(sessionId, load, 12000);
  const eco = pub ? orgEcon(pub) : null;
  if (err) return <Card title="Kaynak ekonomisi"><Notice kind="error">{err}</Notice></Card>;
  if (!eco) return null;
  return (
    <Card title={`Kaynak ekonomisi (dönem ${eco.period})`}>
      <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-3">
        <table className="w-full text-xs lg:col-span-2"><thead><tr className="text-left text-slate-500"><th>Kaynak</th><th className="text-right">Arz</th><th className="text-right">Talep</th><th className="text-right">İthalat</th><th className="text-right">Denge</th></tr></thead>
          <tbody>{eco.now.resources.map((r) => <tr key={r.key} className="border-t"><td>{r.label} ({r.unit})</td><td className="text-right">{fmt(r.supply)}</td><td className="text-right">{fmt(r.demand)}</td><td className="text-right">{fmt(r.imports)}</td><td className={cls('text-right', r.balance < -0.01 && 'font-semibold text-rose-600')}>{fmt(r.balance)}</td></tr>)}</tbody></table>
        <div className="space-y-2 text-xs">
          {eco.risks.length > 0 && <div><b>Sonraki dönem riskleri</b><ul className="list-disc pl-4">{eco.risks.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          {eco.now.chains.length > 0 && <div><b>Zincirleme etkiler</b><ul className="list-disc pl-4">{eco.now.chains.map((c, i) => <li key={i}>{c.note}</li>)}</ul></div>}
          {eco.now.investments.length > 0 && <div><b>Yatırımlar</b><ul className="list-disc pl-4">{eco.now.investments.map((v, i) => <li key={i}>{v.label}: {v.ready ? 'devrede' : `${v.ready_period}. dönemde`}</li>)}</ul></div>}
        </div>
      </div>
    </Card>
  );
}
