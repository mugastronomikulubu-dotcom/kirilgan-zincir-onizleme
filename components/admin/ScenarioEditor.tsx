'use client';
import { Icon } from '../kimlik';
import { yeniAsamaYeri } from '@/lib/asamalar';
import { useState } from 'react';
import { ROLES, ROLE_LABELS, type Role, type Scenario, type Stage, type Option, type Condition } from '@/lib/types';
import { newOption } from '@/lib/scenario';
import { Badge, Btn, Card, Field, cls, inputCls } from '../ui';

export type Mutate = (fn: (s: Scenario) => void) => void;

const ta = cls(inputCls, 'min-h-[70px]');

/** JSON alanı: geçerli JSON yazılınca kaydedilir; hatalıysa uyarı gösterilir ve değer değişmez. */
export function JsonField({ label, value, onChange, hint, rows = 5 }: { label: string; value: any; onChange: (v: any) => void; hint?: string; rows?: number }) {
  const [txt, setTxt] = useState(() => (value === undefined ? '' : JSON.stringify(value, null, 1)));
  const [bad, setBad] = useState('');
  return (
    <Field label={label} hint={hint}>
      <textarea aria-label={label} rows={rows} className={cls(inputCls, 'font-mono text-xs', bad && 'border-rose-400')} value={txt}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={() => { if (!txt.trim()) { setBad(''); onChange(undefined); return; } try { onChange(JSON.parse(txt)); setBad(''); } catch (e: any) { setBad('Geçersiz JSON: ' + e.message); } }} />
      {bad && <p className="mt-1 text-xs text-rose-600">{bad}</p>}
    </Field>
  );
}

const ECON_HINT = 'Örnek: [{"op":"capacity","activity":"gunes","delta":6,"cost":40,"delay":2}, {"op":"import","resource":"dogalgaz","amount":3,"duration":1}]. İşlemler: capacity, level, efficiency, import, export, demand, storage, indicator, new_activity. delay: kaç dönem sonra başlar; duration: kaç dönem sürer.';

export function NumMapEditor({ value, keys, onChange }: { value?: Record<string, number>; keys: { key: string; label: string }[]; onChange: (v: Record<string, number>) => void }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 md:grid-cols-3">
      {keys.map((k) => {
        const v = value?.[k.key] ?? 0;
        return (
          <label key={k.key} className="flex items-center justify-between gap-1 rounded bg-slate-50 px-2 py-1 text-xs">
            <span className="truncate" title={k.label}>{k.label}</span>
            <input type="number" step="1" value={v} className={cls('w-16 rounded border px-1 py-0.5 text-right', v > 0 ? 'border-emerald-300 text-emerald-700' : v < 0 ? 'border-rose-300 text-rose-700' : 'border-slate-200')}
              onChange={(e) => { const n = Number(e.target.value); const o = { ...(value || {}) }; if (n) o[k.key] = n; else delete o[k.key]; onChange(o); }} />
          </label>
        );
      })}
    </div>
  );
}

function CondEditor({ sc, before, value, onChange, label }: { sc: Scenario; before: number; value: Condition | null; onChange: (v: Condition | null) => void; label: string }) {
  const prev = sc.stages.slice(0, before).filter((x) => Object.keys(x.decisions || {}).length);
  const ps = value && sc.stages.find((x) => x.key === value.stage_key);
  const opts = (value && ps?.decisions?.[value.role]?.options) || [];
  return (
    <div className="rounded-lg border border-accent-200 bg-accent-50 p-3">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" disabled={!prev.length} checked={!!value} onChange={(e) => onChange(e.target.checked && prev.length ? { stage_key: prev[0].key, role: 'uretici', option_key: '' } : null)} /> {label}
      </label>
      {!prev.length && <p className="mt-1 text-xs text-slate-500">Önceki aşamalarda karar olmadığı için kullanılamaz.</p>}
      {value && (
        <div className="mt-2 grid gap-2 md:grid-cols-3">
          <select className={inputCls} value={value.stage_key} onChange={(e) => onChange({ ...value, stage_key: e.target.value, option_key: '' })}>{prev.map((p) => <option key={p.key} value={p.key}>{p.title}</option>)}</select>
          <select className={inputCls} value={value.role} onChange={(e) => onChange({ ...value, role: e.target.value as Role, option_key: '' })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
          <select className={inputCls} value={value.option_key} onChange={(e) => onChange({ ...value, option_key: e.target.value })}><option value="">Seçenek…</option>{opts.map((o) => <option key={o.key} value={o.key}>{o.title}</option>)}</select>
        </div>
      )}
    </div>
  );
}

function OptionEditor({ sc, st, role, o, idx, mutate }: { sc: Scenario; st: Stage; role: Role; o: Option; idx: number; mutate: Mutate }) {
  const [open, setOpen] = useState(false);
  const si = sc.stages.findIndex((x) => x.key === st.key);
  const upd = (fn: (op: Option) => void) => mutate((s) => fn(s.stages[si].decisions![role]!.options[idx]));
  const siblings = st.decisions![role]!.options.filter((x) => x.key !== o.key);
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center gap-2 p-2">
        <span className="text-xs text-slate-400">{idx + 1}</span>
        <input className={cls(inputCls, 'py-1 font-medium')} value={o.title} onChange={(e) => upd((x) => { x.title = e.target.value; })} />
        {o.approval && <Badge color="amber">Onay: {o.approval.required_roles.map((r) => ROLE_LABELS[r]).join(', ')}</Badge>}
        {o.default && <Badge>Varsayılan</Badge>}
        {o.available_when && <Badge color="blue">Koşullu</Badge>}
        <Btn small kind="light" onClick={() => setOpen(!open)}>{open ? 'Kapat' : 'Düzenle'}</Btn>
        <Btn small kind="light" disabled={idx === 0} onClick={() => mutate((s) => { const l = s.stages[si].decisions![role]!.options; [l[idx - 1], l[idx]] = [l[idx], l[idx - 1]]; })}>↑</Btn>
        <Btn small kind="light" disabled={idx === st.decisions![role]!.options.length - 1} title="Aşağı taşı" onClick={() => mutate((s) => { const l = s.stages[si].decisions![role]!.options; [l[idx + 1], l[idx]] = [l[idx], l[idx + 1]]; })}>↓</Btn>
        <Btn small kind="light" onClick={() => { if (confirm('Seçenek silinsin mi?')) mutate((s) => { s.stages[si].decisions![role]!.options.splice(idx, 1); }); }}>🗑</Btn>
      </div>
      {open && (
        <div className="space-y-3 border-t p-3">
          <Field label="Açıklama (katılımcı görür)"><textarea className={ta} value={o.description || ''} onChange={(e) => upd((x) => { x.description = e.target.value; })} /></Field>
          <p className="text-xs text-slate-500">Aşağıdaki “katılımcı görür” alanları karar ekranında “Ayrıntıları oku” bölümünde gösterilir. Hangi seçeneğin doğru olduğunu söylemeyin; gerekçe, maliyet ve riskleri dengeli yazın.</p>
          <div className="grid gap-3 md:grid-cols-2">
            {([
              ['rationale', 'Amaç ve korunan çıkar (katılımcı görür)'],
              ['implementation', 'Nasıl ve hangi koşullarda uygulanır (katılımcı görür)'],
              ['advantages', 'Avantajlar (katılımcı görür)'],
              ['risks', 'Maliyetler, riskler, olumsuzluklar (katılımcı görür)'],
              ['requirements', 'Gereken kaynak, destek, iş birliği (katılımcı görür)'],
              ['short_term', 'Olası kısa vadeli sonuç (katılımcı görür)'],
              ['long_term', 'Olası uzun vadeli sonuç (katılımcı görür)'],
              ['effects_on_others', 'Diğer gruplara etkisi (katılımcı görür)'],
              ['stability_note', 'Ülke istikrarına etkisi (yalnızca yönetici)'],
            ] as const).map(([f, label]) => (
              <Field key={f} label={label}><textarea className={ta} value={(o as any)[f] || ''} onChange={(e) => upd((x) => { (x as any)[f] = e.target.value; })} /></Field>
            ))}
          </div>
          <CondEditor sc={sc} before={si} value={o.available_when || null} label="Bu seçenek yalnızca önceki bir kararla açılsın" onChange={(v) => upd((x) => { x.available_when = v; })} />
          <div className="rounded-lg border border-sky-200 bg-sky-50 p-3">
            <div className="mb-2 text-sm font-medium">Seçenek ayrıntıları (alt sektör ve lider ekranlarında gösterilir)</div>
            <div className="grid gap-2 md:grid-cols-2">
              <Field label="Ekonomik maliyet (milyar TL, simülasyon birimi)"><input type="number" className={inputCls} value={o.details?.cost ?? ''} onChange={(e) => upd((x) => { x.details = { ...(x.details || {}), cost: e.target.value === '' ? undefined : Number(e.target.value) }; })} /></Field>
              <Field label="Uygulama süresi (dönem)"><input type="number" min={0} className={inputCls} value={o.details?.duration_periods ?? ''} onChange={(e) => upd((x) => { x.details = { ...(x.details || {}), duration_periods: e.target.value === '' ? undefined : Number(e.target.value) }; })} /></Field>
              {([['resource_need', 'Kaynak ihtiyacı'], ['capacity_effect', 'Üretim kapasitesine etkisi'], ['energy_water', 'Enerji ve su ihtiyacı'], ['environment', 'Çevresel etkisi'], ['uncertainty', 'Riskler ve belirsizlikler']] as const).map(([f, l]) => (
                <Field key={f} label={l}><textarea className={ta} value={(o.details as any)?.[f] || ''} onChange={(e) => upd((x) => { x.details = { ...(x.details || {}), [f]: e.target.value }; })} /></Field>
              ))}
            </div>
            {sc.economy && <div className="mt-2"><JsonField key={o.key + ':econ'} label="Kaynak ekonomisine etkiler (JSON)" hint={ECON_HINT} value={o.econ} onChange={(v) => upd((x) => { x.econ = Array.isArray(v) ? v : undefined; })} /></div>}
          </div>
          <div><div className="mb-1 text-sm font-medium">Ülke göstergelerine etki</div><NumMapEditor value={o.country_effects} keys={sc.scoring.indicators} onChange={(v) => upd((x) => { x.country_effects = v; })} /></div>
          <div><div className="mb-1 text-sm font-medium">Grup katkı puanı ({ROLE_LABELS[role]})</div><NumMapEditor value={o.group_scores} keys={sc.scoring.criteria} onChange={(v) => upd((x) => { x.group_scores = v; })} /></div>
          {o.scoring_note && <p className="text-xs text-slate-500">Puanlama notu: {o.scoring_note}</p>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!o.default} onChange={(e) => upd((x) => { x.default = e.target.checked; })} /> Süre dolarsa uygulanacak varsayılan seçenek</label>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={!!o.approval} onChange={(e) => upd((x) => { x.approval = e.target.checked ? { required_roles: [], request_text: '', on_reject: { type: 'no_effect' } } : null; })} />
              Bu karar başka grupların onayını gerektirir
            </label>
            {o.approval && (
              <div className="mt-2 space-y-2">
                <div className="flex flex-wrap gap-2">
                  {ROLES.filter((r) => r !== role).map((r) => (
                    <label key={r} className="flex items-center gap-1 text-sm">
                      <input type="checkbox" checked={o.approval!.required_roles.includes(r)} onChange={(e) => upd((x) => {
                        const l = new Set(x.approval!.required_roles); if (e.target.checked) l.add(r); else l.delete(r); x.approval!.required_roles = Array.from(l);
                      })} /> {sc.roles[r]?.name || ROLE_LABELS[r]}
                    </label>
                  ))}
                </div>
                <Field label="Onay talebi metni"><input className={inputCls} value={o.approval.request_text || ''} placeholder={`${ROLE_LABELS[role]} grubu ... talep ediyor. Bu kararı onaylıyor musunuz?`} onChange={(e) => upd((x) => { x.approval!.request_text = e.target.value; })} /></Field>
                <div className="grid gap-2 md:grid-cols-3">
                  <Field label="Onay süresi (dk)"><input type="number" min={1} className={inputCls} value={o.approval.duration_sec ? o.approval.duration_sec / 60 : ''} placeholder={String(sc.settings.approval_duration_sec / 60)} onChange={(e) => upd((x) => { x.approval!.duration_sec = e.target.value ? Number(e.target.value) * 60 : undefined; })} /></Field>
                  <Field label="Reddedilirse">
                    <select className={inputCls} value={o.approval.on_reject?.type || 'no_effect'} onChange={(e) => upd((x) => { x.approval!.on_reject = { ...(x.approval!.on_reject || {}), type: e.target.value as any }; })}>
                      <option value="no_effect">Karar uygulanmaz (aşağıdaki etki)</option>
                      <option value="fallback">Alternatif seçenek uygulanır</option>
                      <option value="revote">Grup yeniden karar verir</option>
                    </select>
                  </Field>
                  {o.approval.on_reject?.type === 'fallback' && (
                    <Field label="Alternatif seçenek">
                      <select className={inputCls} value={o.approval.on_reject.option_key || ''} onChange={(e) => upd((x) => { x.approval!.on_reject!.option_key = e.target.value; })}>
                        <option value="">Seçin…</option>
                        {siblings.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
                      </select>
                    </Field>
                  )}
                </div>
                {o.approval.on_reject?.type === 'no_effect' && (
                  <div><div className="mb-1 text-xs font-medium">Ret durumunda ülke etkisi</div><NumMapEditor value={o.approval.on_reject.country_effects} keys={sc.scoring.indicators} onChange={(v) => upd((x) => { x.approval!.on_reject!.country_effects = v; })} />
                    <div className="mb-1 mt-2 text-xs font-medium">Ret durumunda talep eden grubun puanı</div><NumMapEditor value={o.approval.on_reject.group_scores} keys={sc.scoring.criteria} onChange={(v) => upd((x) => { x.approval!.on_reject!.group_scores = v; })} /></div>
                )}
                <div className="grid gap-2 md:grid-cols-2">
                  <div><div className="mb-1 text-xs font-medium">Onaylayan grubun puanı (onaylarsa)</div><NumMapEditor value={o.approval.approver_scores?.approve} keys={sc.scoring.criteria} onChange={(v) => upd((x) => { x.approval!.approver_scores = { ...(x.approval!.approver_scores || {}), approve: v }; })} /></div>
                  <div><div className="mb-1 text-xs font-medium">Onaylayan grubun puanı (reddederse)</div><NumMapEditor value={o.approval.approver_scores?.reject} keys={sc.scoring.criteria} onChange={(v) => upd((x) => { x.approval!.approver_scores = { ...(x.approval!.approver_scores || {}), reject: v }; })} /></div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function StageEditor({ sc, si, mutate }: { sc: Scenario; si: number; mutate: Mutate }) {
  const st = sc.stages[si];
  const upd = (fn: (s: Stage) => void) => mutate((s) => fn(s.stages[si]));
  const prevStages = sc.stages.slice(0, si);
  return (
    <div className="space-y-4">
      <Card title={`Aşama ${si + 1}`} right={<span className="font-mono text-xs text-slate-400">{st.key}</span>}>
        <div className="grid gap-3 md:grid-cols-3">
          <div className="md:col-span-2"><Field label="Başlık"><input className={inputCls} value={st.title} onChange={(e) => upd((x) => { x.title = e.target.value; })} /></Field></div>
          <Field label="Tür">
            <select className={inputCls} value={st.type || 'decision'} onChange={(e) => upd((x) => { x.type = e.target.value as any; })}>
              <option value="decision">Karar aşaması</option><option value="info">Bilgi / gelişme</option><option value="intro">Başlangıç</option><option value="final">Final</option>
            </select>
          </Field>
        </div>
        <div className="mt-3"><Field label="Ortak kriz açıklaması (herkes görür)"><textarea className={cls(ta, 'min-h-[120px]')} value={st.public_text || ''} onChange={(e) => upd((x) => { x.public_text = e.target.value; })} /></Field></div>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Field label="Karar süresi (dk)" hint={`Boş bırakılırsa ${sc.settings.default_duration_sec / 60} dk`}><input type="number" min={1} className={inputCls} value={st.duration_sec ? st.duration_sec / 60 : ''} onChange={(e) => upd((x) => { x.duration_sec = e.target.value ? Number(e.target.value) * 60 : undefined; })} /></Field>
          <div className="md:col-span-2"><Field label="Yönetici notu (yalnızca siz görürsünüz)"><textarea className={ta} value={st.admin_notes || ''} onChange={(e) => upd((x) => { x.admin_notes = e.target.value; })} /></Field></div>
        </div>
        {sc.economy && <div className="mt-3"><JsonField key={st.key + ':econ'} label="Kriz etkileri: aşama açıldığında kaynak ekonomisine uygulanır (JSON)" hint={ECON_HINT} value={st.econ_effects} onChange={(v) => upd((x) => { x.econ_effects = Array.isArray(v) ? v : undefined; })} /></div>}
      </Card>

      <Card title="Role özel bilgiler (yalnızca ilgili grup görür)">
        <div className="grid gap-3 md:grid-cols-2">
          {ROLES.map((r) => (
            <Field key={r} label={sc.roles[r]?.name || ROLE_LABELS[r]}><textarea className={ta} value={st.private_info?.[r] || ''} onChange={(e) => upd((x) => { x.private_info = { ...(x.private_info || {}) }; if (e.target.value) x.private_info[r] = e.target.value; else delete x.private_info[r]; })} /></Field>
          ))}
        </div>
      </Card>

      <Card title="Karar ekranları">
        <div className="mb-3 flex flex-wrap gap-2">
          {ROLES.map((r) => {
            const on = !!st.decisions?.[r];
            return (
              <label key={r} className={cls('flex items-center gap-1 rounded-full border px-3 py-1 text-sm', on ? 'border-brand-500 bg-brand-50' : 'border-slate-200')}>
                <input type="checkbox" checked={on} onChange={(e) => {
                  if (!e.target.checked && !confirm(`${ROLE_LABELS[r]} kararı ve seçenekleri silinsin mi?`)) return;
                  upd((x) => {
                    x.decisions = { ...(x.decisions || {}) };
                    if (e.target.checked) x.decisions[r] = { prompt: '', options: [1, 2, 3, 4].map((n) => newOption(x.key, r, n)) };
                    else delete x.decisions[r];
                  });
                }} /> {sc.roles[r]?.name || ROLE_LABELS[r]}
              </label>
            );
          })}
        </div>
        <div className="space-y-4">
          {ROLES.filter((r) => st.decisions?.[r]).map((r) => (
            <div key={r} className="rounded-xl bg-slate-50 p-3">
              <div className="mb-2 font-semibold">{sc.roles[r]?.name || ROLE_LABELS[r]}</div>
              <Field label="Karar sorusu"><input className={inputCls} value={st.decisions![r]!.prompt || ''} onChange={(e) => upd((x) => { x.decisions![r]!.prompt = e.target.value; })} /></Field>
              <details className="mt-2 rounded-lg border border-slate-200 bg-white p-2 text-sm">
                <summary className="cursor-pointer font-medium">Karar yönetişimi: etkilenen, görüşü alınan aktörler ve karar biçimi</summary>
                <div className="mt-2 space-y-2">
                  {(['affected', 'consulted'] as const).map((f) => (
                    <div key={f} className="flex flex-wrap items-center gap-2"><span className="w-32 text-xs">{f === 'affected' ? 'Etkilenen' : 'Görüşü alınacak'}</span>
                      {ROLES.filter((x) => x !== r).map((x) => (
                        <label key={x} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!!st.decisions![r]!.governance?.[f]?.includes(x)} onChange={(e) => upd((y) => {
                          const g = { ...(y.decisions![r]!.governance || {}) }; const l = new Set(g[f] || []); if (e.target.checked) l.add(x); else l.delete(x); g[f] = Array.from(l); y.decisions![r]!.governance = g;
                        })} /> {sc.roles[x]?.name || ROLE_LABELS[x]}</label>
                      ))}
                    </div>
                  ))}
                  <div className="grid gap-2 md:grid-cols-2">
                    <Field label="Karar biçimi"><select className={inputCls} value={st.decisions![r]!.governance?.mode || ''} onChange={(e) => upd((y) => { y.decisions![r]!.governance = { ...(y.decisions![r]!.governance || {}), mode: (e.target.value || undefined) as any }; })}>
                      <option value="">Belirtilmedi</option><option value="tek">Grup kendi karar verir</option><option value="onayli">Seçeneğe göre onay gerekir</option><option value="uzlasi">Etkilenen tüm aktörlerin uzlaşısı</option></select></Field>
                    <Field label="Yetki ve süreç notu"><input className={inputCls} value={st.decisions![r]!.governance?.note || ''} onChange={(e) => upd((y) => { y.decisions![r]!.governance = { ...(y.decisions![r]!.governance || {}), note: e.target.value }; })} /></Field>
                  </div>
                  <p className="text-xs text-slate-500">Her karar beş aktörün hepsini gerektirmez. “Uzlaşı” seçilirse etkilenen her aktör, seçeneğin onay listesinde yer almalıdır (Kontrol sekmesi uyarır).</p>
                </div>
              </details>
              <p className="mt-2 text-xs text-slate-500">Seçenek sayısı sınırsızdır; gerçekten farklı yollar sunan 4–6 seçenek önerilir.</p>
              <div className="mt-2 space-y-2">
                {st.decisions![r]!.options.map((o, i) => <OptionEditor key={o.key} sc={sc} st={st} role={r} o={o} idx={i} mutate={mutate} />)}
              </div>
              <div className="mt-2"><Btn small kind="ghost" onClick={() => upd((x) => { x.decisions![r]!.options.push(newOption(x.key, r, x.decisions![r]!.options.length + 1)); })}>+ Seçenek ekle</Btn></div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Önceki kararlara bağlı gelişmeler" right={<Btn small kind="ghost" disabled={!prevStages.length} onClick={() => upd((x) => { x.conditional_texts = [...(x.conditional_texts || []), { when: { stage_key: prevStages[0].key, role: 'uretici', option_key: '' }, text: '' }]; })}>+ Gelişme ekle</Btn>}>
        {!st.conditional_texts?.length && <p className="text-sm text-slate-500">Bu aşamanın başında, önceki aşamalarda seçilen kararlara göre gösterilecek ek metin yok.</p>}
        <div className="space-y-2">
          {st.conditional_texts?.map((c, i) => {
            const ps = sc.stages.find((x) => x.key === c.when.stage_key);
            const opts = ps?.decisions?.[c.when.role]?.options || [];
            return (
              <div key={i} className="space-y-2 rounded-lg bg-slate-50 p-2">
                <div className="grid gap-2 md:grid-cols-3">
                  <select className={inputCls} value={c.when.stage_key} onChange={(e) => upd((x) => { x.conditional_texts![i].when.stage_key = e.target.value; })}>{prevStages.map((p) => <option key={p.key} value={p.key}>{p.title}</option>)}</select>
                  <select className={inputCls} value={c.when.role} onChange={(e) => upd((x) => { x.conditional_texts![i].when.role = e.target.value as Role; })}>{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
                  <select className={inputCls} value={c.when.option_key} onChange={(e) => upd((x) => { x.conditional_texts![i].when.option_key = e.target.value; })}><option value="">Seçenek…</option>{opts.map((o) => <option key={o.key} value={o.key}>{o.title}</option>)}</select>
                </div>
                <div className="flex gap-1"><textarea className={cls(inputCls, 'min-h-[56px]')} placeholder="Gösterilecek gelişme" value={c.text} onChange={(e) => upd((x) => { x.conditional_texts![i].text = e.target.value; })} /><Btn small kind="light" onClick={() => upd((x) => { x.conditional_texts!.splice(i, 1); })}>🗑</Btn></div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium">Kimler görür:</span>
                  <span className="text-slate-500">{c.audience?.length ? 'yalnızca seçili gruplar (gizli)' : 'herkes (ortak ekranda da)'}</span>
                  {ROLES.map((r) => (
                    <label key={r} className="flex items-center gap-1"><input type="checkbox" checked={!!c.audience?.includes(r)} onChange={(e) => upd((x) => {
                      const set = new Set(x.conditional_texts![i].audience || []); if (e.target.checked) set.add(r); else set.delete(r);
                      const a = ROLES.filter((y) => set.has(y)); if (a.length) x.conditional_texts![i].audience = a; else delete x.conditional_texts![i].audience;
                    })} /> {ROLE_LABELS[r]}</label>
                  ))}
                </div>
                <div><div className="mb-1 text-xs font-medium">Koşul gerçekleşirse aşama açılırken ülke göstergelerine etki (bir kez)</div>
                  <NumMapEditor value={c.effects} keys={sc.scoring.indicators} onChange={(v) => upd((x) => { if (Object.keys(v).length) x.conditional_texts![i].effects = v; else delete x.conditional_texts![i].effects; })} /></div>
                {sc.economy && <JsonField key={st.key + ':ct' + i} rows={3} label="Bu gelişmenin kaynak ekonomisine etkisi (JSON)" hint={ECON_HINT} value={c.econ} onChange={(v) => upd((x) => { if (Array.isArray(v) && v.length) x.conditional_texts![i].econ = v; else delete x.conditional_texts![i].econ; })} />}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

export function FlowEditor({ sc, mutate, sel, setSel }: { sc: Scenario; mutate: Mutate; sel: number; setSel: (n: number) => void }) {
  const addStage = () => {
    let n = sc.stages.length + 1; while (sc.stages.some((x) => x.key === `s${n}`)) n++;
    const key = `s${n}`;
    // Kurgu sonuç bölümüyle bitiyorsa yeni aşama onun önüne girer; sonuç hep en sonda kalır.
    const yer = yeniAsamaYeri(sc.stages);
    mutate((s) => { s.stages.splice(yer, 0, { key, title: 'Yeni aşama', type: 'decision', public_text: '', private_info: {}, decisions: {}, conditional_texts: [] }); });
    setSel(yer);
  };
  return (
    <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 xl:grid-cols-[340px_minmax(0,1fr)]">
      <div className="space-y-2">
        <Card title="Senaryo akışı">
          <ol className="space-y-1">
            {sc.stages.map((st, i) => (
              <li key={st.key} className={cls('flex items-center gap-1 rounded-xl px-2 py-1 text-sm', sel === i ? 'bg-brand-50 ring-1 ring-inset ring-brand-200' : 'hover:bg-slate-50')}>
                <button type="button" aria-current={sel === i ? 'true' : undefined} className="min-h-[40px] min-w-0 flex-1 text-left leading-snug" onClick={() => setSel(i)}><span className="line-clamp-2"><span className="tabular-nums text-muted">{i + 1}.</span> {st.title || '(başlıksız)'}</span></button>
                <span className="w-5 text-center text-xs tabular-nums text-muted" title="Bu aşamada karar veren grup sayısı">{Object.keys(st.decisions || {}).length || ''}</span>
                {([['↑', 'Yukarı taşı', i === 0, () => { mutate((s) => { [s.stages[i - 1], s.stages[i]] = [s.stages[i], s.stages[i - 1]]; }); setSel(i - 1); }],
                  ['↓', 'Aşağı taşı', i === sc.stages.length - 1, () => { mutate((s) => { [s.stages[i + 1], s.stages[i]] = [s.stages[i], s.stages[i + 1]]; }); setSel(i + 1); }]] as [string, string, boolean, () => void][])
                  .map(([g, t, kapali, f]) => <button key={t} type="button" aria-label={`${st.title}: ${t}`} title={t} disabled={kapali} onClick={f} className="flex h-8 w-7 flex-none items-center justify-center rounded-lg text-slate-600 hover:bg-white hover:text-ink disabled:opacity-25">{g}</button>)}
                <button type="button" aria-label={`${st.title}: Sil`} title="Sil" className="flex h-8 w-7 flex-none items-center justify-center rounded-lg text-slate-500 hover:bg-coral-50 hover:text-coral-700" onClick={() => { if (confirm(`"${st.title}" aşaması silinsin mi?`)) { mutate((s) => { s.stages.splice(i, 1); }); setSel(Math.max(0, i - 1)); } }}><Icon name="carpi" className="h-4 w-4" /></button>
              </li>
            ))}
          </ol>
          <div className="mt-2"><Btn small kind="ghost" onClick={addStage}>+ Aşama ekle</Btn></div>
          <p className="mt-2 text-xs text-muted">Aşama sayısı serbesttir. Başlığın yanındaki sayı, o aşamada karar veren grup sayısıdır. Yürüyen oturuma eklemek için kaydedip onaylayın, ardından “İlerleyiş ve aşamalar” ekranından aktarın.</p>
        </Card>
      </div>
      <div>{sc.stages[sel] ? <StageEditor key={sc.stages[sel].key} sc={sc} si={sel} mutate={mutate} /> : <Card><p className="text-slate-500">Aşama yok. Kurgu yükleyin veya aşama ekleyin.</p></Card>}</div>
    </div>
  );
}

export function GeneralEditor({ sc, mutate }: { sc: Scenario; mutate: Mutate }) {
  return (
    <div className="space-y-4">
      <Card title="Başlangıç ekranı">
        <div className="space-y-3">
          <Field label="Simülasyonun amacı (yönetici)"><textarea className={ta} value={sc.purpose || ''} onChange={(e) => mutate((s) => { s.purpose = e.target.value; })} /></Field>
          <Field label="Giriş metni (katılımcılar başlangıçta görür)"><textarea className={cls(ta, 'min-h-[120px]')} value={sc.intro || ''} onChange={(e) => mutate((s) => { s.intro = e.target.value; })} /></Field>
        </div>
      </Card>
      <Card title="Roller ve sorumluluklar">
        <div className="grid gap-3 md:grid-cols-2">
          {ROLES.map((r) => (
            <div key={r} className="space-y-1 rounded-lg bg-slate-50 p-3">
              <Field label="Görünen ad"><input className={inputCls} value={sc.roles[r]?.name || ''} placeholder={ROLE_LABELS[r]} onChange={(e) => mutate((s) => { s.roles[r] = { ...(s.roles[r] || { name: '' }), name: e.target.value }; })} /></Field>
              <Field label="Sorumluluklar"><textarea className={ta} value={sc.roles[r]?.responsibilities || ''} onChange={(e) => mutate((s) => { s.roles[r] = { ...(s.roles[r] || { name: ROLE_LABELS[r] }), responsibilities: e.target.value }; })} /></Field>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function ScoringEditor({ sc, mutate }: { sc: Scenario; mutate: Mutate }) {
  return (
    <div className="space-y-4">
      <Card title="A. Ülke gıda sistemi istikrar puanı" right={<span className="text-xs text-slate-500">İstikrar = göstergelerin ağırlıklı ortalaması (0–100)</span>}>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500"><th>Anahtar</th><th>Gösterge</th><th>Başlangıç</th><th>Ağırlık</th><th /></tr></thead>
          <tbody>
            {sc.scoring.indicators.map((it, i) => (
              <tr key={i}>
                <td className="pr-2 font-mono text-xs">{it.key}</td>
                <td className="pr-2"><input className={cls(inputCls, 'py-1')} value={it.label} onChange={(e) => mutate((s) => { s.scoring.indicators[i].label = e.target.value; })} /></td>
                <td className="w-24 pr-2"><input type="number" min={0} max={100} className={cls(inputCls, 'py-1')} value={it.initial} onChange={(e) => mutate((s) => { s.scoring.indicators[i].initial = Number(e.target.value); })} /></td>
                <td className="w-24 pr-2"><input type="number" step="0.1" min={0} className={cls(inputCls, 'py-1')} value={it.weight} onChange={(e) => mutate((s) => { s.scoring.indicators[i].weight = Number(e.target.value); })} /></td>
                <td><button className="text-slate-400 hover:text-rose-600" onClick={() => confirm('Gösterge silinsin mi?') && mutate((s) => { s.scoring.indicators.splice(i, 1); })}>🗑</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2"><Btn small kind="ghost" onClick={() => { const k = prompt('Yeni gösterge anahtarı (küçük harf, boşluksuz):'); if (k) mutate((s) => { s.scoring.indicators.push({ key: k.trim(), label: k.trim(), initial: 70, weight: 1 }); }); }}>+ Gösterge</Btn></div>
      </Card>
      <Card title="B. Grup katkı puanı ölçütleri" right={<span className="text-xs text-slate-500">Grup puanı = Σ (ölçüt puanı × ağırlık); istikrardan bağımsızdır</span>}>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-slate-500"><th>Anahtar</th><th>Ölçüt</th><th>Ağırlık</th><th /></tr></thead>
          <tbody>
            {sc.scoring.criteria.map((c, i) => (
              <tr key={i}>
                <td className="pr-2 font-mono text-xs">{c.key}</td>
                <td className="pr-2"><input className={cls(inputCls, 'py-1')} value={c.label} onChange={(e) => mutate((s) => { s.scoring.criteria[i].label = e.target.value; })} /></td>
                <td className="w-24 pr-2"><input type="number" step="0.1" min={0} className={cls(inputCls, 'py-1')} value={c.weight} onChange={(e) => mutate((s) => { s.scoring.criteria[i].weight = Number(e.target.value); })} /></td>
                <td><button className="text-slate-400 hover:text-rose-600" onClick={() => confirm('Ölçüt silinsin mi?') && mutate((s) => { s.scoring.criteria.splice(i, 1); })}>🗑</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2"><Btn small kind="ghost" onClick={() => { const k = prompt('Yeni ölçüt anahtarı:'); if (k) mutate((s) => { s.scoring.criteria.push({ key: k.trim(), label: k.trim(), weight: 1 }); }); }}>+ Ölçüt</Btn></div>
      </Card>
      <Card title="Süreler ve süre aşımı davranışı">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Varsayılan karar süresi (dk)"><input type="number" min={1} className={inputCls} value={sc.settings.default_duration_sec / 60} onChange={(e) => mutate((s) => { s.settings.default_duration_sec = Math.max(1, Number(e.target.value)) * 60; })} /></Field>
          <Field label="Varsayılan onay süresi (dk)"><input type="number" min={1} className={inputCls} value={sc.settings.approval_duration_sec / 60} onChange={(e) => mutate((s) => { s.settings.approval_duration_sec = Math.max(1, Number(e.target.value)) * 60; })} /></Field>
          <Field label="Karar süresi dolduğunda (aşama kapatılınca)">
            <select className={inputCls} value={sc.settings.timeout_behavior} onChange={(e) => mutate((s) => { s.settings.timeout_behavior = e.target.value as any; })}>
              <option value="none">Karar vermeyen grup için işlem yapılmaz</option>
              <option value="default_option">Varsayılan seçenek uygulanır</option>
            </select>
          </Field>
          <Field label="Onay süresi dolduğunda">
            <select className={inputCls} value={sc.settings.approval_timeout_behavior} onChange={(e) => mutate((s) => { s.settings.approval_timeout_behavior = e.target.value as any; })}>
              <option value="reject">Reddedilmiş sayılır</option>
              <option value="approve">Onaylanmış sayılır</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" checked={!!sc.settings.auto_close_on_timeout} onChange={(e) => mutate((s) => { s.settings.auto_close_on_timeout = e.target.checked; })} /> Süre dolunca aşamayı otomatik kapat (kapalıysa yalnızca size bildirim gelir)</label>
        </div>
      </Card>
    </div>
  );
}
