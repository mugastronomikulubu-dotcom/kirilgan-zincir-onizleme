'use client';
import { Suspense, use, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import AdminGate from '@/components/admin/AdminGate';
import AdminShell from '@/components/admin/AdminShell';
import { sb, errText } from '@/lib/supabase';
import { normalizeScenario, validateScenario } from '@/lib/scenario';
import { STATUS_LABELS, type Scenario, type SimulationRow } from '@/lib/types';
import { Badge, Btn, Card, Field, Notice, inputCls } from '@/components/ui';
import SourceTab from '@/components/admin/SourceTab';
import { FlowEditor, GeneralEditor, ScoringEditor } from '@/components/admin/ScenarioEditor';
import { EconomyEditor, OrgEditor } from '@/components/admin/OrgEditor';
import PreviewTab from '@/components/admin/PreviewTab';
import TestTab from '@/components/admin/TestTab';
import PublishTab from '@/components/admin/PublishTab';
import ReportTab from '@/components/admin/ReportTab';
import FeedbackTab from '@/components/admin/FeedbackTab';

const TABS = [
  ['genel', 'Genel', ''], ['kurgu', '1 · Kurgu yükle', 'Hazırlık'], ['akis', '2 · Akış ve düzenleme', 'Hazırlık'], ['org', '2a · Alt sektör ve liderlik', 'Hazırlık'], ['ekonomi', '2b · Kaynak ekonomisi', 'Hazırlık'], ['puan', '3 · Puanlama', 'Hazırlık'],
  ['kontrol', '4 · Kontrol', 'Hazırlık'], ['onizleme', '5 · Önizleme', 'Deneme'], ['prova', '6 · Prova', 'Deneme'], ['yayin', '7 · Onay, yayın ve canlı', 'Uygulama'],
  ['rapor', '8 · Final raporu', 'Uygulama'], ['geri', '9 · Katılımcı geri bildirimleri', 'Uygulama'], ['kayit', 'Kayıtlar', 'Uygulama'],
] as const;

function Workspace({ id }: { id: string }) {
  const router = useRouter();
  const q = useSearchParams();
  const tab = q.get('tab') || 'genel';
  const [sim, setSim] = useState<SimulationRow | null>(null);
  const [sc, setSc] = useState<Scenario | null>(null);
  const [dirty, setDirty] = useState(false);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');
  const [sel, setSel] = useState(0);

  const load = useCallback(async () => {
    const { data, error } = await sb().from('simulations').select('*').eq('id', id).single();
    if (error) return setErr(errText(error));
    setSim(data as any); setSc(normalizeScenario(data.scenario)); setDirty(false);
  }, [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h); return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const mutate = (fn: (s: Scenario) => void) => { setSc((prev) => { const n = structuredClone(prev!); fn(n); return n; }); setDirty(true); };

  const save = async (next?: Scenario, note?: string, method?: string) => {
    const scen = next || sc!;
    setErr('');
    if (sim!.status !== 'draft' && !next && !confirm('Simülasyon onaylı/yayında. Değişiklik kaydedilirse onay düşer; yeni bir yayın için yeniden onay gerekir. Yürüyen canlı oturum etkilenmez. Devam edilsin mi?')) return;
    const patch: any = { scenario: scen };
    if (method) patch.generation_method = method;
    const { data, error } = await sb().from('simulations').update(patch).eq('id', id).select('*').single();
    if (error) return setErr(errText(error));
    await sb().from('scenario_versions').insert({ simulation_id: id, scenario: scen, note: note || 'Düzenleme kaydedildi' });
    setSim(data as any); setSc(normalizeScenario(data.scenario)); setDirty(false);
    setSaved('Kaydedildi'); setTimeout(() => setSaved(''), 2500);
  };

  if (!sim || !sc) return <div className="p-6 text-muted">{err ? <Notice kind="error">{err}</Notice> : 'Yükleniyor…'}</div>;
  const issues = [...validateScenario(sc), ...(sc.issues || []).filter((i) => !i.resolved).map((i) => ({ ...i, source: 'analiz' }))];
  const nErr = issues.filter((i) => i.severity === 'hata').length;
  const go = (t: string) => router.replace(`/yonetici/${id}?tab=${t}`);

  return (
    <AdminShell
      back={{ href: '/yonetici', label: 'Simülasyonlar' }}
      title={sim.name}
      titleExtra={<Badge color={sim.status === 'published' ? 'green' : sim.status === 'approved' ? 'blue' : 'amber'}>{STATUS_LABELS[sim.status]}</Badge>}
      actions={<>
        {saved && <span className="text-sm text-emerald-700" role="status">✓ {saved}</span>}
        {dirty && <span className="text-sm text-amber-700">Kaydedilmemiş değişiklik</span>}
        <Btn disabled={!dirty} onClick={() => save()}>Kaydet</Btn>
        {dirty && <Btn kind="ghost" onClick={() => confirm('Değişiklikler geri alınsın mı?') && load()}>Geri al</Btn>}
      </>}
      nav={TABS.map(([k, t, g]) => ({ key: k, label: t, group: g, active: tab === k, onClick: () => go(k), badge: k === 'kontrol' ? nErr : 0 }))}
    >
        {err && <Notice kind="error">{err}</Notice>}
        {tab === 'genel' && (
          <>
            <Card title="Simülasyon bilgileri">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Ad"><input className={inputCls} value={sim.name} onChange={(e) => setSim({ ...sim, name: e.target.value })} onBlur={() => sb().from('simulations').update({ name: sim.name }).eq('id', id)} /></Field>
                <Field label="Açıklama"><input className={inputCls} value={sim.description} onChange={(e) => setSim({ ...sim, description: e.target.value })} onBlur={() => sb().from('simulations').update({ description: sim.description }).eq('id', id)} /></Field>
              </div>
              <div className="mt-3 grid gap-2 text-sm text-slate-600 md:grid-cols-4">
                <div>Kaynak kurgu: <b>{sim.source_filename || '—'}</b></div>
                <div>Oluşturma yöntemi: <b>{sim.generation_method || '—'}</b></div>
                <div>Aşama sayısı: <b>{sc.stages.length}</b></div>
                <div>Kontrol: {nErr ? <Badge color="red">{nErr} hata</Badge> : <Badge color="green">Hata yok</Badge>}</div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Btn kind="danger" onClick={async () => { if (prompt('Silmek için simülasyon adını yazın:') === sim.name) { const { error } = await sb().from('simulations').delete().eq('id', id); if (error) setErr(errText(error)); else router.push('/yonetici'); } }}>Simülasyonu sil</Btn>
                <Btn kind="ghost" onClick={async () => { const { data, error } = await sb().from('simulations').insert({ name: sim.name + ' (kopya)', description: sim.description, scenario: sc, source_text: sim.source_text, source_filename: sim.source_filename, generation_method: 'Kopya' }).select('id').single(); if (error) setErr(errText(error)); else router.push(`/yonetici/${data.id}`); }}>Kopyasını oluştur</Btn>
              </div>
            </Card>
            <GeneralEditor sc={sc} mutate={mutate} />
          </>
        )}
        {tab === 'kurgu' && <SourceTab sim={sim} hasStages={sc.stages.length > 0} onSaved={(p) => setSim({ ...sim, ...p })}
          onScenario={async (n, method) => { await save(n, `Kurgu analizi: ${method}`, method); setSel(0); }} />}
        {tab === 'akis' && <FlowEditor sc={sc} mutate={mutate} sel={sel} setSel={setSel} />}
        {tab === 'puan' && <ScoringEditor sc={sc} mutate={mutate} />}
        {tab === 'org' && <OrgEditor sc={sc} mutate={mutate} />}
        {tab === 'ekonomi' && <EconomyEditor sc={sc} mutate={mutate} />}
        {tab === 'kontrol' && (
          <Card title="Eksik ve çelişkili bilgiler">
            <p className="mb-3 text-sm text-slate-600">Sistem senaryoyu her değişiklikte yeniden denetler. Analiz sırasında bildirilen uyarılar ayrıca listelenir; eksik bilgiler otomatik olarak doldurulmaz, düzeltmeyi siz yaparsınız.</p>
            {!issues.length && <Notice kind="ok">Sorun bulunmadı.</Notice>}
            <ul className="space-y-2">
              {issues.map((i: any, k) => (
                <li key={k} className="flex items-start justify-between gap-2 rounded-lg border p-2 text-sm">
                  <div>
                    <Badge color={i.severity === 'hata' ? 'red' : i.severity === 'uyari' ? 'amber' : 'blue'}>{i.severity === 'hata' ? 'Hata' : i.severity === 'uyari' ? 'Uyarı' : 'Öneri'}</Badge>
                    {i.source && <Badge color="violet">Analiz</Badge>} <span>{i.message}</span>
                    {i.suggestion && <div className="mt-0.5 text-xs text-slate-500">Öneri: {i.suggestion}</div>}
                  </div>
                  <div className="flex flex-none gap-1">
                    {i.stage_key && <Btn small kind="light" onClick={() => { setSel(Math.max(0, sc.stages.findIndex((s) => s.key === i.stage_key))); go('akis'); }}>Aşamaya git</Btn>}
                    {i.source && <Btn small kind="light" onClick={() => mutate((s) => { const x = s.issues?.find((y) => y.message === i.message); if (x) x.resolved = true; })}>Çözüldü</Btn>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {tab === 'onizleme' && <PreviewTab sc={sc} simName={sim.name} />}
        {tab === 'prova' && <TestTab sim={sim} dirty={dirty} />}
        {tab === 'yayin' && <PublishTab sim={sim} dirty={dirty} onChanged={load} />}
        {tab === 'rapor' && <ReportTab sim={sim} />}
        {tab === 'geri' && <FeedbackTab sim={sim} />}
        {tab === 'kayit' && <LogTab simId={id} onRestore={async (s) => { await save(normalizeScenario(s), 'Önceki sürüm geri yüklendi'); }} />}
    </AdminShell>
  );
}

function LogTab({ simId, onRestore }: { simId: string; onRestore: (s: any) => void }) {
  const [log, setLog] = useState<any[]>([]);
  const [vers, setVers] = useState<any[]>([]);
  useEffect(() => {
    sb().from('audit_log').select('*').eq('simulation_id', simId).order('id', { ascending: false }).limit(500).then(({ data }) => setLog(data || []));
    sb().from('scenario_versions').select('id,note,created_at,scenario').eq('simulation_id', simId).order('id', { ascending: false }).limit(50).then(({ data }) => setVers(data || []));
  }, [simId]);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      <Card title="İşlem kayıtları (silinemez)">
        <div className="max-h-[600px] overflow-y-auto text-sm">
          <table className="w-full"><tbody>
            {log.map((l) => <tr key={l.id} className="border-b align-top"><td className="whitespace-nowrap py-1 pr-2 text-xs text-slate-500">{new Date(l.created_at).toLocaleString('tr-TR')}</td><td className="pr-2">{l.actor}</td><td className="pr-2 font-medium">{l.action}</td><td className="break-all font-mono text-xs text-slate-500">{JSON.stringify(l.detail)}</td></tr>)}
          </tbody></table>
          {!log.length && <p className="text-slate-500">Kayıt yok.</p>}
        </div>
      </Card>
      <Card title="Senaryo sürümleri">
        <ul className="space-y-1 text-sm">
          {vers.map((v) => <li key={v.id} className="flex items-center justify-between gap-2 border-b py-1"><span><span className="text-xs text-slate-500">{new Date(v.created_at).toLocaleString('tr-TR')}</span><br />{v.note}</span><Btn small kind="light" onClick={() => confirm('Bu sürüm geri yüklensin mi? (Mevcut hâl de sürüm olarak kalır)') && onRestore(v.scenario)}>Geri yükle</Btn></li>)}
        </ul>
      </Card>
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <AdminGate><Suspense fallback={<div className="p-6">Yükleniyor…</div>}><Workspace id={id} /></Suspense></AdminGate>;
}
