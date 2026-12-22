'use client';
import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { sb, errText, useLiveRefresh } from '@/lib/supabase';
import { ROLES, roleName, type SimulationRow } from '@/lib/types';
import { validateScenario } from '@/lib/scenario';
import LivePanel from './LivePanel';
import { Badge, Btn, Card, Notice, cls, inputCls } from '../ui';

export default function PublishTab({ sim, dirty, onChanged, view = 'all' }: { sim: SimulationRow; dirty: boolean; onChanged: () => void; view?: 'all' | 'yayin' | 'katilim' }) {
  const [live, setLive] = useState<any>(undefined);
  const [groups, setGroups] = useState<any[]>([]);
  const [parts, setParts] = useState<any[]>([]);
  const [qr, setQr] = useState('');
  const [err, setErr] = useState('');
  const [codes, setCodes] = useState<Record<string, string>>({});
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const joinUrl = `${origin}/k/${sim.join_slug}`;
  const issues = validateScenario(sim.scenario);
  const errors = issues.filter((i) => i.severity === 'hata');

  const load = useCallback(async () => {
    const { data } = await sb().from('sessions').select('*').eq('simulation_id', sim.id).eq('mode', 'live').eq('archived', false).order('created_at', { ascending: false }).limit(1);
    const s = data?.[0] || null;
    setLive(s);
    if (s) {
      const [g, p] = await Promise.all([
        sb().from('groups').select('*').eq('session_id', s.id),
        sb().from('participants').select('*').eq('session_id', s.id).order('joined_at'),
      ]);
      setGroups(g.data || []); setParts(p.data || []);
      setCodes(Object.fromEntries((g.data || []).map((x: any) => [x.role, x.code])));
    }
  }, [sim.id]);
  useEffect(() => { load(); }, [load, sim.status]);
  useEffect(() => { QRCode.toDataURL(joinUrl, { width: 600, margin: 2 }).then(setQr); }, [joinUrl]);
  useLiveRefresh(live?.id, load, 8000);

  const approve = async () => {
    if (dirty) return setErr('Önce değişiklikleri kaydedin.');
    // Kontrol sekmesindeki "hata" düzeyindeki sorunlar onayı engeller; "uyarı"lar engellemez.
    if (errors.length) return setErr(`${errors.length} hata giderilmeden simülasyon onaylanamaz. “Kontrol” sekmesine bakın.`);
    const { error } = await sb().rpc('admin_approve_simulation', { p_sim: sim.id, p_note: 'Yönetici onayı' });
    if (error) setErr(errText(error)); else onChanged();
  };
  const publish = async () => {
    if (live && !confirm('Mevcut canlı oturum arşivlenecek ve yeni grup kodlarıyla yeni bir oturum açılacak. Devam edilsin mi?')) return;
    const { error } = await sb().rpc('admin_create_session', { p_sim: sim.id, p_mode: 'live' });
    if (error) setErr(errText(error)); else { onChanged(); load(); }
  };
  const unpublish = async () => {
    if (!confirm('Simülasyon yayından kaldırılsın mı? Katılımcılar artık giriş yapamaz.')) return;
    const { error } = await sb().from('simulations').update({ status: sim.approved_at ? 'approved' : 'draft' }).eq('id', sim.id);
    if (error) setErr(errText(error)); else onChanged();
  };
  const saveCode = async (g: any) => {
    const v = (codes[g.role] || '').trim().toUpperCase();
    if (!v) return;
    const { error } = await sb().from('groups').update({ code: v }).eq('id', g.id);
    if (error) return setErr(errText(error));
    await sb().from('audit_log').insert({ simulation_id: sim.id, session_id: live.id, actor: 'yonetici', action: 'grup_kodu_degisti', detail: { role: g.role } });
    load();
  };
  const setRep = async (p: any) => {
    await sb().from('participants').update({ is_rep: false }).eq('group_id', p.group_id);
    await sb().from('participants').update({ is_rep: true }).eq('id', p.id);
    await sb().from('audit_log').insert({ simulation_id: sim.id, session_id: live.id, actor: 'yonetici', action: 'temsilci_degisti', detail: { participant: p.display_name } });
    await sb().rpc('admin_touch', { p_session: live.id }); load();
  };
  const removeP = async (p: any) => {
    if (!confirm(`${p.display_name} gruptan çıkarılsın mı?`)) return;
    const { error } = await sb().from('participants').delete().eq('id', p.id);
    if (error) return setErr(errText(error));
    await sb().from('audit_log').insert({ simulation_id: sim.id, session_id: live.id, actor: 'yonetici', action: 'katilimci_cikarildi', detail: { participant: p.display_name } });
    await sb().rpc('admin_touch', { p_session: live.id }); load();
  };

  const statusSteps = [
    { k: 'draft', t: 'Taslak / inceleme' }, { k: 'approved', t: 'Yönetici onayı' }, { k: 'published', t: 'Yayında' },
  ];
  const idx = statusSteps.findIndex((x) => x.k === sim.status);

  return (
    <div className="space-y-4">
      {err && <Notice kind="error">{err}</Notice>}
      {view !== 'katilim' && <Card title="Yayın durumu">
        <ol className="mb-4 flex flex-wrap gap-2">
          {statusSteps.map((x, i) => <li key={x.k} className={cls('rounded-full px-3 py-1 text-sm', i <= idx ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500')}>{i + 1}. {x.t}</li>)}
        </ol>
        {sim.status === 'draft' && (
          <div className="space-y-2">
            <p className="text-sm">Simülasyon taslak durumunda; katılımcılar erişemez. Akışı, önizlemeyi ve provayı tamamladıktan sonra onaylayın.</p>
            {errors.length > 0 && <Notice kind="error">{errors.length} hata giderilmeden simülasyon onaylanamaz. “Kontrol” sekmesine bakın.</Notice>}
            {dirty && <Notice kind="warn">Kaydedilmemiş değişiklikler var.</Notice>}
            <Btn kind="ok" disabled={dirty || errors.length > 0} onClick={approve}>✓ Bütün simülasyonu inceledim, onaylıyorum</Btn>
          </div>
        )}
        {sim.status === 'approved' && (
          <div className="space-y-2">
            <p className="text-sm">Onaylandı ({sim.approved_at && new Date(sim.approved_at).toLocaleString('tr-TR')}). Senaryoda değişiklik yaparsanız onay otomatik olarak düşer.</p>
            <Btn onClick={publish}>🚀 Yayımla ve giriş bağlantısı oluştur</Btn>
          </div>
        )}
        {sim.status === 'published' && (
          <div className="flex flex-wrap items-center gap-2">
            <Badge color="green">Yayında</Badge>
            {!sim.approved_at && <><Notice kind="warn">Yayından sonra senaryoda değişiklik yapıldı. Yürüyen canlı oturum eski (onaylı) hâlle devam eder; yeni hâli kullanmak için önce onaylayın. Ardından yeni aşamaları “İlerleyiş ve aşamalar” ekranından yürüyen oturuma aktarabilir ya da yeni canlı oturum başlatabilirsiniz.</Notice>{errors.length > 0 && <Notice kind="error">{errors.length} hata giderilmeden değişiklikler onaylanamaz. “Kontrol” sekmesine bakın.</Notice>}<Btn small kind="ok" disabled={dirty || errors.length > 0} onClick={approve}>Son değişiklikleri onayla</Btn></>}
            <Btn small kind="ghost" disabled={!sim.approved_at} onClick={publish}>Yeni canlı oturum başlat (sıfırla)</Btn>
            <Btn small kind="ghost" onClick={unpublish}>Yayından kaldır</Btn>
          </div>
        )}
      </Card>}

      {view === 'katilim' && !(sim.status === 'published' && live) && <Notice>Katılımcı kodları ve QR, simülasyon yayına alınıp canlı oturum başlatılınca burada görünür. “Onay ve yayın” ekranından başlatabilirsiniz.</Notice>}
      {view !== 'yayin' && sim.status === 'published' && live && (
        <>
          <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
            <Card title="Tek QR kod">
              {qr && <img src={qr} alt="QR kod" className="mx-auto w-full max-w-[260px]" />}
              <div className="mt-2 break-all rounded bg-slate-50 p-2 text-center font-mono text-sm">{joinUrl}</div>
              <div className="mt-2 flex flex-wrap gap-2">
                <a href={qr} download={`kirilgan-zincir-qr-${sim.join_slug}.png`} className="rounded-lg border px-3 py-1.5 text-sm">QR’ı indir</a>
                <Btn small kind="ghost" onClick={() => navigator.clipboard.writeText(joinUrl)}>Bağlantıyı kopyala</Btn>
                <a href={`/ekran/${sim.join_slug}`} target="_blank" className="rounded-lg border px-3 py-1.5 text-sm">Projeksiyon ekranı ↗</a>
              </div>
            </Card>
            <Card title="Gruplar, kodlar ve katılımcılar">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {ROLES.map((r) => {
                  const g = groups.find((x) => x.role === r);
                  const ps = parts.filter((p) => p.group_id === g?.id);
                  if (!g) return null;
                  return (
                    <div key={r} className="rounded-lg border p-3">
                      <div className="flex items-center justify-between"><b>{roleName(sim.scenario, r)}</b><span className="text-xs text-slate-500">{ps.length}/5</span></div>
                      <div className="mt-1 flex gap-1">
                        <input className={cls(inputCls, 'py-1 font-mono uppercase')} value={codes[r] || ''} onChange={(e) => setCodes({ ...codes, [r]: e.target.value.toUpperCase() })} />
                        <Btn small kind="ghost" disabled={codes[r] === g.code} onClick={() => saveCode(g)}>Kaydet</Btn>
                      </div>
                      <ul className="mt-2 space-y-1 text-sm">
                        {ps.map((p) => (
                          <li key={p.id} className="flex items-center justify-between gap-1">
                            <span className="truncate">{p.display_name} {p.is_rep && <Badge color="blue">Temsilci</Badge>}
                              <span className={cls('ml-1 inline-block h-2 w-2 rounded-full', Date.now() - new Date(p.last_seen).getTime() < 60000 ? 'bg-emerald-500' : 'bg-slate-300')} title="Çevrimiçi durumu" /></span>
                            <span className="flex flex-none gap-1">
                              {!p.is_rep && <button className="text-xs text-brand-600" onClick={() => setRep(p)}>temsilci yap</button>}
                              <button className="text-xs text-rose-600" onClick={() => removeP(p)}>çıkar</button>
                            </span>
                          </li>
                        ))}
                        {!ps.length && <li className="text-xs text-slate-400">Henüz katılan yok</li>}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
          {view === 'all' && <><h2 className="pt-2 text-lg font-semibold">Canlı takip ekranı</h2>
          <LivePanel sessionId={live.id} /></>}
        </>
      )}
    </div>
  );
}
