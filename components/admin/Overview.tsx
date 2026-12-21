'use client';
// Yönetici ana ekranı (salt okunur): simülasyonun ve canlı oturumun durumu tek bakışta.
// Yalnızca var olan sorgular ve RPC'ler kullanılır (LivePanel/PublishTab ile aynı); hiçbir şey yazmaz.
import { useCallback, useEffect, useState } from 'react';
import { sb, errText, useLiveRefresh } from '@/lib/supabase';
import { ROLES, roleName, type Scenario, type SimulationRow } from '@/lib/types';
import { Btn, Delta, Notice, cls, stageLabel } from '../ui';
import { ActorMark, ACTOR_BG, Icon, StageProgress, StatCard, type IconName } from '../kimlik';

type Step = { key: string; label: string; desc: string; done: boolean; tab: string; icon: IconName };

export default function Overview({ sim, sc, nErr, go }: { sim: SimulationRow; sc: Scenario; nErr: number; go: (t: string) => void }) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    const c = sb();
    const { data: ss, error } = await c.from('sessions').select('*').eq('simulation_id', sim.id).eq('mode', 'live').eq('archived', false).order('created_at', { ascending: false }).limit(1);
    if (error) return setErr(errText(error));
    const s = ss?.[0];
    if (!s) return setD({ s: null });
    const [g, p, dec, ap, sco, pub] = await Promise.all([
      c.from('groups').select('id,role,leader_participant_id').eq('session_id', s.id),
      c.from('participants').select('id,group_id,last_seen').eq('session_id', s.id),
      c.from('decisions').select('role,stage_key,status,outcome').eq('session_id', s.id),
      c.from('approvals').select('status').eq('session_id', s.id),
      c.rpc('admin_session_scores', { p_session: s.id }),
      c.rpc('admin_public_core', { p_session: s.id }),
    ]);
    const e = g.error || p.error || dec.error || ap.error;
    if (e) setErr(errText(e));
    setD({ s, groups: g.data || [], parts: p.data || [], dec: dec.data || [], ap: ap.data || [], scores: sco.data, pub: pub.data });
  }, [sim.id]);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(d?.s?.id, load, 10000);

  const steps: Step[] = [
    { key: 'kurgu', label: 'Kurgu yüklendi', desc: `${sc.stages.length} aşama`, done: sc.stages.length > 0, tab: 'kurgu', icon: 'belge' },
    { key: 'kontrol', label: 'Kontrol temiz', desc: nErr ? `${nErr} hata düzeltilmeli` : 'Hata yok', done: sc.stages.length > 0 && nErr === 0, tab: 'kontrol', icon: 'kalkan' },
    { key: 'onay', label: 'Yönetici onayı', desc: sim.approved_at ? new Date(sim.approved_at).toLocaleDateString('tr-TR') : 'Onaylanmadı', done: !!sim.approved_at || sim.status === 'published', tab: 'yayin', icon: 'oy' },
    { key: 'yayin', label: 'Yayında', desc: sim.status === 'published' ? 'Katılım bağlantısı açık' : 'Yayında değil', done: sim.status === 'published', tab: 'yayin', icon: 'qr' },
    { key: 'canli', label: 'Canlı oturum', desc: d?.s ? (d.s.status === 'running' ? 'Sürüyor' : d.s.status === 'finished' ? 'Tamamlandı' : 'Başlamaya hazır') : 'Yok', done: !!d?.s && d.s.status !== 'ready', tab: 'yayin', icon: 'oynat' },
  ];

  const s = d?.s;
  const stageTypes = sc.stages.map((x: any) => x.type || 'decision');
  const roleOfGroup: Record<string, string> = Object.fromEntries((d?.groups || []).map((g: any) => [g.id, g.role]));
  const perRole = ROLES.map((r) => ({ r, n: (d?.parts || []).filter((p: any) => roleOfGroup[p.group_id] === r).length, leader: (d?.groups || []).some((g: any) => g.role === r && g.leader_participant_id) }));
  const maxN = Math.max(1, ...perRole.map((x) => x.n));
  const online = (d?.parts || []).filter((p: any) => p.last_seen && Date.now() - new Date(p.last_seen).getTime() < 120000).length;
  const curKey = s ? sc.stages[s.current_stage]?.key : null;
  const stageDec = (d?.dec || []).filter((x: any) => x.stage_key === curKey && x.status !== 'void');
  const isDecision = s && s.current_stage >= 0 && stageTypes[s.current_stage] === 'decision';
  const pendAp = (d?.ap || []).filter((a: any) => a.status === 'pending').length;
  const stab = d?.scores?.stability;

  return (
    <div className="space-y-4">
      {err && <Notice kind="error">{err}</Notice>}
      <section className="kz-band relative overflow-hidden rounded-card p-5 text-white md:p-6">
        <svg aria-hidden viewBox="0 0 200 200" className="pointer-events-none absolute -right-14 -top-14 h-64 w-64 opacity-10"><circle cx="100" cy="100" r="80" fill="none" stroke="#1EB4C4" strokeWidth="14" /><circle cx="150" cy="150" r="46" fill="none" stroke="#FC4843" strokeWidth="10" /></svg>
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[.14em] text-accent-200">Genel bakış</div>
            <h2 className="font-display text-2xl font-bold leading-tight md:text-3xl">{!s ? 'Canlı oturum yok' : s.status === 'running' ? (s.current_stage >= 0 ? sc.stages[s.current_stage]?.title : 'Oturum başladı') : s.status === 'finished' ? 'Oturum tamamlandı' : 'Oturum başlamaya hazır'}</h2>
            <p className="mt-1 text-sm text-white/75">{!s ? 'Yayın ekranından canlı oturum başlatabilirsiniz.' : s.current_stage >= 0 ? `${stageLabel(s.current_stage, sc.stages.length, stageTypes)} · ${s.stage_status === 'open' ? 'aşama açık' : 'aşama kapalı'}${s.status === 'paused' ? ' · duraklatıldı' : ''}` : 'Katılımcılar kodla katılabilir; henüz aşama açılmadı.'}</p>
          </div>
          <Btn kind="light" onClick={() => go('yayin')}><Icon name="oynat" className="h-4 w-4" />Canlı yönetime git</Btn>
        </div>
        {s && s.current_stage >= 0 && <StageProgress index={s.current_stage} count={sc.stages.length} types={stageTypes} tone="dark" className="relative mt-4" />}
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard icon="kullanicilar" label="Katılımcı" value={d?.parts?.length ?? '–'} sub={s ? `${online} kişi son 2 dakikada etkin` : 'Oturum yok'} />
        <StatCard icon="lider" tone="coral" label="Atanan lider" value={s ? `${perRole.filter((x) => x.leader).length} / 5` : '–'} sub={s?.leader_assessment_open ? 'Değerlendirme açık' : 'Beş ana aktör'} />
        <StatCard icon="oy" tone="amber" label="Karar bekleyen aktör" value={isDecision ? 5 - stageDec.length : '–'} sub={isDecision ? `${stageDec.length}/5 karar alındı` : 'Bu aşamada karar yok'} />
        <StatCard icon="zil" tone={pendAp ? 'coral' : 'green'} label="Onay bekleyen işlem" value={s ? pendAp : '–'} sub={pendAp ? 'Aktörler arası onay talebi' : 'Bekleyen yok'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="rounded-card border border-line bg-white p-5 shadow-card">
          <div className="mb-3 flex items-center justify-between gap-2"><h3 className="font-display text-lg font-bold">Aktörlere göre katılımcılar</h3><span className="text-xs text-muted">çubuk: katılımcı sayısı</span></div>
          <ul className="space-y-2.5">
            {perRole.map(({ r, n, leader }) => {
              const dec = stageDec.find((x: any) => x.role === r);
              return (
                <li key={r} className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
                  <ActorMark role={r} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2 text-sm"><b>{roleName(sc, r)}</b><span className="tabular-nums text-muted">{n} kişi</span></div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className={cls('kz-grow h-full rounded-full', ACTOR_BG[r])} style={{ width: `${(n / maxN) * 100}%` }} /></div>
                  </div>
                  <div className="flex flex-none flex-col items-end gap-0.5 text-[11px]">
                    <span className={cls('rounded-full px-2 py-0.5 font-semibold', leader ? 'bg-leaf-50 text-leaf-700' : 'bg-amber-50 text-amber-800')}>{leader ? 'Lider var' : 'Lider yok'}</span>
                    {isDecision && <span className={cls('rounded-full px-2 py-0.5 font-semibold', dec ? 'bg-accent-50 text-accent-800' : 'bg-slate-100 text-slate-600')}>{dec ? (dec.status === 'pending_approval' ? 'Onayda' : 'Karar verdi') : 'Karar bekleniyor'}</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="rounded-card border border-line bg-white p-5 shadow-card">
          <h3 className="font-display text-lg font-bold">Genel istikrar</h3>
          {stab != null ? (
            <>
              <div className="mt-2 flex items-baseline gap-2"><span className="font-display text-5xl font-bold text-ink">{stab}</span><span className="text-muted">/ 100</span><Delta v={stab - (d?.pub?.initial_stability ?? stab)} /></div>
              <div className="mt-3 space-y-2">{(d?.scores?.indicators || []).map((i: any) => (
                <div key={i.key}><div className="flex justify-between text-xs"><span>{i.label}</span><b className="tabular-nums">{Math.round(i.value)}</b></div>
                  <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={cls('h-full rounded-full', i.value >= 65 ? 'bg-leaf-500' : i.value >= 40 ? 'bg-amber-500' : 'bg-coral-500')} style={{ width: `${i.value}%` }} /></div></div>
              ))}</div>
            </>
          ) : <p className="mt-2 text-sm text-muted">Canlı oturum başlayınca burada görünür.</p>}
        </section>
      </div>

      <section className="rounded-card border border-line bg-white p-5 shadow-card">
        <h3 className="font-display text-lg font-bold">Hazırlıktan uygulamaya</h3>
        <p className="mb-3 text-sm text-muted">Simülasyonu yürütmek için sırayla tamamlanacak adımlar. Bir adıma tıklayarak ilgili ekrana gidebilirsiniz.</p>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((st, i) => (
            <li key={st.key}>
              <button type="button" onClick={() => go(st.tab)} className={cls('kz-press flex h-full w-full items-start gap-3 rounded-xl border p-3 text-left transition hover:shadow-card', st.done ? 'border-leaf-100 bg-leaf-50/60' : 'border-line bg-white')}>
                <span className={cls('flex h-8 w-8 flex-none items-center justify-center rounded-full text-sm font-bold', st.done ? 'bg-leaf-500 text-white' : 'bg-brand-50 text-brand-600')}>{st.done ? <Icon name="oy" className="h-4 w-4" /> : i + 1}</span>
                <span className="min-w-0"><b className="block text-sm">{st.label}</b><span className="text-xs text-muted">{st.desc}</span></span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
