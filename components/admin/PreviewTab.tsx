'use client';
import { useState } from 'react';
import ParticipantView from '../ParticipantView';
import FeedbackForm from '../FeedbackForm';
import PublicDisplay from '../PublicDisplay';
import { ROLES, ROLE_LABELS, roleName, type Role, type Scenario } from '@/lib/types';
import { Badge, Card, cls } from '../ui';

function mockState(sc: Scenario, si: number, role: Role, withRequest: boolean, sim: string) {
  const st = sc.stages[si];
  const dec = st?.decisions?.[role];
  const ind = sc.scoring.indicators.map((i) => ({ key: i.key, label: i.label, value: i.initial, initial: i.initial }));
  const w = sc.scoring.indicators.reduce((a, b) => a + b.weight, 0) || 1;
  const stab = Math.round((sc.scoring.indicators.reduce((a, b) => a + b.initial * b.weight, 0) / w) * 10) / 10;
  let request: any = null;
  if (withRequest && st) {
    for (const r of ROLES) for (const o of st.decisions?.[r]?.options || []) {
      if (!request && o.approval?.required_roles.includes(role)) request = { id: 'demo', requester_role: r, option_title: o.title, option_description: o.description, request_text: o.approval.request_text, deadline: new Date(Date.now() + (o.approval.duration_sec || sc.settings.approval_duration_sec) * 1000).toISOString() };
    }
  }
  return {
    simulation_name: sim, intro: sc.intro, role, role_name: roleName(sc, role), role_responsibilities: sc.roles[role]?.responsibilities,
    role_names: Object.fromEntries(ROLES.map((r) => [r, roleName(sc, r)])),
    me: { name: 'Örnek katılımcı', is_rep: true }, members: [{ name: 'Örnek katılımcı', is_rep: true }],
    status: si < 0 ? 'ready' : 'running', stage_status: si < 0 ? 'idle' : 'open', stage_index: si, stage_count: sc.stages.length,
    stage: st ? { key: st.key, title: st.title, type: st.type, public_text: st.public_text, developments: (st.conditional_texts || []).filter((c) => !c.audience?.length).map((c) => `[Koşullu] ${c.text}`) } : null,
    my_developments: st ? (st.conditional_texts || []).filter((c) => c.audience?.includes(role)).map((c) => `[Koşullu] ${c.text}`) : [],
    stage_types: sc.stages.map((x) => x.type || 'decision'),
    deadline: st && dec ? new Date(Date.now() + (st.duration_sec || sc.settings.default_duration_sec) * 1000).toISOString() : null, now: new Date().toISOString(),
    private_info: st?.private_info?.[role],
    decision: dec ? { prompt: dec.prompt, options: dec.options.map((o) => ({ key: o.key, title: o.available_when ? `[Koşullu] ${o.title}` : o.title, description: o.description,
      rationale: o.rationale, implementation: o.implementation, advantages: o.advantages, risks: o.risks, requirements: o.requirements,
      short_term: o.short_term, long_term: o.long_term, effects_on_others: o.effects_on_others, unlocked: !!o.available_when,
      needs_approval_from: o.approval?.required_roles || [] })) } : null,
    my_decision: null, requests: request ? [request] : [], history: [],
    stability: stab, initial_stability: stab, indicators: ind,
  };
}

export default function PreviewTab({ sc, simName }: { sc: Scenario; simName: string }) {
  const [si, setSi] = useState(sc.stages.length ? 0 : -1);
  const [role, setRole] = useState<Role>('uretici');
  const [view, setView] = useState<'phone' | 'display' | 'all'>('phone');
  const [req, setReq] = useState(true);
  const st = sc.stages[si];
  const needsReq = st && ROLES.some((r) => st.decisions?.[r]?.options.some((o) => o.approval?.required_roles.includes(role)));
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Önizlenecek aşama" className="min-h-[40px] min-w-0 max-w-full rounded-lg border px-2 py-1.5 text-sm" value={si} onChange={(e) => setSi(Number(e.target.value))}>
            <option value={-1}>Katılım sonrası bekleme ekranı</option>
            {sc.stages.map((s, i) => <option key={s.key} value={i}>{i + 1}. {s.title}{s.type === 'intro' ? ' (başlangıç)' : s.type === 'final' ? ' (sonuç)' : ''}</option>)}
            <option value={-2}>Simülasyon sonu: değerlendirme formu</option>
          </select>
          <div className="flex rounded-lg border p-0.5 text-sm">
            {(['phone', 'all', 'display'] as const).map((v) => <button key={v} onClick={() => setView(v)} className={cls('rounded-md px-3 py-1', view === v && 'bg-brand-600 text-white')}>{v === 'phone' ? 'Tek rol' : v === 'all' ? 'Beş rol yan yana' : 'Ortak gösterge ekranı'}</button>)}
          </div>
          {view === 'phone' && ROLES.map((r) => <button key={r} onClick={() => setRole(r)} className={cls('rounded-full border px-3 py-1 text-sm', role === r ? 'border-brand-600 bg-brand-50' : 'border-slate-200')}>{roleName(sc, r)}{st?.decisions?.[r] ? ' •' : ''}</button>)}
          {view !== 'display' && <label className="ml-auto flex items-center gap-1 text-sm"><input type="checkbox" checked={req} onChange={(e) => setReq(e.target.checked)} /> Onay talebi ekranlarını göster</label>}
        </div>
        <p className="mt-2 text-xs text-slate-500">• karar ekranı olan roller. Önizlemede yapılan seçimler kaydedilmez; gerçek akışı denemek için Prova sekmesini kullanın.</p>
      </Card>
      {view === 'phone' && (
        <div className="flex flex-wrap items-start gap-6">
          <div className="w-[390px] max-w-full rounded-[2rem] border-8 border-slate-800 bg-slate-50 p-3 shadow-xl">
            <div className="h-[720px] overflow-y-auto">{si === -2
              ? <ParticipantView key="fb" preview state={{ ...mockState(sc, -1, role, false, simName), status: 'finished', stage_status: 'closed' }} feedbackSlot={<FeedbackForm preview />} />
              : <ParticipantView key={si + role + req} preview state={mockState(sc, si, role, req, simName)} />}</div>
          </div>
          {st && (
            <Card title="Bu ekranın gizli ayrıntıları (yalnızca yönetici)" className="max-w-md flex-1">
              {!st.decisions?.[role] ? <p className="text-sm text-slate-500">Bu aşamada {ROLE_LABELS[role]} karar vermiyor.</p> :
                st.decisions[role]!.options.map((o) => (
                  <div key={o.key} className="mb-3 border-b pb-2 text-sm">
                    <b>{o.title}</b> {o.approval && <Badge color="amber">Onay: {o.approval.required_roles.map((r) => ROLE_LABELS[r]).join(', ')}</Badge>}
                    {o.available_when && <p className="text-xs text-sky-800">Koşullu: {sc.stages.find((x) => x.key === o.available_when!.stage_key)?.title} / {ROLE_LABELS[o.available_when.role]} → {sc.stages.find((x) => x.key === o.available_when!.stage_key)?.decisions?.[o.available_when.role]?.options.find((x) => x.key === o.available_when!.option_key)?.title || o.available_when.option_key}</p>}
                    {o.stability_note && <p><span className="text-slate-500">İstikrar notu:</span> {o.stability_note}</p>}
                    <p className="text-xs"><span className="text-slate-500">Ülke:</span> {Object.entries(o.country_effects || {}).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', ') || '—'}</p>
                    <p className="text-xs"><span className="text-slate-500">Grup:</span> {Object.entries(o.group_scores || {}).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`).join(', ') || '—'}</p>
                  </div>
                ))}
              {needsReq && <p className="text-xs text-amber-700">Bu aşamada {ROLE_LABELS[role]} grubuna onay talebi gelebilir.</p>}
            </Card>
          )}
        </div>
      )}
      {view === 'all' && (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {ROLES.map((r) => (
            <div key={r} className="rounded-2xl border-4 border-slate-800 bg-slate-50 p-2">
              <div className="h-[600px] overflow-y-auto text-[13px]"><ParticipantView key={si + r + req} preview state={mockState(sc, si, r, req, simName)} /></div>
            </div>
          ))}
        </div>
      )}
      {view === 'display' && (
        <div className="overflow-hidden rounded-xl border">
          <PublicDisplay s={{ ...mockState(sc, si, 'kamu', false, simName), history: [], indicator_weights: Object.fromEntries(sc.scoring.indicators.map((i) => [i.key, i.weight])), decided: 0, deciding_total: Object.keys(st?.decisions || {}).length }} />
        </div>
      )}
    </div>
  );
}
