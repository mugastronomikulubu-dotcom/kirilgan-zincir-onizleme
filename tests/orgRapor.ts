// Final raporunun alt sektör/ortak karar/ekonomi bölümü ve seyirci ekranı olay listesi testleri. tests/run.ts içinden çağrılır.
import { readFileSync } from 'fs';
import { buildOrgReport, commonGood } from '../lib/orgReport';
import { orgEcon, orgEvents } from '../lib/orgEcon';
import { normalizeScenario } from '../lib/scenario';

export function orgRaporTestleri(ok: (c: any, m: string) => void) {
  const sc = normalizeScenario(JSON.parse(readFileSync(new URL('./fixtures/konferans-kurgu.json', import.meta.url), 'utf8')));
  const k1 = sc.stages.find((s) => s.key === 'k1')!;
  const opts = k1.decisions!.uretici!.options;
  const cg = opts.map((o) => commonGood(sc, o));
  const best = opts[cg.indexOf(Math.max(...cg))], worst = opts[cg.indexOf(Math.min(...cg))];
  const subs = [{ id: 's1', role: 'uretici', name: 'Enerji üretimi' }, { id: 's2', role: 'uretici', name: 'Tarımsal üretim' }];
  const decisions = [
    { id: 'd1', stage_key: 'k1', role: 'uretici', option_key: best.key, status: 'final', outcome: 'applied', via: 'lider_ortak', created_at: '2026-01-01T10:00:00Z' },
    { id: 'd2', stage_key: 'k1', role: 'tuketici', option_key: k1.decisions!.tuketici!.options[0].key, status: 'final', outcome: 'rejected', via: 'lider_ortak', created_at: '2026-01-01T10:01:00Z' },
    { id: 'd3', stage_key: 'k2', role: 'uretici', option_key: 'x', status: 'void', outcome: null, via: 'x', created_at: '2026-01-01T10:02:00Z' },
  ];
  const proposals = [
    { id: 'p1', stage_key: 'k1', role: 'uretici', subsector_id: 's1', option_key: best.key, withdrawn: false },
    { id: 'p2', stage_key: 'k1', role: 'uretici', subsector_id: 's2', option_key: worst.key, withdrawn: false },
    { id: 'p3', stage_key: 'k1', role: 'uretici', subsector_id: 's2', option_key: best.key, withdrawn: true },
  ];
  const drafts = [{ id: 'j1', stage_key: 'k1', role: 'uretici', kind: 'karar', option_key: best.key, status: 'iletildi', support_count: 1, required_count: 1, eligible_count: 2, sent_via: 'lider_ortak' }];
  const votes = [{ draft_id: 'j1', subsector_id: 's1', support: true }, { draft_id: 'j1', subsector_id: 's2', support: false, comment: 'Su maliyeti' }];
  const r = buildOrgReport({ scenario: sc, decisions, approvals: [], subsectors: subs, proposals, drafts, votes,
    assignments: [{ role: 'uretici', participant_id: 'p', display_name: 'GİZLİ AD', subsector_name: 'Enerji üretimi', total: 42, assigned_at: '2026-01-01T09:00:00Z', ended_at: null }],
    econEvents: [{ period: 1, effects: k1.econ_effects || [], source: 'kriz' }], finalPeriod: 1 });
  const L = r.levels.find((l) => l.stage_key === 'k1')!.roles.find((x) => x.role === 'uretici')!;
  ok(L.proposal_count === 2 && L.proposals.length === 2, 'rapor: geri çekilen öneri sayılmaz, öneriler seçeneğe göre gruplanır');
  ok(L.joint?.support === 1 && L.joint?.votes.some((v) => !v.support && v.subsector === 'Tarımsal üretim'), 'rapor: ortak karar desteği ve karşı oy kaydı');
  ok(L.final?.option === best.title && L.common_good_index === 100, 'rapor: en yüksek ortak yarar katkılı seçenek endeks 100');
  ok(r.rejected.some((x) => x.includes('reddedildi')) && !r.accepted.some((x) => x.includes('reddedildi')), 'rapor: reddedilen karar kabul listesinde yok');
  ok(!JSON.stringify(r).includes('GİZLİ AD'), 'rapor: lider kişi adı rapora yazılmaz (alt sektör adı kullanılır)');
  ok(r.leaders[0]?.subsector === 'Enerji üretimi', 'rapor: liderlik kaydı alt sektörle');
  ok(r.economy && r.economy.indicators.length > 0 && r.economy.resources.some((x: any) => x.label === 'Elektrik'), 'rapor: başlangıç/son göstergeler ve arz-talep');
  const el = r.economy.resources.find((x: any) => x.label === 'Elektrik');
  ok(el.balance_start === 0 && el.balance_end < 0, `rapor: k1 krizi elektrik açığı oluşturur (${el.balance_end})`);
  ok(r.behaviour.find((b) => b.role === 'uretici')!.class === 'ortak yarar odaklı', 'rapor: ortak yarar sınıflaması');
  ok(r.method.includes('Σ'), 'rapor: yöntem açıkça yazılır');

  // Seyirci olay listesi
  const pub = { current_stage: 2, economy: sc.economy, stage_econ: [{ period: 1, key: 'k1', title: 'k1', effects: k1.econ_effects, cond: [] }],
    econ_events: [{ period: 1, role: 'uretici', stage_key: 'k1', option_key: best.key, effects: best.econ || [] }] };
  const ev = orgEvents(pub);
  ok(ev.length === (best.econ?.length ? 2 : 1), 'seyirci: kriz ve karar etkileri olay listesine girer');
  const st = orgEcon(pub)!;
  ok(st && st.period === 2 && st.prev && st.now.indicators.length > 0, 'seyirci: güncel ve önceki dönem hesaplanır');
  ok(orgEcon({ economy: null }) === null, 'seyirci: ekonomi yoksa null');
}
