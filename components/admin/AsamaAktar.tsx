'use client';
// Canlı oturuma yeni aşama aktarma. Yalnızca onaylı ve hatasız kurgu aktarılır; açılmış aşamalar değişmez.
// Yazma, "current_stage" hâlâ aynıysa yapılır: bu sırada aşama ilerlediyse hiçbir şey değişmez, yönetici yeniden dener.
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { sb, errText } from '@/lib/supabase';
import { asamaAktarimi } from '@/lib/asamalar';
import { normalizeScenario, validateScenario } from '@/lib/scenario';
import type { SessionRow } from '@/lib/types';
import { Btn, Notice } from '../ui';
import { Icon } from '../kimlik';

export default function AsamaAktar({ s, onDone }: { s: SessionRow; onDone: () => void }) {
  const [sim, setSim] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await sb().from('simulations').select('id,approved_at,scenario').eq('id', s.simulation_id).single();
    if (error) setErr(errText(error)); else setSim(data);
  }, [s.simulation_id]);
  useEffect(() => { load(); }, [load, s.current_stage]);
  if (!sim || s.status === 'finished') return null;

  const kurgu = normalizeScenario(sim.scenario), oturum = normalizeScenario(s.scenario);
  const a = asamaAktarimi(oturum, kurgu, s.current_stage);
  const hatalar = a.senaryo && a.degisti ? validateScenario(a.senaryo).filter((i) => i.severity === 'hata') : [];
  const son = s.current_stage >= 0 && s.current_stage + 1 >= oturum.stages.length;
  const adlar = (l: { title: string }[]) => l.map((x) => `“${x.title}”`).join(', ');
  const akis = `/yonetici/${sim.id}?tab=akis`, yayin = `/yonetici/${sim.id}?tab=yayin`;

  const aktar = async () => {
    if (!a.senaryo) return;
    if (!confirm(`Kurgudaki değişiklikler canlı oturuma aktarılsın mı? Açılmış aşamalar ve verilmiş kararlar değişmez.${a.cikarilan.length ? ` Çıkarılacak aşama: ${adlar(a.cikarilan)}.` : ''}`)) return;
    setBusy(true); setErr(''); setOk('');
    const { data, error } = await sb().from('sessions').update({ scenario: a.senaryo }).eq('id', s.id).eq('current_stage', s.current_stage).select('id');
    if (error || !data?.length) { setBusy(false); setErr(error ? errText(error) : 'Bu sırada aşama değişti; hiçbir şey aktarılmadı. Güncel durumu görüp yeniden deneyin.'); onDone(); return; }
    const kayit = await sb().from('audit_log').insert({ simulation_id: sim.id, session_id: s.id, actor: 'yonetici', action: 'asamalar_aktarildi', detail: { onceki: oturum.stages.length, yeni: a.senaryo.stages.length, eklenen: a.eklenen.map((x) => x.key), duzenlenen: a.duzenlenen.map((x) => x.key), cikarilan: a.cikarilan.map((x) => x.key) } });
    await sb().rpc('admin_touch', { p_session: s.id });
    setBusy(false); setOk('Aşamalar canlı oturuma aktarıldı; bütün ekranlar kendiliğinden güncellenir.');
    if (kayit.error) setErr('Aşamalar aktarıldı ancak işlem kaydı yazılamadı: ' + errText(kayit.error));
    onDone();
  };

  return (
    <div className="space-y-3 border-t border-line px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-[1_1_18rem]">
          <h3 className="font-display text-lg font-bold leading-tight">{son ? 'Kurgudaki son aşama açık' : 'Yeni kriz aşaması gerekirse'}</h3>
          <p className="mt-0.5 text-sm text-slate-600">{son
            ? 'Simülasyon kendiliğinden bitmez: siz Sonlandır’a basana kadar sürer. Devam etmek için kurguya yeni aşama ekleyin.'
            : 'Simülasyon sürerken kurguya aşama ekleyebilirsiniz. Onayladıktan sonra buradan canlı oturuma aktarın.'}</p>
        </div>
        <Link href={akis} className="kz-press inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-white px-4 text-sm font-semibold hover:border-brand-200 hover:bg-brand-50"><Icon name="katman" className="h-4 w-4" />Aşama ekle ya da düzenle</Link>
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      {ok && <Notice kind="ok">{ok}</Notice>}
      {a.engel ? <Notice kind="warn">{a.engel}</Notice> : a.degisti && (
        <div className="rounded-xl border border-accent-200 bg-accent-50 p-3 text-sm">
          <b>Kurguda, canlı oturumda olmayan değişiklikler var.</b>
          <ul className="mt-1 space-y-0.5 text-slate-700">
            {a.eklenen.length > 0 && <li>Eklenecek: {adlar(a.eklenen)}</li>}
            {a.duzenlenen.length > 0 && <li>Düzenlenecek: {adlar(a.duzenlenen)}</li>}
            {a.cikarilan.length > 0 && <li>Çıkarılacak: {adlar(a.cikarilan)}</li>}
            {!a.eklenen.length && !a.duzenlenen.length && !a.cikarilan.length && <li>Açılmamış aşamaların sırası değişecek.</li>}
          </ul>
          {hatalar.length > 0 && <p className="mt-2 text-coral-700">Aktarılamaz: {hatalar[0].message}</p>}
          <div className="mt-3">{sim.approved_at
            ? <Btn disabled={busy || hatalar.length > 0} onClick={aktar}>{busy ? 'Aktarılıyor…' : 'Aşamaları canlı oturuma aktar'}</Btn>
            : <p>Aktarmadan önce kurguyu onaylayın: <Link href={yayin} className="font-semibold text-brand-600 underline underline-offset-2">Onay ve yayın ekranına git</Link></p>}</div>
        </div>
      )}
    </div>
  );
}
