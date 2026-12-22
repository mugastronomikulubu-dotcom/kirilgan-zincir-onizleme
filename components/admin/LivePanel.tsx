'use client';
import { FeedbackControl } from './FeedbackTab';
import OrgLivePanel, { EconLiveCard } from './OrgLivePanel';
import { useCallback, useEffect, useRef, useState } from 'react';
import { sb, errText, useLiveRefresh } from '@/lib/supabase';
import { ROLES, roleName, type SessionRow } from '@/lib/types';
import { outcomeText } from '../ParticipantView';
import { Badge, Btn, Card, Countdown, Delta, Gauge, Indicators, Notice, cls, inputCls, stageLabel } from '../ui';
import { ActorMark, Icon, StatCard } from '../kimlik';
import { StageProgress } from '../AsamaIzi';
import AsamaAktar from './AsamaAktar';

const apprColor: Record<string, any> = { pending: 'amber', approved: 'green', rejected: 'red', expired: 'red', cancelled: 'slate' };
const apprText: Record<string, string> = { pending: 'Bekliyor', approved: 'Onaylandı', rejected: 'Reddedildi', expired: 'Süre doldu', cancelled: 'İptal' };

export type LiveView = 'all' | 'kontrol' | 'kararlar' | 'onay' | 'gosterge' | 'org';
export default function LivePanel({ sessionId, testMode, view = 'all' }: { sessionId: string; testMode?: boolean; view?: LiveView }) {
  const show = (...v: LiveView[]) => view === 'all' || v.includes(view);
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [adj, setAdj] = useState({ kind: 'group', role: 'uretici', metric: '', delta: 0, reason: '' });
  const autoRef = useRef<string>('');

  const load = useCallback(async () => {
    const c = sb();
    const [s, dec, ap, ev, sc, pub, parts] = await Promise.all([
      c.from('sessions').select('*').eq('id', sessionId).single(),
      c.from('decisions').select('*').eq('session_id', sessionId).order('created_at'),
      c.from('approvals').select('*').eq('session_id', sessionId).order('created_at'),
      c.from('score_events').select('*').eq('session_id', sessionId).order('seq', { ascending: false }).limit(300),
      c.rpc('admin_session_scores', { p_session: sessionId }),
      c.rpc('admin_public_core', { p_session: sessionId }),
      c.from('participants').select('id,display_name,is_rep,last_seen,group_id').eq('session_id', sessionId),
    ]);
    const e = s.error || dec.error || ap.error || ev.error || sc.error || pub.error;
    if (e) return setErr(errText(e));
    setD({ s: s.data as SessionRow, dec: dec.data, ap: ap.data, ev: ev.data, scores: sc.data, pub: pub.data, parts: parts.data || [] });
  }, [sessionId]);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(sessionId, load, 6000);

  const run = async (fn: () => PromiseLike<{ error: any }>) => {
    setBusy(true); setErr('');
    const { error } = await fn();
    setBusy(false);
    if (error) setErr(errText(error));
    load();
  };
  const ctl = (action: string, value?: number) => run(() => sb().rpc('admin_control', { p_session: sessionId, p_action: action, p_value: value ?? null }));

  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  const offset = d?.pub?.now ? new Date(d.pub.now).getTime() - Date.now() : 0;
  const timeUp = d?.s?.stage_status === 'open' && d?.s?.status === 'running' && d.s.stage_deadline && new Date(d.s.stage_deadline).getTime() <= now + offset;
  const overdueAppr = d?.ap?.some((a: any) => a.status === 'pending' && a.deadline && new Date(a.deadline).getTime() <= now + offset);
  useEffect(() => {
    if (!d) return;
    if (overdueAppr) sb().rpc('admin_control', { p_session: sessionId, p_action: 'expire_approvals' }).then(() => load());
    if (timeUp && d.s.scenario?.settings?.auto_close_on_timeout && autoRef.current !== 'close' + d.s.current_stage) { autoRef.current = 'close' + d.s.current_stage; ctl('close_stage'); }
  }, [timeUp, overdueAppr]); // eslint-disable-line

  if (!d) return <Card>{err ? <Notice kind="error">{err}</Notice> : 'Yükleniyor…'}</Card>;
  const { s, dec, ap, ev, scores, pub } = d;
  const sc = s.scenario;
  const st = s.current_stage >= 0 ? sc.stages[s.current_stage] : null;
  const curDec = (r: string) => dec.filter((x: any) => x.stage_key === st?.key && x.role === r).sort((a: any, b: any) => b.created_at.localeCompare(a.created_at));
  const deciding = st ? ROLES.filter((r) => st.decisions?.[r]) : [];
  const done = deciding.filter((r) => curDec(r).some((x: any) => x.status === 'final' || x.status === 'pending_approval'));
  const pending = ap.filter((a: any) => a.status === 'pending');
  const optTitle = (stageKey: string, r: string, k: string) => sc.stages.find((x: any) => x.key === stageKey)?.decisions?.[r]?.options.find((o: any) => o.key === k)?.title || k;
  const indLabel = (k: string) => sc.scoring.indicators.find((i: any) => i.key === k)?.label || sc.scoring.criteria.find((i: any) => i.key === k)?.label || k;
  const stageEv = ev.filter((e: any) => e.kind === 'country' && (!st || e.stage_key === st.key || !e.stage_key));
  const ranking = ROLES.map((r) => ({ r, t: scores.groups[r]?.total ?? 0 })).sort((a, b) => b.t - a.t);
  const stageTypes: string[] = sc.stages.map((x: any) => x.type || 'decision');

  const PuanDegisim = () => (
    <Card title="Puan değişimleri (bu aşama)">
          <div className="max-h-[420px] space-y-1.5 overflow-y-auto">
            {stageEv.length === 0 && <p className="text-sm text-slate-500">Bu aşamada henüz değişim yok.</p>}
            {stageEv.map((e: any) => (
              <div key={e.seq} className="flex items-start justify-between gap-2 border-b pb-1.5 text-sm">
                <div className="min-w-0">
                  <div className="font-medium">{indLabel(e.metric)}</div>
                  <div className="truncate text-xs text-slate-500" title={e.reason}>{e.role ? roleName(sc, e.role) + ' · ' : ''}{e.reason}</div>
                </div>
                <div className="flex-none text-right tabular-nums"><span className="text-slate-500">{Number(e.before_val)} → </span><b>{Number(e.after_val)}</b> <Delta v={Number(e.delta)} /></div>
              </div>
            ))}
          </div>
        </Card>
  );
  const OnayListesi = () => (
    <Card title="Aktörler arası onay talepleri">
      {ap.length === 0 ? <p className="text-sm text-slate-500">Bu oturumda henüz onay talebi yok.</p> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-1">Aşama</th><th>Talep eden → onaylayacak</th><th>Seçenek</th><th>Durum</th><th>Süre</th><th></th></tr></thead>
          <tbody>{[...ap].reverse().map((a: any) => {
            const dd = dec.find((x: any) => x.id === a.decision_id);
            return (
              <tr key={a.id} className="border-t align-top">
                <td className="py-1.5">{sc.stages.find((y: any) => y.key === dd?.stage_key)?.title || '—'}</td>
                <td>{dd ? roleName(sc, dd.role) : '—'} → <b>{roleName(sc, a.approver_role)}</b></td>
                <td>{dd ? optTitle(dd.stage_key, dd.role, dd.option_key) : '—'}</td>
                <td><Badge color={apprColor[a.status]}>{apprText[a.status]}</Badge></td>
                <td className="whitespace-nowrap text-xs text-slate-500">{a.deadline ? new Date(a.deadline).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                <td className="whitespace-nowrap">{a.status === 'pending' && <span className="flex gap-1"><Btn small kind="ok" disabled={busy} onClick={() => run(() => sb().rpc('admin_respond_approval', { p_approval: a.id, p_approve: true }))}>Onayla</Btn><Btn small kind="danger" disabled={busy} onClick={() => run(() => sb().rpc('admin_respond_approval', { p_approval: a.id, p_approve: false }))}>Reddet</Btn></span>}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
      <p className="mt-2 text-xs text-slate-500">Onay talepleri normalde ilgili aktörün lideri ve alt sektörleri tarafından ortak taslakla yanıtlanır. Yönetici yanıtı, katılımcı yanıt veremediğinde kullanılmalıdır.</p>
    </Card>
  );

  return (
    <div className="space-y-4">
      {testMode && <Notice kind="info">🧪 Prova modu: bu oturumun verileri gerçek etkinlikten tamamen ayrıdır. Grupların yerine karar verebilir, onay/ret deneyebilirsiniz.</Notice>}
      {err && <Notice kind="error">{err}</Notice>}
      {timeUp && <Notice kind="warn"><div className="flex flex-wrap items-center gap-2">⏰ <b>Karar süresi doldu.</b> {deciding.length - done.length} grup karar göndermedi.
        <Btn small kind="ghost" onClick={() => ctl('extend', 60)}>+1 dk ek süre</Btn><Btn small kind="ghost" onClick={() => ctl('extend', 180)}>+3 dk</Btn><Btn small onClick={() => ctl('close_stage')}>Aşamayı kapat</Btn></div></Notice>}

      {show('kontrol') && <>
      <section className="overflow-hidden rounded-card border border-line bg-white shadow-card">
        <div className="kz-band kz-topo px-4 py-4 text-white sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-sm text-white/75">
                <span className="font-semibold uppercase tracking-wider text-accent-200">{s.stage_status === 'idle' ? 'Henüz başlamadı' : stageLabel(s.current_stage, sc.stages.length, stageTypes)}</span>
                <span className={cls('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold', s.status === 'running' ? 'bg-emerald-500/20 text-emerald-200' : s.status === 'paused' ? 'bg-amber-400/20 text-amber-200' : 'bg-white/10 text-white/80')}>
                  <span className={cls('h-1.5 w-1.5 rounded-full', s.status === 'running' ? 'bg-emerald-300' : s.status === 'paused' ? 'bg-amber-300' : 'bg-white/60')} />{({ ready: 'Hazır', running: 'Devam ediyor', paused: 'Duraklatıldı', finished: 'Tamamlandı' } as any)[s.status]}</span>
                {s.stage_status === 'closed' && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs font-semibold">Aşama kapalı</span>}
              </div>
              <div className="mt-0.5 font-display text-2xl font-bold leading-tight sm:text-3xl">{st?.title || 'Başlangıç'}</div>
            </div>
            {s.stage_status === 'open' && (s.stage_deadline || s.status === 'paused') && <div className="rounded-xl bg-white px-3 py-1.5"><Countdown key={s.stage_deadline + pub.now} deadline={s.stage_deadline} serverNow={pub.now} pausedSec={s.status === 'paused' ? s.paused_remaining_sec : null} big /></div>}
          </div>
          {sc.stages.length > 0 && <StageProgress index={s.current_stage} count={sc.stages.length} types={stageTypes} tone="dark" className="mt-4" />}
        </div>
        {/* Üç küme: akış (belirgin), süre (günlük), sonlandırma (ayrı ve uyarı renginde) */}
        <div className="p-4 sm:px-5">
          {s.status === 'ready' && <Btn disabled={busy || !sc.stages.length} onClick={() => ctl('open_stage', 0)}><Icon name="oynat" className="h-4 w-4" />Simülasyonu başlat</Btn>}
          {s.status === 'finished' && <p className="text-sm text-slate-600">Bu oturum yönetici tarafından sonlandırıldı.</p>}
          {s.status !== 'ready' && s.status !== 'finished' && <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end lg:gap-x-6">
            <div role="group" aria-label="Aşama akışı" className="min-w-0">
              <div className="mb-1.5 text-xs font-semibold text-muted">Aşama</div>
              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                <Btn disabled={busy || s.current_stage + 1 >= sc.stages.length} onClick={() => confirm('Bu aşama kapatılıp sonraki aşama açılsın mı?') && ctl('next')}><Icon name="ok" className="h-4 w-4" />Sonraki aşama</Btn>
                {s.stage_status === 'open' ? <Btn kind="ghost" disabled={busy} onClick={() => ctl('close_stage')}>Aşamayı kapat</Btn> : <Btn kind="ghost" disabled={busy} onClick={() => ctl('reopen_stage', 120)}>Yeniden aç (2 dk)</Btn>}
                <select aria-label="Aşamaya git" className="min-h-[46px] w-full min-w-0 rounded-xl border border-line bg-white px-2 text-base sm:w-40 sm:text-sm" value="" onChange={(e) => e.target.value && confirm('Seçilen aşamaya geçilsin mi?') && ctl('open_stage', Number(e.target.value))}>
                  <option value="">Aşamaya git…</option>{sc.stages.map((x: any, i: number) => <option key={x.key} value={i}>{i + 1}. {x.title}</option>)}
                </select>
              </div>
            </div>
            <div role="group" aria-label="Süre">
              <div className="mb-1.5 text-xs font-semibold text-muted">Süre</div>
              <div className="grid grid-cols-[1.6fr_1fr_1fr] gap-2 sm:flex">
                {s.status === 'running' ? <Btn kind="ghost" disabled={busy} onClick={() => ctl('pause')}><Icon name="duraklat" className="h-4 w-4" />Duraklat</Btn> : <Btn kind="ok" disabled={busy} onClick={() => ctl('resume')}><Icon name="oynat" className="h-4 w-4" />Devam et</Btn>}
                <Btn kind="ghost" disabled={busy || s.stage_status !== 'open'} onClick={() => ctl('extend', 60)}>+1 dk</Btn>
                <Btn kind="ghost" disabled={busy || s.stage_status !== 'open'} onClick={() => ctl('extend', 300)}>+5 dk</Btn>
              </div>
            </div>
            <div className="border-t border-line pt-4 lg:ml-auto lg:border-t-0 lg:pt-0">
              <Btn kind="danger" disabled={busy} onClick={() => confirm('Simülasyon sonlandırılsın mı? Bu işlemden sonra karar alınamaz.') && ctl('finish')}>Simülasyonu sonlandır</Btn>
            </div>
          </div>}
        </div>
        <AsamaAktar s={s} onDone={load} />
      </section>

      <div className="grid grid-cols-2 [&>*]:min-w-0 gap-3 lg:grid-cols-4">
        <StatCard icon="oy" tone="brand" label="Karar gönderen" value={`${done.length}/${deciding.length}`} sub={deciding.length ? `${deciding.length - done.length} grup bekleniyor` : 'Bu aşamada karar yok'} />
        <StatCard icon="zil" tone={pending.length ? 'amber' : 'green'} label="Bekleyen onay" value={pending.length} sub={pending.length ? 'Yanıt bekleniyor' : 'Bekleyen yok'} />
        <StatCard icon="kalkan" tone="accent" label="Ülke istikrarı" value={<span className="inline-flex items-baseline gap-2">{scores.stability}<span className="text-sm"><Delta v={scores.stability - (pub.initial_stability ?? 0)} /></span></span>} sub={`Başlangıç ${pub.initial_stability ?? '–'}`} />
        <StatCard icon="kullanicilar" tone="coral" label="Bağlı oturum" value={d.parts.length} sub="Katılımcı ve lider ekranları" />
      </div>

      {st && deciding.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {ROLES.map((r) => {
            const active = curDec(r).find((x: any) => x.status !== 'void' && x.status !== 'rejected_revote');
            const needs = !!st.decisions?.[r];
            const [ot, oc] = outcomeText(active);
            return (
              <div key={r} className={cls('flex items-center gap-2.5 rounded-card border border-line bg-white p-3 shadow-card', !needs && 'opacity-50')}>
                <ActorMark role={r} />
                <div className="min-w-0">
                  <div className="truncate font-display font-bold">{roleName(sc, r)}</div>
                  {!needs ? <span className="text-xs text-muted">Karar yok</span> : active ? <Badge color={oc}>{ot}</Badge> : <Badge color="amber">Bekleniyor</Badge>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      </>}
      {show('kararlar') && <div className="grid grid-cols-1 [&>*]:min-w-0 gap-4 lg:grid-cols-2">
        <Card title="Alınan kararlar (bu aşama)">
          {!st ? <p className="text-sm text-slate-500">Aşama açılmadı.</p> : !deciding.length ? <p className="text-sm text-slate-500">Bu aşamada karar yok.</p> : (
            <div className="space-y-2">
              {ROLES.map((r) => {
                const list = curDec(r);
                const active = list.find((x: any) => x.status !== 'void' && x.status !== 'rejected_revote');
                const needs = !!st.decisions?.[r];
                const [ot, oc] = outcomeText(active);
                return (
                  <div key={r} className={cls('rounded-lg border p-2.5', !needs && 'opacity-50')}>
                    <div className="flex items-center justify-between gap-2">
                      <b>{roleName(sc, r)}</b>
                      {!needs ? <span className="text-xs">karar yok</span> : active ? <Badge color={oc}>{ot}</Badge> : <Badge color="amber">Bekleniyor</Badge>}
                    </div>
                    {active && (
                      <div className="mt-1 text-sm">
                        <div>{optTitle(st.key, r, active.option_key)}</div>
                        <div className="text-xs text-slate-500">{new Date(active.created_at).toLocaleTimeString('tr-TR')} · {active.via === 'yonetici' ? 'yönetici' : active.via === 'sure_doldu' ? 'süre aşımı' : 'temsilci'}</div>
                        {ap.filter((a: any) => a.decision_id === active.id).map((a: any) => (
                          <div key={a.id} className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                            <span>{roleName(sc, a.approver_role)} onayı:</span><Badge color={apprColor[a.status]}>{apprText[a.status]}</Badge>
                            {a.status === 'pending' && <><Btn small kind="ok" disabled={busy} onClick={() => run(() => sb().rpc('admin_respond_approval', { p_approval: a.id, p_approve: true }))}>{testMode ? `${roleName(sc, a.approver_role)} olarak onayla` : 'Yönetici onayı'}</Btn><Btn small kind="danger" disabled={busy} onClick={() => run(() => sb().rpc('admin_respond_approval', { p_approval: a.id, p_approve: false }))}>Reddet</Btn></>}
                          </div>
                        ))}
                        <button className="mt-1 text-xs text-rose-600 underline" onClick={() => { const why = prompt('Kilidi açma gerekçesi (puan etkileri ters kayıtla geri alınır):'); if (why !== null) run(() => sb().rpc('admin_void_decision', { p_decision: active.id, p_reason: why })); }}>Kilidi aç / kararı geri al</button>
                      </div>
                    )}
                    {needs && !active && s.stage_status === 'open' && (
                      <div className="mt-2 flex gap-2">
                        <select className={cls(inputCls, 'py-1')} value={pick[r] || ''} onChange={(e) => setPick({ ...pick, [r]: e.target.value })}>
                          <option value="">{testMode ? 'Grup adına seçenek seçin…' : 'Yönetici olarak grup adına gönder…'}</option>
                          {st.decisions[r].options.filter((o: any) => !o.available_when || dec.some((x: any) => x.status === 'final' && x.stage_key === o.available_when.stage_key && x.role === o.available_when.role && x.option_key === o.available_when.option_key))
                            .map((o: any) => <option key={o.key} value={o.key}>{o.title}{o.approval ? ' (onay gerekir)' : ''}{o.available_when ? ' (koşulla açıldı)' : ''}</option>)}
                        </select>
                        <Btn small disabled={!pick[r] || busy} onClick={() => (testMode || confirm('Grup adına karar gönderilsin mi?')) && run(() => sb().rpc('admin_submit_decision', { p_session: sessionId, p_role: r, p_option: pick[r] }))}>Gönder</Btn>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
        {view === 'all' && <PuanDegisim />}
      </div>}
      {view === 'gosterge' && <PuanDegisim />}
      
      {show('gosterge') && <div className="grid grid-cols-1 [&>*]:min-w-0 gap-4 lg:grid-cols-3">
        <Card title="Ülke istikrarı"><Gauge value={scores.stability} initial={pub.initial_stability} /><div className="mt-3"><Indicators indicators={scores.indicators} /></div></Card>
        <Card title="Grup katkı puanları">
          <table className="w-full text-sm"><tbody>
            {ranking.map((x, i) => <tr key={x.r} className="border-b"><td className="py-1.5">{i + 1}.</td><td>{roleName(sc, x.r)}</td><td className="text-right font-bold tabular-nums"><span className={x.t > 0 ? 'text-emerald-600' : x.t < 0 ? 'text-rose-600' : ''}>{x.t}</span></td></tr>)}
          </tbody></table>
          <details className="mt-2 text-xs"><summary className="cursor-pointer text-slate-500">Ölçüt ayrıntısı</summary>
            <table className="mt-1 w-full"><thead><tr><th className="text-left">Ölçüt</th>{ROLES.map((r) => <th key={r} className="px-1">{roleName(sc, r).slice(0, 4)}</th>)}</tr></thead><tbody>
              {sc.scoring.criteria.map((c: any) => <tr key={c.key}><td className="pr-1">{c.label} (×{c.weight})</td>{ROLES.map((r) => <td key={r} className="text-center">{scores.groups[r]?.criteria?.[c.key] ?? 0}</td>)}</tr>)}
            </tbody></table>
          </details>
        </Card>
        <Card title="Puan düzeltme (gerekçeli)">
          <div className="space-y-2 text-sm">
            <select className={inputCls} value={adj.kind} onChange={(e) => setAdj({ ...adj, kind: e.target.value, metric: '' })}><option value="group">Grup katkı puanı</option><option value="country">Ülke göstergesi</option></select>
            {adj.kind === 'group' && <select className={inputCls} value={adj.role} onChange={(e) => setAdj({ ...adj, role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{roleName(sc, r)}</option>)}</select>}
            <select className={inputCls} value={adj.metric} onChange={(e) => setAdj({ ...adj, metric: e.target.value })}><option value="">Ölçüt / gösterge…</option>{(adj.kind === 'group' ? sc.scoring.criteria : sc.scoring.indicators).map((x: any) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
            <input type="number" className={inputCls} value={adj.delta} onChange={(e) => setAdj({ ...adj, delta: Number(e.target.value) })} />
            <input className={inputCls} placeholder="Gerekçe (zorunlu)" value={adj.reason} onChange={(e) => setAdj({ ...adj, reason: e.target.value })} />
            <Btn small disabled={!adj.metric || !adj.delta || !adj.reason.trim() || busy} onClick={() => run(() => sb().rpc('admin_adjust_score', { p_session: sessionId, p_kind: adj.kind, p_role: adj.kind === 'group' ? adj.role : null, p_metric: adj.metric, p_delta: adj.delta, p_reason: adj.reason })).then(() => setAdj({ ...adj, delta: 0, reason: '' }))}>Uygula</Btn>
          </div>
        </Card>
      </div>}

      {show('org') && sc.organization?.enabled && <OrgLivePanel sessionId={sessionId} sc={sc} view={view === 'org' ? 'org' : 'all'} />}
      {view === 'kararlar' && sc.organization?.enabled && <OrgLivePanel sessionId={sessionId} sc={sc} view="taslak" />}
      {show('gosterge') && sc.economy && <EconLiveCard sessionId={sessionId} />}
      {view === 'onay' && <OnayListesi />}
      {view === 'onay' && sc.organization?.enabled && <OrgLivePanel sessionId={sessionId} sc={sc} view="taslak" />}

      {view === 'all' && <FeedbackControl sessionId={sessionId} compact />}

      {show('kararlar') && <Card title="Tüm karar geçmişi">
        {/* Telefon: her karar bir kart olarak; geniş ekran: tablo (aynı veri) */}
        <ul className="space-y-2 sm:hidden">
          {[...dec].reverse().map((x: any) => (
            <li key={x.id} className={cls('rounded-lg border p-2 text-sm', x.status === 'void' && 'text-slate-400 line-through')}>
              <div className="flex justify-between gap-2 text-xs text-slate-500">
                <span>{new Date(x.created_at).toLocaleTimeString('tr-TR')} · {sc.stages.find((y: any) => y.key === x.stage_key)?.title}</span>
                <span>{x.via}</span>
              </div>
              <div className="mt-1 font-medium">{roleName(sc, x.role)}: {optTitle(x.stage_key, x.role, x.option_key)}</div>
              <div className="text-xs">{x.status === 'void' ? 'Geri alındı' : outcomeText(x)[0]}</div>
            </li>))}
        </ul>
        <div className="hidden overflow-x-auto sm:block">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-slate-500"><th>Saat</th><th>Aşama</th><th>Grup</th><th>Seçenek</th><th>Durum</th><th>Gönderen</th></tr></thead>
            <tbody>{[...dec].reverse().map((x: any) => (
              <tr key={x.id} className={cls('border-t', x.status === 'void' && 'text-slate-400 line-through')}>
                <td className="py-1">{new Date(x.created_at).toLocaleTimeString('tr-TR')}</td>
                <td>{sc.stages.find((y: any) => y.key === x.stage_key)?.title}</td><td>{roleName(sc, x.role)}</td>
                <td>{optTitle(x.stage_key, x.role, x.option_key)}</td>
                <td>{x.status === 'void' ? 'Geri alındı' : outcomeText(x)[0]}</td><td>{x.via}</td>
              </tr>))}</tbody>
          </table>
        </div>
      </Card>}
    </div>
  );
}
