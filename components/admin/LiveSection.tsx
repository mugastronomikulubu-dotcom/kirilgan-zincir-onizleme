'use client';
// Canlı yönetim bölümleri için ortak yardımcılar: geçerli canlı oturumun özeti (salt okunur),
// her yönetici sayfasının üstünde duran canlı durum şeridi ve bölüm sarmalayıcısı.
import { useCallback, useEffect, useState } from 'react';
import { sb, useLiveRefresh } from '@/lib/supabase';
import { type Scenario } from '@/lib/types';
import { Notice, Btn, cls, stageLabel } from '../ui';
import { Icon } from '../kimlik';
import LivePanel, { type LiveView } from './LivePanel';

export type LiveSummary = { id: string; status: string; current_stage: number; stage_status: string; stage_deadline: string | null; pendingApprovals: number; decided: number; deciding: number; participants: number } | null;

export function useLiveSummary(simId: string, sc: Scenario | null): LiveSummary | undefined {
  const [sum, setSum] = useState<LiveSummary | undefined>(undefined);
  const load = useCallback(async () => {
    const c = sb();
    const { data: ss } = await c.from('sessions').select('id,status,current_stage,stage_status,stage_deadline').eq('simulation_id', simId).eq('mode', 'live').eq('archived', false).order('created_at', { ascending: false }).limit(1);
    const s = ss?.[0];
    if (!s) return setSum(null);
    const [ap, dec, p] = await Promise.all([
      c.from('approvals').select('id', { count: 'exact', head: true }).eq('session_id', s.id).eq('status', 'pending'),
      c.from('decisions').select('role,stage_key,status').eq('session_id', s.id),
      c.from('participants').select('id', { count: 'exact', head: true }).eq('session_id', s.id),
    ]);
    const st = sc?.stages[s.current_stage];
    const deciding = st ? Object.keys(st.decisions || {}).length : 0;
    const decided = new Set((dec.data || []).filter((x: any) => x.stage_key === st?.key && x.status !== 'void' && x.status !== 'rejected_revote').map((x: any) => x.role)).size;
    setSum({ ...s, pendingApprovals: ap.count || 0, decided, deciding, participants: p.count || 0 });
  }, [simId, sc]);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(sum?.id, load, 8000);
  return sum;
}

/** Her yönetici sayfasının üstünde: canlı oturum varsa durumu, bekleyen işler ve aşama kontrolüne kısayol. */
export function LiveStatusBar({ sum, sc, go }: { sum: LiveSummary | undefined; sc: Scenario; go: (t: string) => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  if (!sum || sum.status === 'finished') return null;
  const types = sc.stages.map((x: any) => x.type || 'decision');
  const left = sum.stage_deadline ? Math.max(0, Math.round((new Date(sum.stage_deadline).getTime() - now) / 1000)) : null;
  const tone = sum.status === 'running' ? 'bg-leaf-500' : sum.status === 'paused' ? 'bg-amber-500' : 'bg-slate-400';
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-white px-4 py-2.5 text-sm shadow-card" role="status">
      <span className="inline-flex items-center gap-2 font-semibold"><span className={cls('h-2.5 w-2.5 rounded-full', tone)} />Canlı oturum · {sum.status === 'running' ? 'sürüyor' : sum.status === 'paused' ? 'duraklatıldı' : 'başlamaya hazır'}</span>
      {sum.current_stage >= 0 && <span className="text-slate-700">{stageLabel(sum.current_stage, sc.stages.length, types)} · <b>{sum.stage_status === 'open' ? 'aşama açık' : 'aşama kapalı'}</b>{left != null && sum.stage_status === 'open' && sum.status === 'running' && <> · kalan <b className="tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b></>}</span>}
      {sum.deciding > 0 && <span className="text-slate-700">Karar: <b>{sum.decided}/{sum.deciding}</b></span>}
      {sum.pendingApprovals > 0 && <button type="button" onClick={() => go('onay')} className="rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900">{sum.pendingApprovals} onay bekliyor</button>}
      <span className="ml-auto"><Btn small kind="ghost" onClick={() => go('ilerleyis')}><Icon name="oynat" className="h-4 w-4" />Aşama kontrolü</Btn></span>
    </div>
  );
}

export function LiveSection({ sum, view, go, intro }: { sum: LiveSummary | undefined; view: LiveView; go: (t: string) => void; intro?: string }) {
  if (sum === undefined) return <p className="text-sm text-muted">Yükleniyor…</p>;
  if (!sum) return <Notice>Bu ekran canlı oturum sırasında kullanılır. Simülasyonu yayına alıp canlı oturum başlatmak için <button type="button" className="font-semibold underline" onClick={() => go('yayin')}>Onay ve yayın</button> ekranına gidin.</Notice>;
  return (
    <div className="space-y-3">
      {intro && <p className="text-sm text-slate-600">{intro}</p>}
      <LivePanel sessionId={sum.id} view={view} />
    </div>
  );
}
