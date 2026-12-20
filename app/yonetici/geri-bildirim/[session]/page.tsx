'use client';
import { use, useEffect, useState } from 'react';
import AdminGate from '@/components/admin/AdminGate';
import { loadFeedback, FeedbackSummary, FeedbackComments } from '@/components/admin/FeedbackTab';
import { KzLogo, PartnerStrip } from '@/components/Brand';
import { errText } from '@/lib/supabase';

function Printable({ id }: { id: string }) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { loadFeedback(id).then(setD).catch((e) => setErr(errText(e))); }, [id]);
  if (err) return <p className="p-6 text-rose-700">{err}</p>;
  if (!d) return <p className="p-6">Yükleniyor…</p>;
  const s = d.session;
  return (
    <main className="mx-auto max-w-5xl space-y-5 bg-white p-8 text-[13px]">
      <div className="no-print flex justify-end"><button className="rounded-lg bg-brand-600 px-4 py-2 text-white" onClick={() => window.print()}>Yazdır / PDF kaydet</button></div>
      <header className="border-b border-line pb-3">
        <KzLogo priority className="mb-3 h-14" />
        <div className="text-xs uppercase tracking-wide text-brand-600">Katılımcı Değerlendirme Raporu</div>
        <h1 className="text-2xl font-bold">{s.simulations?.name}</h1>
        <div className="text-muted">{s.mode === 'test' ? 'PROVA OTURUMU · ' : ''}{new Date(s.created_at).toLocaleDateString('tr-TR')} · {d.rows.length} / {d.partCount} katılımcı yanıtladı</div>
      </header>
      {d.rows.length ? <>
        <FeedbackSummary rows={d.rows} sc={s.scenario} />
        <section><h2 className="mb-2 text-lg font-semibold">Yazılı görüşler</h2><FeedbackComments rows={d.rows} sc={s.scenario} /></section>
      </> : <p>Henüz değerlendirme yok.</p>}
      <footer className="border-t border-line pt-3"><PartnerStrip maxWidth={360} /></footer>
    </main>
  );
}

export default function Page({ params }: { params: Promise<{ session: string }> }) {
  const { session } = use(params);
  return <AdminGate><Printable id={session} /></AdminGate>;
}
