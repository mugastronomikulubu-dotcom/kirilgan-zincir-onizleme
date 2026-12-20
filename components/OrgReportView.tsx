'use client';
// Final raporunun alt sektör / ortak karar / ekonomi bölümü (yönetici raporu ve yazdırılabilir sayfa ortak).
import { fmt } from '@/lib/economy';

const T = ({ rows, head }: { rows: (string | number | null | undefined)[][]; head: string[] }) => (
  <table className="w-full text-xs"><thead><tr className="text-left text-slate-500">{head.map((h, i) => <th key={i} className={i ? 'text-right' : ''}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className={j ? 'text-right tabular-nums' : 'py-0.5'}>{c ?? '—'}</td>)}</tr>)}</tbody></table>
);
const chg = (v: number) => `${v > 0 ? '+' : ''}${fmt(v)}`;
const tag = (i: any) => (i.computed ? ' (model)' : i.assumption ? ' (varsayım)' : i.source ? ' (kaynaklı)' : '');

export default function OrgReportView({ org }: { org: any }) {
  if (!org) return null;
  const e = org.economy;
  return (
    <div className="space-y-4 text-sm">
      {org.summary?.length > 0 && <ul className="list-disc pl-5">{org.summary.map((s: string, i: number) => <li key={i}>{s}</li>)}</ul>}

      {e && (
        <section><h3 className="font-semibold">Başlangıç ve son göstergeler (dönem 0 → {e.period})</h3>
          <T head={['Gösterge', 'Başlangıç', 'Son', 'Değişim']} rows={e.indicators.map((i: any) => [`${i.label} (${i.unit})${tag(i)}`, fmt(i.start), fmt(i.end), chg(i.change)])} />
          <p className="mt-1 text-xs text-slate-500">{e.note}</p>
        </section>
      )}
      {e && (
        <section><h3 className="font-semibold">Arz–talep değişimi</h3>
          <T head={['Kaynak', 'Arz (baş.→son)', 'Talep (baş.→son)', 'Denge (baş.→son)', 'İthalat (baş.→son)']} rows={e.resources.map((r: any) => [`${r.label} (${r.unit})`, `${fmt(r.supply_start)} → ${fmt(r.supply_end)}`, `${fmt(r.demand_start)} → ${fmt(r.demand_end)}`, `${fmt(r.balance_start)} → ${fmt(r.balance_end)}`, `${fmt(r.imports_start)} → ${fmt(r.imports_end)}`])} />
        </section>
      )}
      {e && (
        <section className="grid gap-3 md:grid-cols-2">
          {([['Gıda güvenliği', e.security.food], ['Enerji güvenliği', e.security.energy], ['Su güvenliği', e.security.water], ['Çevresel sonuçlar', e.environment], ['Dışa bağımlılık ve döviz', e.dependency]] as const).map(([t, l]) => (
            <div key={t}><h3 className="font-semibold">{t}</h3><T head={['Gösterge', 'Baş.', 'Son', 'Değişim']} rows={(l as any[]).map((i) => [`${i.label}${tag(i)}`, fmt(i.start), fmt(i.end), chg(i.change)])} /></div>
          ))}
          <div><h3 className="font-semibold">Yatırımlar ve maliyetler</h3>
            {e.investments.length ? <T head={['Yatırım', 'Karar', 'Devreye giriş', 'Maliyet']} rows={e.investments.map((v: any) => [`${v.label}${v.role ? ` (${v.role})` : ''}`, `dönem ${v.decided}`, v.done ? `dönem ${v.ready} ✓` : `dönem ${v.ready} (bekliyor)`, v.cost !== null ? fmt(v.cost) : '—'])} /> : <p className="text-xs text-slate-500">Yatırım kararı yok.</p>}
            {e.investments.length > 0 && <p className="text-xs">Toplam yatırım maliyeti: <b>{fmt(e.investment_cost_total)}</b></p>}</div>
        </section>
      )}
      {e?.chains?.length > 0 && <section><h3 className="font-semibold">Zincirleme etkiler (son dönem)</h3><ul className="list-disc pl-5">{e.chains.map((c: string, i: number) => <li key={i}>{c}</li>)}</ul></section>}

      <section><h3 className="font-semibold">Karar düzeyleri: alt sektör önerileri, ortak kararlar ve nihai kararlar</h3>
        {org.levels.map((l: any) => (
          <div key={l.stage_key} className="mt-2 break-inside-avoid">
            <b>{l.stage}</b>
            <table className="mt-1 w-full text-xs"><thead><tr className="text-left text-slate-500"><th>Aktör</th><th>1. Alt sektör önerileri</th><th>2. Ortak karar</th><th>3. Nihai karar</th><th className="text-right">Ortak yarar</th></tr></thead>
              <tbody>{l.roles.map((r: any) => (
                <tr key={r.role} className="border-t align-top">
                  <td className="py-1 pr-2 font-medium">{r.name}</td>
                  <td className="pr-2">{r.proposals.length ? r.proposals.map((p: any, i: number) => <div key={i}>{p.option} <span className="text-slate-500">({p.subsectors.join(', ')})</span></div>) : '—'}</td>
                  <td className="pr-2">{r.joint ? <>{r.joint.option}<div className="text-slate-500">destek {r.joint.support}/{r.joint.required} (katılımcılı {r.joint.eligible} alt sektör) · {r.joint.via}</div>{r.joint.votes.filter((v: any) => !v.support).length > 0 && <div className="text-rose-700">Karşı: {r.joint.votes.filter((v: any) => !v.support).map((v: any) => v.subsector).join(', ')}</div>}</> : '—'}</td>
                  <td className="pr-2">{r.final ? <>{r.final.option}<div className="text-slate-500">{r.final.outcome}{r.final.approvals.length ? ' · ' + r.final.approvals.map((a: any) => `${a.role}: ${a.status}`).join(', ') : ''}</div></> : '—'}</td>
                  <td className="text-right">{r.common_good_index ?? '—'}{r.chose_own_best ? ' ⚑' : ''}</td>
                </tr>
              ))}</tbody></table>
          </div>
        ))}
        <p className="mt-1 text-xs text-slate-500">⚑: grubun kendisine en yüksek katkı puanını veren seçenek seçildi.</p>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        <div><h3 className="font-semibold">Kabul edilen kararlar</h3><ul className="list-disc pl-5 text-xs">{org.accepted.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul>{!org.accepted.length && <p className="text-xs">—</p>}</div>
        <div><h3 className="font-semibold">Reddedilen kararlar</h3><ul className="list-disc pl-5 text-xs">{org.rejected.map((x: string, i: number) => <li key={i}>{x}</li>)}</ul>{!org.rejected.length && <p className="text-xs">—</p>}</div>
      </section>

      <section><h3 className="font-semibold">Ortak yarar ve grup çıkarı değerlendirmesi</h3>
        <T head={['Aktör', 'Karar', 'Ortak yarar endeksi', 'En kazançlı seçenek', 'Onay talebi kabulü', 'Sınıf']} rows={org.behaviour.map((b: any) => [b.name, b.decisions, b.index ?? '—', `${b.own_best_count} kez`, `${b.approvals_accepted}/${b.approvals_given}`, b.class])} />
        <p className="mt-1 text-xs text-slate-500">Yöntem: {org.method}</p>
      </section>

      <section><h3 className="font-semibold">Liderlik kayıtları</h3>
        {org.leaders.length ? <T head={['Aktör', 'Lider (alt sektör)', 'Puan', 'Başlangıç', 'Bitiş']} rows={org.leaders.map((l: any) => [l.role, l.subsector, l.score ?? '—', `${new Date(l.assigned_at).toLocaleTimeString('tr-TR')}${l.reason ? ' · ' + l.reason : ''}`, l.ended_at ? `${new Date(l.ended_at).toLocaleTimeString('tr-TR')} · ${l.end_reason}` : 'görevde'])} /> : <p className="text-xs">Lider ataması yok.</p>}
        <div className="mt-2"><T head={['Aktör', 'Taslak', 'Lider iletti', 'Yönetici iletti', 'Geri çekildi']} rows={org.leader_activity.map((x: any) => [x.role, x.drafts, x.sent, x.forced, x.withdrawn])} /></div>
      </section>
    </div>
  );
}
