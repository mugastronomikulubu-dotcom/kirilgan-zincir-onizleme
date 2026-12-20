import { readFileSync } from 'fs';
import { importScenarioJson } from '../lib/scenarioImport';
import { computeEconomy, crisisEvents, nextRisks, type EconEvent } from '../lib/economy';
const sc = importScenarioJson(readFileSync('tests/fixtures/konferans-kurgu.json','utf8')).scenario!;
const pick = process.argv[2] || 'default';
const ev: EconEvent[] = [];
sc.stages.forEach((st, i) => {
  for (const [r, d] of Object.entries(st.decisions || {})) {
    const opts = d!.options.filter(o => !o.available_when);
    const o = pick === 'default' ? (opts.find(o => o.default) || opts[0]) : opts[Number(pick) % opts.length];
    if (o.econ?.length) ev.push({ period: i, effects: o.econ, role: r, option_key: o.key });
  }
});
for (let p = 0; p < sc.stages.length; p++) {
  const all = [...crisisEvents(sc, p, () => false), ...ev.filter(e => e.period <= p)];
  const s = computeEconomy(sc.economy, all, p)!;
  const I = (k: string) => s.indicators.find(i => i.key === k)!.value;
  console.log(p, sc.stages[p].key, 'elek', I('elektrik_dengesi'), 'su', I('su_acigi'), 'gida_fiyat', I('gida_fiyat_endeksi'), 'eris', I('gida_erisilebilirlik'), 'co2', I('co2'), 'dis', I('disa_bagimlilik'), 'faal', I('ekonomik_faaliyet'), 'karbon', I('karbon_maliyeti'));
  console.log('   zincir:', s.chains.slice(0,4).map(c=>c.note).join(' | '));
  console.log('   risk:', nextRisks(sc.economy, all, p).slice(0,3).join(' | '));
}
