'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { sb, errText } from '@/lib/supabase';
import { FEEDBACK_QUESTIONS, FEEDBACK_TEXTS, feedbackCsv, summarizeFeedback, type FeedbackRow } from '@/lib/feedback';
import { ROLES, roleName, type Scenario, type SimulationRow } from '@/lib/types';
import { Badge, Btn, Card, Notice, cls } from '../ui';

const MODES: Record<string, { label: string; desc: string }> = {
  finish: { label: 'Simülasyon bitince otomatik aç (önerilen)', desc: 'Canlı panelde “■ Sonlandır” düğmesine basıldığı anda tüm katılımcı ekranlarında form açılır.' },
  open: { label: 'Şimdi aç', desc: 'Form, simülasyon sürse bile katılımcı ekranlarında hemen görünür (ör. final aşamasında doldurtmak için).' },
  closed: { label: 'Kapalı', desc: 'Form gösterilmez ve yanıt kabul edilmez. Gelmiş yanıtlar silinmez.' },
};

export async function loadFeedback(sessionId: string) {
  const c = sb();
  const [fb, parts, s] = await Promise.all([
    c.from('feedback').select('id, role, ratings, learned, comment, created_at, participants(display_name)').eq('session_id', sessionId).order('created_at'),
    c.from('participants').select('id, groups(role)').eq('session_id', sessionId),
    c.from('sessions').select('id, mode, status, feedback_mode, scenario, created_at, simulations(name, join_slug)').eq('id', sessionId).single(),
  ]);
  const e = fb.error || parts.error || s.error; if (e) throw e;
  const rows: FeedbackRow[] = (fb.data || []).map((r: any) => ({ ...r, participant_name: r.participants?.display_name }));
  const partByRole = Object.fromEntries(ROLES.map((r) => [r, (parts.data || []).filter((p: any) => p.groups?.role === r).length]));
  return { rows, partCount: parts.data?.length || 0, partByRole, session: s.data as any };
}

/** Form açılış kuralı + yanıt sayısı (canlı panelde ve geri bildirim sekmesinde kullanılır). */
export function FeedbackControl({ sessionId, compact, onChanged }: { sessionId: string; compact?: boolean; onChanged?: () => void }) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => { try { setD(await loadFeedback(sessionId)); } catch (e) { setErr(errText(e)); } }, [sessionId]);
  useEffect(() => { load(); const i = setInterval(load, 15000); return () => clearInterval(i); }, [load]);
  if (err) return <Notice kind="error">{err}</Notice>;
  if (!d) return null;
  const s = d.session; const mode = s.feedback_mode || 'finish';
  const isOpen = mode === 'open' || (mode === 'finish' && s.status === 'finished');
  const set = async (m: string) => { const { error } = await sb().rpc('admin_set_feedback', { p_session: sessionId, p_mode: m }); if (error) setErr(errText(error)); else { load(); onChanged?.(); } };
  const slug = s.simulations?.join_slug;
  return (
    <Card title="Katılımcı değerlendirme formu" right={<Badge color={isOpen ? 'green' : 'slate'}>{isOpen ? 'Şu an açık' : 'Şu an kapalı'}</Badge>}>
      <div className="grid gap-3 text-sm md:grid-cols-2">
        <div>
          <div className="font-medium">Ne zaman açılır?</div>
          <div className="mt-1 space-y-1">
            {Object.entries(MODES).map(([k, m]) => (
              <label key={k} className="flex items-start gap-2">
                <input type="radio" name={`fb-${sessionId}`} className="mt-1" checked={mode === k} onChange={() => set(k)} />
                <span><span className="font-medium">{m.label}</span>{!compact && <span className="block text-xs text-muted">{m.desc}</span>}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <div className="font-medium">Katılımcılar nereden erişir?</div>
          <p className="text-muted">Ayrı bir bağlantı gerekmez. Form, katılımcıların QR kodla girdiği kendi ekranlarında ({slug ? <span className="font-mono">/oyun/{slug}</span> : 'katılımcı sayfası'}) simülasyon sonucu bölümünün üstünde görünür. Ekranı kapatan katılımcı aynı QR kodla yeniden girerek formu doldurabilir.</p>
          <div className="pt-1"><b className="text-lg">{d.rows.length}</b> / {d.partCount} katılımcı yanıtladı</div>
          <div className="flex flex-wrap gap-1">{ROLES.map((r) => <Badge key={r}>{roleName(s.scenario, r)}: {d.rows.filter((x: FeedbackRow) => x.role === r).length}/{d.partByRole[r]}</Badge>)}</div>
        </div>
      </div>
    </Card>
  );
}

function DistBar({ dist, n }: { dist: number[]; n: number }) {
  return (
    <div className="space-y-0.5">
      {dist.map((c, i) => (
        <div key={i} className="flex items-center gap-2 text-xs">
          <span className="w-3 text-right tabular-nums">{i + 1}</span>
          <div className="h-3 flex-1 rounded bg-slate-100"><div className="h-3 rounded bg-brand-500" style={{ width: n ? `${(c / n) * 100}%` : 0 }} /></div>
          <span className="w-14 tabular-nums text-muted">{c} ({n ? Math.round((c / n) * 100) : 0}%)</span>
        </div>
      ))}
    </div>
  );
}

export function FeedbackSummary({ rows, sc }: { rows: FeedbackRow[]; sc: Scenario }) {
  const sum = summarizeFeedback(rows);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sum.questions.map((q) => (
          <section key={q.key} className="rounded-card border border-line bg-white p-4">
            <div className="text-sm font-medium">{q.label}</div>
            <div className="mt-1 flex items-baseline gap-2"><b className="text-2xl tabular-nums">{q.avg ?? '–'}</b><span className="text-xs text-muted">/ 5 · {q.n} yanıt</span></div>
            <div className="mt-1 text-xs text-muted">1 = {q.low} · 5 = {q.high}</div>
            {q.note && <div className="text-xs text-muted">{q.note}</div>}
            <div className="mt-2"><DistBar dist={q.dist} n={q.n} /></div>
          </section>
        ))}
      </div>
      <section className="overflow-x-auto rounded-card border border-line bg-white p-4">
        <div className="mb-2 font-semibold">Grup bazlı ortalamalar</div>
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="border-b text-left text-muted"><th className="py-1 pr-2 font-medium">Soru</th>{ROLES.map((r) => <th key={r} className="px-2 text-right font-medium">{roleName(sc, r)} <span className="font-normal">({sum.perRole[r]})</span></th>)}<th className="px-2 text-right font-medium">Tümü</th></tr></thead>
          <tbody>{sum.questions.map((q) => <tr key={q.key} className="border-b border-line/60"><td className="py-1 pr-2">{q.label}</td>{ROLES.map((r) => <td key={r} className="px-2 text-right tabular-nums">{q.byRole[r] ?? '–'}</td>)}<td className="px-2 text-right font-semibold tabular-nums">{q.avg ?? '–'}</td></tr>)}</tbody>
        </table>
      </section>
    </div>
  );
}

export function FeedbackComments({ rows, sc }: { rows: FeedbackRow[]; sc: Scenario }) {
  const withText = rows.filter((r) => r.learned || r.comment);
  if (!withText.length) return <p className="text-sm text-muted">Henüz yazılı görüş yok.</p>;
  return (
    <div className="space-y-4">
      {ROLES.map((role) => {
        const list = withText.filter((r) => r.role === role);
        if (!list.length) return null;
        return (
          <div key={role}>
            <div className="mb-1 font-semibold">{roleName(sc, role)}</div>
            <ul className="space-y-2">
              {list.map((r) => (
                <li key={r.id} className="rounded-lg border border-line p-3 text-sm">
                  <div className="text-xs text-muted">{r.participant_name || 'Katılımcı'} · {new Date(r.created_at).toLocaleString('tr-TR')}</div>
                  {r.learned && <p className="mt-1"><b>Öğrenim:</b> {r.learned}</p>}
                  {r.comment && <p className="mt-1"><b>Görüş/öneri:</b> {r.comment}</p>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

export default function FeedbackTab({ sim }: { sim: SimulationRow }) {
  const [sessions, setSessions] = useState<any[]>([]);
  const [sid, setSid] = useState('');
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'ozet' | 'yorum' | 'bireysel'>('ozet');

  useEffect(() => {
    sb().from('sessions').select('id,mode,status,created_at,archived').eq('simulation_id', sim.id).order('created_at', { ascending: false }).then(({ data }) => {
      setSessions(data || []);
      const first = data?.find((x: any) => x.mode === 'live' && !x.archived) || data?.[0];
      if (first) setSid(first.id);
    });
  }, [sim.id]);
  const load = useCallback(async () => { if (!sid) return; try { setD(await loadFeedback(sid)); setErr(''); } catch (e) { setErr(errText(e)); } }, [sid]);
  useEffect(() => { load(); }, [load]);

  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([feedbackCsv(d.rows, (r) => roleName(d.session.scenario, r))], { type: 'text/csv;charset=utf-8' }));
    a.download = `geri-bildirim-${sim.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.csv`; a.click();
  };

  if (!sessions.length) return <Card title="Geri bildirimler"><p className="text-sm text-muted">Henüz bir oturum yok. Canlı yayın veya prova oluşturulduğunda geri bildirimler burada görünür.</p></Card>;
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">Oturum:</span>
          <select className="rounded-lg border border-line px-2 py-1.5 text-sm" value={sid} onChange={(e) => setSid(e.target.value)}>
            {sessions.map((x) => <option key={x.id} value={x.id}>{x.mode === 'live' ? 'Canlı' : 'Prova'} · {new Date(x.created_at).toLocaleString('tr-TR')}{x.archived ? ' (arşiv)' : ''}</option>)}
          </select>
          <Btn small kind="ghost" onClick={load}>Yenile</Btn>
          {d && <>
            <Btn small kind="ghost" disabled={!d.rows.length} onClick={download}>CSV indir (Excel)</Btn>
            <Link href={`/yonetici/geri-bildirim/${sid}`} target="_blank" className="rounded-lg bg-brand-600 px-2.5 py-1 text-sm font-medium text-white hover:bg-brand-700">Rapor / PDF</Link>
          </>}
        </div>
      </Card>
      {err && <Notice kind="error">{err}</Notice>}
      {sid && <FeedbackControl key={sid} sessionId={sid} onChanged={load} />}
      {d && (
        <>
          <div className="flex gap-1">{([['ozet', 'Özet ve dağılımlar'], ['yorum', `Yazılı görüşler (${d.rows.filter((r: FeedbackRow) => r.learned || r.comment).length})`], ['bireysel', `Bireysel yanıtlar (${d.rows.length})`]] as const).map(([k, t]) => <button key={k} onClick={() => setView(k)} className={cls('rounded-lg px-3 py-1.5 text-sm', view === k ? 'bg-brand-600 text-white' : 'bg-white text-ink hover:bg-brand-50')}>{t}</button>)}</div>
          {!d.rows.length ? <Notice>Bu oturum için henüz değerlendirme gelmedi.</Notice> : view === 'ozet' ? <FeedbackSummary rows={d.rows} sc={d.session.scenario} /> : view === 'yorum' ? <Card><FeedbackComments rows={d.rows} sc={d.session.scenario} /></Card> : (
            <Card>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead><tr className="border-b text-left text-muted"><th className="py-1 pr-2">Katılımcı</th><th className="pr-2">Grup</th>{FEEDBACK_QUESTIONS.map((q) => <th key={q.key} className="px-1 text-center font-medium" title={q.label}>{q.key.replace('_', ' ')}</th>)}<th className="pl-2">{FEEDBACK_TEXTS.learned.split(' ').slice(0, 3).join(' ')}…</th><th className="pl-2">Görüş</th></tr></thead>
                  <tbody>{d.rows.map((r: FeedbackRow) => <tr key={r.id} className="border-b border-line/60 align-top"><td className="py-1 pr-2">{r.participant_name}</td><td className="pr-2">{roleName(d.session.scenario, r.role)}</td>{FEEDBACK_QUESTIONS.map((q) => <td key={q.key} className="px-1 text-center tabular-nums">{r.ratings?.[q.key] ?? '–'}</td>)}<td className="pl-2">{r.learned}</td><td className="pl-2">{r.comment}</td></tr>)}</tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
