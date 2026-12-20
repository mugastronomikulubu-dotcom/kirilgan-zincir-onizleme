'use client';
// Senaryo düzeyinde (tasarım) yönetici düzenleyicileri: Organizasyon (alt sektörler, uzlaşı, liderlik soruları)
// ve Ekonomi (göstergeler, faaliyetler, talep). Canlı oturumdaki kod/katılımcı yönetimi OrgLivePanel'dedir.
import { useState } from 'react';
import { ROLES, ROLE_LABELS, type Role, type Scenario, type SubsectorDef, type LeaderQuestion, type CountryIndicator } from '@/lib/types';
import { COMPUTED, computeEconomy, fmt } from '@/lib/economy';
import { Badge, Btn, Card, Field, Notice, cls, inputCls } from '../ui';
import { JsonField, type Mutate } from './ScenarioEditor';

const slug = (t: string) => t.toLocaleLowerCase('tr').replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' } as any)[c]).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'alt';

export function OrgEditor({ sc, mutate }: { sc: Scenario; mutate: Mutate }) {
  const org = sc.organization;
  const [role, setRole] = useState<Role>('uretici');
  const ensure = (s: Scenario) => { if (!s.organization) s.organization = { enabled: false, consensus_ratio: 0.5, subsectors: {} }; return s.organization; };
  const subs: SubsectorDef[] = org?.subsectors?.[role] || [];
  const updSub = (i: number, fn: (x: SubsectorDef) => void) => mutate((s) => { const o = ensure(s); fn(o.subsectors[role]![i]); });
  const acts = sc.economy?.activities || [];
  const lead = sc.leadership;
  const ensureL = (s: Scenario) => { if (!s.leadership) s.leadership = { criteria: [], questions: [] }; return s.leadership; };

  return (
    <div className="space-y-4">
      <Card title="Alt sektörlü organizasyon">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={!!org?.enabled} onChange={(e) => mutate((s) => { ensure(s).enabled = e.target.checked; })} />
          Alt sektör ve liderlik sistemini kullan
        </label>
        <p className="mt-1 text-xs text-slate-500">Açıkken her ana aktör, alt sektör katılımcılarının önerileri ve liderin hazırladığı ortak kararla karar verir. Eski grup kodu ile giriş ekranı çalışmaya devam eder, ancak grup temsilcisi doğrudan karar gönderemez. Kapalıyken sistem eskisi gibi çalışır.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-4">
          <Field label="Ortak karar için destek oranı" hint="Katılımcısı olan etkin alt sektörlerin oranı (0–1]"><input type="number" step="0.05" min={0.05} max={1} className={inputCls} value={org?.consensus_ratio ?? 0.5} onChange={(e) => mutate((s) => { ensure(s).consensus_ratio = Number(e.target.value); })} /></Field>
          <Field label="Ana aktör başına en fazla aktif katılımcı"><input type="number" min={1} className={inputCls} value={org?.max_active_per_role ?? 10} onChange={(e) => mutate((s) => { ensure(s).max_active_per_role = Math.max(1, Number(e.target.value) || 10); })} /></Field>
          <Field label="Alt sektör başına en fazla kişi" hint="Boş: sınır yok"><input type="number" min={1} className={inputCls} value={org?.max_per_subsector ?? ''} onChange={(e) => mutate((s) => { const o = ensure(s); if (e.target.value === '') delete o.max_per_subsector; else o.max_per_subsector = Math.max(1, Number(e.target.value)); })} /></Field>
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={org?.public_decisions !== false} onChange={(e) => mutate((s) => { const o = ensure(s); if (e.target.checked) delete o.public_decisions; else o.public_decisions = false; })} /> Kararlar seyirci ekranında görünsün</label>
        </div>
      </Card>

      <Card title="Alt sektörler" right={<div className="flex flex-wrap gap-1">{ROLES.map((r) => <Btn key={r} small kind={r === role ? 'primary' : 'light'} onClick={() => setRole(r)}>{sc.roles[r]?.name || ROLE_LABELS[r]} ({org?.subsectors?.[r]?.length || 0})</Btn>)}</div>}>
        <p className="mb-2 text-xs text-slate-500">Alt sektörler senaryodan oturuma kopyalanır; her alt sektörün kodu oturum oluşturulurken üretilir. Canlı oturumda alt sektör eklemek, kapatmak veya kod yenilemek için “Onay, yayın ve canlı” sekmesindeki organizasyon panelini kullanın.</p>
        <div className="space-y-2">
          {subs.map((x, i) => (
            <div key={x.key + i} className={cls('rounded-lg border p-2', x.enabled === false ? 'border-slate-200 bg-slate-50 opacity-70' : 'border-slate-200 bg-white')}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-6 text-xs text-slate-400">{i + 1}</span>
                <input aria-label="Alt sektör adı" className={cls(inputCls, 'min-w-0 flex-1 py-1 font-medium')} value={x.name} onChange={(e) => updSub(i, (y) => { y.name = e.target.value; })} />
                <span className="font-mono text-xs text-slate-400">{x.key}</span>
                <label className="flex items-center gap-1 text-xs" title="Kendi katılımcısı yoksa bu alt sektörün oyunu seçilen alt sektör verir">temsil eden
                  <select aria-label="Temsil eden alt sektör" className="rounded border px-1 py-0.5 text-xs" value={x.represented_by || ''} onChange={(e) => updSub(i, (y) => { if (e.target.value) y.represented_by = e.target.value; else delete y.represented_by; })}>
                    <option value="">yok (kendi katılımcısı)</option>
                    {subs.filter((y) => y.key !== x.key && !y.represented_by).map((y) => <option key={y.key} value={y.key}>{y.name}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={x.enabled !== false} onChange={(e) => updSub(i, (y) => { if (e.target.checked) delete y.enabled; else y.enabled = false; })} /> etkin</label>
                <Btn small kind="light" disabled={i === 0} onClick={() => mutate((s) => { const l = ensure(s).subsectors[role]!; [l[i - 1], l[i]] = [l[i], l[i - 1]]; })}>↑</Btn>
                <Btn small kind="light" onClick={() => confirm('Alt sektör senaryodan silinsin mi? (Canlı oturumlardaki kayıtlar etkilenmez.)') && mutate((s) => { ensure(s).subsectors[role]!.splice(i, 1); })}>🗑</Btn>
              </div>
              <details className="mt-1 text-sm">
                <summary className="cursor-pointer text-xs text-brand-600">Açıklama ve profil</summary>
                <div className="mt-2 grid gap-2 md:grid-cols-2">
                  <Field label="Açıklama (alt sektör ekranında)"><textarea className={inputCls} value={x.description || ''} onChange={(e) => updSub(i, (y) => { y.description = e.target.value; })} /></Field>
                  <Field label="Sorunlar"><textarea className={inputCls} value={x.profile?.problems || ''} onChange={(e) => updSub(i, (y) => { y.profile = { ...(y.profile || {}), problems: e.target.value }; })} /></Field>
                  <Field label="Bağımlılıklar"><textarea className={inputCls} value={x.profile?.dependencies || ''} onChange={(e) => updSub(i, (y) => { y.profile = { ...(y.profile || {}), dependencies: e.target.value }; })} /></Field>
                  <Field label="Notlar"><textarea className={inputCls} value={x.profile?.notes || ''} onChange={(e) => updSub(i, (y) => { y.profile = { ...(y.profile || {}), notes: e.target.value }; })} /></Field>
                </div>
                {acts.length > 0 && (
                  <div className="mt-2"><div className="text-xs font-medium">Bağlı üretim faaliyetleri (kapasite, enerji/su ihtiyacı, maliyet ve çevre etkisi buradan gösterilir)</div>
                    <div className="mt-1 flex flex-wrap gap-2">{acts.map((a) => (
                      <label key={a.key} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!!x.profile?.activities?.includes(a.key)} onChange={(e) => updSub(i, (y) => {
                        const l = new Set(y.profile?.activities || []); if (e.target.checked) l.add(a.key); else l.delete(a.key); y.profile = { ...(y.profile || {}), activities: Array.from(l) };
                      })} />{a.label}</label>
                    ))}</div></div>
                )}
              </details>
            </div>
          ))}
          {subs.length === 0 && <p className="text-sm text-slate-500">Bu ana aktör için alt sektör tanımlı değil.</p>}
        </div>
        <div className="mt-2"><Btn small kind="ghost" onClick={() => { const n = prompt('Yeni alt sektörün adı:'); if (n?.trim()) mutate((s) => { const o = ensure(s); const l = (o.subsectors[role] ||= []); let k = slug(n); while (l.some((y) => y.key === k)) k += '_2'; l.push({ key: k, name: n.trim() }); }); }}>+ Alt sektör ekle</Btn></div>
      </Card>

      <Card title="Lider değerlendirmesi: ölçütler">
        <p className="mb-2 text-xs text-slate-500">Lider, sistem içindeki değerlendirme sorularıyla belirlenir. Her sorunun puanı bağlı olduğu ölçütün ağırlığıyla çarpılır. Önerilen ölçütler: temsil, müzakere, ortak yarar, çatışma yönetimi, koordinasyon, sorumluluk.</p>
        <div className="space-y-1">
          {(lead?.criteria || []).map((c, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input aria-label="Ölçüt anahtarı" className={cls(inputCls, 'w-32 py-1 font-mono text-xs')} value={c.key} onChange={(e) => mutate((s) => { ensureL(s).criteria[i].key = slug(e.target.value); })} />
              <input aria-label="Ölçüt adı" className={cls(inputCls, 'min-w-0 flex-1 py-1')} value={c.label} onChange={(e) => mutate((s) => { ensureL(s).criteria[i].label = e.target.value; })} />
              <input aria-label="Ağırlık" type="number" step="0.1" className={cls(inputCls, 'w-20 py-1')} value={c.weight} onChange={(e) => mutate((s) => { ensureL(s).criteria[i].weight = Number(e.target.value); })} />
              <Btn small kind="light" onClick={() => mutate((s) => { ensureL(s).criteria.splice(i, 1); })}>🗑</Btn>
            </div>
          ))}
        </div>
        <div className="mt-2"><Btn small kind="ghost" onClick={() => mutate((s) => { ensureL(s).criteria.push({ key: 'olcut_' + ((s.leadership!.criteria.length || 0) + 1), label: 'Yeni ölçüt', weight: 1 }); })}>+ Ölçüt ekle</Btn></div>
      </Card>

      <Card title="Lider değerlendirmesi: sorular">
        <div className="space-y-3">
          {(lead?.questions || []).map((q, i) => {
            const updQ = (fn: (x: LeaderQuestion) => void) => mutate((s) => fn(ensureL(s).questions[i]));
            return (
              <div key={i} className="rounded-lg border border-slate-200 bg-white p-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-400">{i + 1}</span>
                  <input aria-label="Soru" className={cls(inputCls, 'min-w-0 flex-1 py-1')} value={q.text} onChange={(e) => updQ((x) => { x.text = e.target.value; })} />
                  <select aria-label="Ölçüt" className={cls(inputCls, 'w-40 py-1')} value={q.criterion} onChange={(e) => updQ((x) => { x.criterion = e.target.value; })}>
                    <option value="">Ölçüt…</option>{(lead?.criteria || []).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                  <select aria-label="Soru türü" className={cls(inputCls, 'w-32 py-1')} value={q.type} onChange={(e) => updQ((x) => { x.type = e.target.value as any; if (x.type === 'coktan' && !x.choices) x.choices = [{ text: '', points: 0 }]; })}>
                    <option value="coktan">Çoktan seçmeli</option><option value="acik">Açık uçlu</option>
                  </select>
                  <Btn small kind="light" onClick={() => mutate((s) => { ensureL(s).questions.splice(i, 1); })}>🗑</Btn>
                </div>
                {q.type === 'coktan' ? (
                  <div className="mt-2 space-y-1 pl-6">
                    {(q.choices || []).map((c, j) => (
                      <div key={j} className="flex items-center gap-2">
                        <input aria-label="Seçenek metni" className={cls(inputCls, 'min-w-0 flex-1 py-1')} value={c.text} onChange={(e) => updQ((x) => { x.choices![j].text = e.target.value; })} />
                        <input aria-label="Puan" type="number" className={cls(inputCls, 'w-20 py-1')} value={c.points} onChange={(e) => updQ((x) => { x.choices![j].points = Number(e.target.value); x.max_points = Math.max(0, ...x.choices!.map((y) => y.points)); })} />
                        <Btn small kind="light" onClick={() => updQ((x) => { x.choices!.splice(j, 1); })}>✕</Btn>
                      </div>
                    ))}
                    <Btn small kind="ghost" onClick={() => updQ((x) => { x.choices = [...(x.choices || []), { text: '', points: 0 }]; })}>+ Yanıt seçeneği</Btn>
                  </div>
                ) : (
                  <div className="mt-2 flex items-center gap-2 pl-6 text-xs">En yüksek puan: <input type="number" className={cls(inputCls, 'w-20 py-1')} value={q.max_points} onChange={(e) => updQ((x) => { x.max_points = Number(e.target.value); })} /> (yönetici canlı panelde puanlar)</div>
                )}
              </div>
            );
          })}
        </div>
        <div className="mt-2"><Btn small kind="ghost" onClick={() => mutate((s) => { const L = ensureL(s); L.questions.push({ key: 'soru_' + (L.questions.length + 1) + '_' + Math.random().toString(36).slice(2, 5), text: '', criterion: L.criteria[0]?.key || '', type: 'coktan', choices: [{ text: '', points: 0 }], max_points: 0 }); })}>+ Soru ekle</Btn></div>
      </Card>
    </div>
  );
}

const IND_GROUPS: Record<string, string> = { nufus: 'Nüfus', ekonomi: 'Ekonomi', enerji: 'Enerji', su: 'Su', gida: 'Gıda ve tarım', cevre: 'Çevre' };

export function EconomyEditor({ sc, mutate }: { sc: Scenario; mutate: Mutate }) {
  const eco = sc.economy;
  const st = eco ? computeEconomy(eco, [], 0) : null;
  const updInd = (i: number, fn: (x: CountryIndicator) => void) => mutate((s) => fn(s.economy!.indicators[i]));
  if (!eco) return (
    <Card title="Kaynak ekonomisi">
      <Notice>Bu senaryoda kaynak ekonomisi tanımlı değil. Kurgu dosyasına <code>economy</code> bölümü ekleyerek ya da aşağıya JSON yapıştırarak tanımlayabilirsiniz.</Notice>
      <div className="mt-3"><JsonField label="Ekonomi (JSON)" rows={10} value={undefined} onChange={(v) => v && mutate((s) => { s.economy = v; })} /></div>
    </Card>
  );
  return (
    <div className="space-y-4">
      <Card title="Ülke göstergeleri" right={<span className="text-xs text-slate-500">Referans yılı: {eco.reference_year || '—'}</span>}>
        <p className="mb-2 text-xs text-slate-500">Kaynağı olmayan değerler “varsayım” olarak işaretlenmelidir; seyirci ekranında gerçek veri gibi gösterilmez. “Model” etiketli göstergeler simülasyonda hesaplanır, yazılan değer yalnızca başlangıç açıklamasıdır.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-slate-500"><th>Gösterge</th><th>Grup</th><th className="text-right">Değer</th><th>Birim</th><th>Kaynak</th><th>Yıl</th><th>Varsayım</th><th>Seyirciye açık</th></tr></thead>
            <tbody>{eco.indicators.map((x, i) => (
              <tr key={x.key} className="border-t align-top">
                <td className="py-1 pr-2"><div className="font-medium">{x.label}</div><div className="font-mono text-[10px] text-slate-400">{x.key}{COMPUTED[x.key] ? ' · model' : ''}</div></td>
                <td>{IND_GROUPS[x.group] || x.group}</td>
                <td className="text-right"><input aria-label={`${x.label} değeri`} type="number" className="w-24 rounded border px-1 text-right" value={x.value} onChange={(e) => updInd(i, (y) => { y.value = Number(e.target.value); })} />
                  {COMPUTED[x.key] && st && <div className="text-[10px] text-slate-400">model: {fmt(st.indicators.find((k) => k.key === x.key)?.value ?? 0)}</div>}</td>
                <td>{x.unit}</td>
                <td><input aria-label={`${x.label} kaynağı`} className="w-56 rounded border px-1" value={x.source || ''} onChange={(e) => updInd(i, (y) => { y.source = e.target.value || undefined; })} /></td>
                <td><input aria-label={`${x.label} yılı`} type="number" className="w-16 rounded border px-1" value={x.year ?? ''} onChange={(e) => updInd(i, (y) => { y.year = e.target.value ? Number(e.target.value) : undefined; })} /></td>
                <td className="text-center"><input type="checkbox" checked={!!x.assumption} onChange={(e) => updInd(i, (y) => { y.assumption = e.target.checked || undefined; })} /></td>
                <td className="text-center"><input type="checkbox" checked={x.public !== false} onChange={(e) => updInd(i, (y) => { if (e.target.checked) delete y.public; else y.public = false; })} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>

      {st && (
        <Card title="Başlangıç arz–talep dengesi (model)">
          <table className="w-full text-xs"><thead><tr className="text-left text-slate-500"><th>Kaynak</th><th className="text-right">Üretim</th><th className="text-right">İthalat</th><th className="text-right">Ara tüketim</th><th className="text-right">Nihai talep</th><th className="text-right">İhracat</th><th className="text-right">Denge</th></tr></thead>
            <tbody>{st.resources.map((r) => <tr key={r.key} className="border-t"><td>{r.label} ({r.unit})</td><td className="text-right">{fmt(r.production)}</td><td className="text-right">{fmt(r.imports)}</td><td className="text-right">{fmt(r.intermediate)}</td><td className="text-right">{fmt(r.final)}</td><td className="text-right">{fmt(r.exports)}</td><td className={cls('text-right', r.balance < -0.01 && 'text-rose-600')}>{fmt(r.balance)}</td></tr>)}</tbody></table>
          <p className="mt-1 text-xs text-slate-500">Başlangıçta açık görünen kaynak, senaryo verisinde arz–talep uyumsuzluğu olduğunu gösterir. Açıklar otomatik kapatılmaz.</p>
        </Card>
      )}

      <Card title="Üretim faaliyetleri" right={<Badge>{eco.activities.length}</Badge>}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-slate-500"><th>Faaliyet</th><th>Aktör</th><th className="text-right">Üretim</th><th className="text-right">Kapasite</th><th>Girdiler</th><th className="text-right">Su çekimi/tüketimi</th><th className="text-right">CO₂</th><th>Not</th></tr></thead>
            <tbody>{eco.activities.map((a) => (
              <tr key={a.key} className="border-t align-top">
                <td className="py-1"><div className="font-medium">{a.label}</div><div className="font-mono text-[10px] text-slate-400">{a.key}</div></td>
                <td>{a.role ? (sc.roles[a.role]?.name || ROLE_LABELS[a.role]) : '—'}</td>
                <td className="text-right">{fmt(a.output)} {eco.resources.find((r) => r.key === a.output_resource)?.unit}</td>
                <td className="text-right">{a.capacity !== undefined ? fmt(a.capacity) : '—'}</td>
                <td>{Object.entries(a.inputs || {}).map(([k, v]) => `${k}: ${fmt(v)}`).join(', ')}</td>
                <td className="text-right">{fmt(a.inputs?.su_ham ?? a.water_withdrawal ?? 0)} / {fmt(a.water_consumption ?? 0)}</td>
                <td className="text-right">{fmt(a.co2 ?? 0)}</td>
                <td className="max-w-[240px]">{a.assumption && <Badge color="amber">varsayım</Badge>} {a.note}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>

      <Card title="Ham ekonomi verisi (ileri düzey)">
        <p className="mb-2 text-xs text-slate-500">Kaynaklar, faaliyetler, nihai talep, ithalat/ihracat ve fiyatlar burada JSON olarak düzenlenebilir. Kaydetmeden önce Kontrol sekmesindeki hatalara bakın.</p>
        <JsonField key={JSON.stringify(eco).length} label="economy" rows={16} value={eco} onChange={(v) => v && typeof v === 'object' && mutate((s) => { s.economy = v; })} />
      </Card>
    </div>
  );
}
