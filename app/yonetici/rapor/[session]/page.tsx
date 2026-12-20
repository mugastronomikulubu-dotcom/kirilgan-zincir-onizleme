'use client';
import { use, useEffect, useState } from 'react';
import AdminGate from '@/components/admin/AdminGate';
import { sb } from '@/lib/supabase';
import { ROLES } from '@/lib/types';
import { KzLogo, PartnerStrip } from '@/components/Brand';
import OrgReportView from '@/components/OrgReportView';

function Printable({ id }: { id: string }) {
  const [s, setS] = useState<any>(null);
  const [name, setName] = useState('');
  useEffect(() => {
    sb().from('sessions').select('*, simulations(name)').eq('id', id).single().then(({ data }) => { setS(data); setName((data as any)?.simulations?.name || ''); });
  }, [id]);
  if (!s) return <p className="p-6">Yükleniyor…</p>;
  const r = s.report;
  if (!r) return <p className="p-6">Bu oturum için kaydedilmiş rapor yok.</p>;
  return (
    <main className="mx-auto max-w-3xl space-y-5 bg-white p-8 text-[13px] leading-relaxed">
      <div className="no-print flex justify-end"><button className="rounded-lg bg-brand-600 px-4 py-2 text-white" onClick={() => window.print()}>Yazdır / PDF kaydet</button></div>
      <header className="border-b border-line pb-3">
        <KzLogo priority className="mb-3 h-14" />
        <div className="text-xs uppercase tracking-wide text-brand-600">Final Değerlendirme Raporu</div>
        <h1 className="text-2xl font-bold">{name}</h1>
        <div className="text-slate-500">{s.mode === 'test' ? 'PROVA OTURUMU · ' : ''}{new Date(s.created_at).toLocaleDateString('tr-TR')} · {s.report_approved ? 'Yönetici onaylı' : 'Taslak'}</div>
      </header>
      <section><h2 className="text-lg font-semibold">Genel değerlendirme</h2><p>{r.overall}</p>
        <p className="mt-1">İstikrar puanı: {r.stability.initial} → <b>{r.stability.final}</b> ({r.stability.change >= 0 ? '+' : ''}{r.stability.change}). Onay talepleri: {r.approvals.total} (onay {r.approvals.approved}, ret {r.approvals.rejected}, süre aşımı {r.approvals.expired}).</p>
      </section>
      <section><h2 className="text-lg font-semibold">Göstergeler</h2>
        <table className="w-full"><tbody>{r.indicators.map((i: any) => <tr key={i.key} className="border-b"><td className="py-0.5">{i.label}</td><td className="text-right">{i.initial} → {i.value}</td><td className={`text-right ${i.change >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{i.change >= 0 ? '+' : ''}{i.change}</td></tr>)}</tbody></table>
      </section>
      <section><h2 className="text-lg font-semibold">Kriz aşamaları ve kararlar</h2>
        {r.stages.map((st: any, i: number) => <div key={i} className="mt-1"><b>{i + 1}. {st.title}</b><ul className="list-disc pl-5">{st.decisions.map((d: any, j: number) => <li key={j}>{d.role}: {d.option} ({d.outcome})</li>)}</ul></div>)}
      </section>
      {r.org && <section><h2 className="text-lg font-semibold">Alt sektörler, ortak kararlar ve kaynak ekonomisi</h2><OrgReportView org={r.org} /></section>}
      <section><h2 className="text-lg font-semibold">Final sıralaması</h2>
        <ol className="list-decimal pl-5">{r.ranking.map((x: any) => <li key={x.role}><b>{x.name}</b> – {x.score} puan. {x.rationale}</li>)}</ol>
      </section>
      {ROLES.map((role) => { const g = r.groups[role]; return (
        <section key={role} className="border-t pt-3"><h2 className="text-lg font-semibold">Karar karnesi: {g.name} ({g.score} puan)</h2>
          <ul className="list-disc pl-5">{g.decisions.map((d: any, i: number) => <li key={i}>{d.stage}: {d.option} ({d.outcome})</li>)}</ul>
          <p><b>Olumlu yönler:</b> {g.positives.join(', ') || '—'}</p>
          <p><b>Eksiklikler:</b> {g.negatives.join(', ') || '—'}</p>
          {g.effects_on_others.length > 0 && <p><b>Diğer gruplara etkiler:</b> {g.effects_on_others.join(' ')}</p>}
          <p><b>İş birliği performansı:</b> {g.cooperation}</p>
          <p><b>Geliştirilebilecek noktalar:</b> {g.improvements.join(' ') || '—'}</p>
          {g.alternatives.length > 0 && <div><b>Alternatif karar önerileri:</b><ul className="list-disc pl-5">{g.alternatives.map((a: string, i: number) => <li key={i}>{a}</li>)}</ul></div>}
          {g.notes && <p className="italic">{g.notes}</p>}
        </section>); })}
      <section className="border-t pt-3"><h2 className="text-lg font-semibold">Öğrenilen dersler</h2><ul className="list-disc pl-5">{r.lessons.map((l: string, i: number) => <li key={i}>{l}</li>)}</ul></section>
      <footer className="space-y-4 border-t border-line pt-2 text-xs text-muted">
        <div>{r.method} · Oluşturulma: {new Date(r.generated_at).toLocaleString('tr-TR')}</div>
        <PartnerStrip maxWidth={360} />
      </footer>
    </main>
  );
}

export default function Page({ params }: { params: Promise<{ session: string }> }) {
  const { session } = use(params);
  return <AdminGate><Printable id={session} /></AdminGate>;
}
