'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AdminGate from '@/components/admin/AdminGate';
import AdminShell from '@/components/admin/AdminShell';
import { sb, errText } from '@/lib/supabase';
import { emptyScenario } from '@/lib/defaults';
import { Badge, Btn, Card, Field, Notice, inputCls } from '@/components/ui';
import { STATUS_LABELS } from '@/lib/types';
import { ChainGraphic, Icon } from '@/components/kimlik';

function Dashboard() {
  const router = useRouter();
  const [sims, setSims] = useState<any[] | null>(null);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [err, setErr] = useState('');
  const load = async () => {
    const { data, error } = await sb().from('simulations').select('id,name,description,status,updated_at,created_at,join_slug,sessions(id,mode,status,archived)').order('created_at', { ascending: false });
    if (error) setErr(errText(error)); else setSims(data);
  };
  useEffect(() => { load(); }, []);
  const create = async () => {
    setErr('');
    const { data, error } = await sb().from('simulations').insert({ name: name.trim(), description: desc.trim(), scenario: emptyScenario() }).select('id').single();
    if (error) return setErr(errText(error));
    router.push(`/yonetici/${data.id}?tab=kurgu`);
  };
  const color = (s: string) => (s === 'published' ? 'green' : s === 'approved' ? 'blue' : s === 'archived' ? 'slate' : 'amber') as any;
  return (
    <AdminShell title="Simülasyonlar" nav={[{ key: 'sim', label: 'Simülasyonlar', href: '/yonetici', active: true }]}>
      {err && <Notice kind="error">{err}</Notice>}
      <section className="kz-band kz-topo flex items-center justify-between gap-4 overflow-hidden rounded-card px-5 py-5 text-white">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-accent-200">Kontrol merkezi</div>
          <h2 className="font-display text-2xl font-bold leading-tight sm:text-3xl">Kırılgan Zincir simülasyonları</h2>
          <p className="mt-1 max-w-xl text-sm text-white/75">Kurgu yükleyin, provasını yapın, yayına alın ve canlı oturumu yönetin. Canlı oturumu olan simülasyonlar listede işaretlidir.</p>
        </div>
        <ChainGraphic dark labels={false} className="hidden h-28 w-28 flex-none sm:block" />
      </section>
      <Card title="Yeni simülasyon oluştur">
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Simülasyon adı"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Kuraklık Krizi 2027" /></Field>
          <div className="md:col-span-2"><Field label="Açıklama"><input className={inputCls} value={desc} onChange={(e) => setDesc(e.target.value)} /></Field></div>
        </div>
        <div className="mt-3"><Btn disabled={!name.trim()} onClick={create}>Oluştur ve kurgu yükle →</Btn></div>
      </Card>
      <Card title="Tüm simülasyonlar">
        {!sims ? <p className="text-slate-500">Yükleniyor…</p> : !sims.length ? <p className="text-slate-500">Henüz simülasyon yok.</p> : (
          <div className="divide-y divide-line">
            {sims.map((s) => {
              const live = s.sessions?.find((x: any) => x.mode === 'live' && !x.archived);
              return (
                <Link key={s.id} href={`/yonetici/${s.id}`} className="-mx-2 flex flex-wrap items-center justify-between gap-3 rounded-xl px-2 py-3 hover:bg-canvas sm:flex-nowrap">
                  <div className="flex min-w-0 items-center gap-3">
                  <span className={'flex h-10 w-10 flex-none items-center justify-center rounded-xl ' + (live && live.status === 'running' ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-50 text-brand-600')}><Icon name="zincir" /></span>
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold leading-tight">{s.name}</div>
                    <div className="truncate text-sm text-slate-500">{s.description || '—'}</div>
                  </div>
                  </div>
                  <div className="flex flex-none items-center gap-2">
                    {live && <Badge color="violet">Canlı: {STATUS_LABELS[live.status]}</Badge>}
                    <Badge color={color(s.status)}>{STATUS_LABELS[s.status]}</Badge>
                    <span className="text-xs text-slate-400">{new Date(s.updated_at).toLocaleDateString('tr-TR')}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>
    </AdminShell>
  );
}

export default function Page() {
  return <AdminGate><Dashboard /></AdminGate>;
}
