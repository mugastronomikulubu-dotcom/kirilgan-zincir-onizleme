'use client';
import { useEffect, useState } from 'react';
import { sb, errText } from '@/lib/supabase';
import type { SimulationRow } from '@/lib/types';
import LivePanel from './LivePanel';
import { Badge, Btn, Card, Notice } from '../ui';

export default function TestTab({ sim, dirty }: { sim: SimulationRow; dirty: boolean }) {
  const [list, setList] = useState<any[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const load = async () => {
    const { data } = await sb().from('sessions').select('id,created_at,status,current_stage').eq('simulation_id', sim.id).eq('mode', 'test').order('created_at', { ascending: false });
    setList(data || []);
    if (!sel && data?.[0]) setSel(data[0].id);
  };
  useEffect(() => { load(); }, []); // eslint-disable-line
  const create = async () => {
    const { data, error } = await sb().rpc('admin_create_session', { p_sim: sim.id, p_mode: 'test' });
    if (error) return setErr(errText(error));
    setSel(data); load();
  };
  const del = async (id: string) => {
    if (!confirm('Bu prova oturumu ve tüm prova verileri silinsin mi?')) return;
    const { error } = await sb().from('sessions').delete().eq('id', id).eq('mode', 'test');
    if (error) return setErr(errText(error));
    if (sel === id) setSel(null); load();
  };
  return (
    <div className="space-y-4">
      <Card title="Prova oturumları" right={<Btn onClick={create}>+ Yeni prova başlat</Btn>}>
        {dirty && <Notice kind="warn">Kaydedilmemiş değişiklikler var. Prova, senaryonun kayıtlı son hâlini kullanır.</Notice>}
        {err && <Notice kind="error">{err}</Notice>}
        <p className="mb-2 text-sm text-slate-600">Prova oturumu senaryonun o anki kopyasıyla açılır ve gerçek etkinlik verilerine karışmaz. Grupların yerine karar verin, onay/ret deneyin, süreleri ve puanları kontrol edin.</p>
        <div className="flex flex-wrap gap-2">
          {list.map((s) => (
            <div key={s.id} className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${sel === s.id ? 'border-brand-600 bg-brand-50' : ''}`}>
              <button onClick={() => setSel(s.id)}>{new Date(s.created_at).toLocaleString('tr-TR')}</button>
              <Badge>{({ ready: 'Hazır', running: 'Sürüyor', paused: 'Duraklatıldı', finished: 'Bitti' } as any)[s.status]}</Badge>
              <button className="text-rose-600" onClick={() => del(s.id)} title="Sil">🗑</button>
            </div>
          ))}
          {!list.length && <span className="text-sm text-slate-500">Henüz prova yok.</span>}
        </div>
      </Card>
      {sel && <LivePanel key={sel} sessionId={sel} testMode />}
    </div>
  );
}
