// TS validateScenario() "hata" kuralları ile SQL kz_validate_scenario() eşitlik testi için vaka üretir.
// kullanım: npx tsx tests/sql/dogrulama_esitlik.ts <çıktı.json>
// Her vaka: örnek kurgulara tek bir bozulma uygulanır; hem ham hâli hem normalizeScenario() sonrası hâli yazılır.
import { readFileSync, writeFileSync } from 'fs';
import { normalizeScenario, validateScenario } from '../../lib/scenario';

const base: Record<string, any> = {
  derin: JSON.parse(readFileSync('tests/fixtures/derin-kurgu.json', 'utf8')),
  ornek: JSON.parse(readFileSync('tests/fixtures/ornek-kurgu.json', 'utf8')),
};
const clone = (x: any) => JSON.parse(JSON.stringify(x));
const firstDec = (sc: any, minOpts = 2) => {
  for (const st of sc.stages) for (const [r, d] of Object.entries<any>(st.decisions || {})) if (d && d.options.length >= minOpts) return { st, r, d };
  throw new Error('karar yok');
};
const laterStageIdx = (sc: any) => sc.stages.findIndex((s: any, i: number) => i > 0 && Object.values(s.decisions || {}).some((d: any) => d && d.options.length >= 2));

const ekoEkle = (sc: any) => { sc.economy = { reference_year: 2023, resources: [{ key: 'elektrik', label: 'Elektrik', unit: 'TWh' }, { key: 'dogalgaz', label: 'Gaz', unit: 'bcm' }], indicators: [{ key: 'co2', label: 'CO2', group: 'cevre', unit: 'Mt', value: 0, assumption: true }], activities: [{ key: 'santral', label: 'Santral', output_resource: 'elektrik', output: 10, inputs: { dogalgaz: 2 } }], demand: [{ resource: 'elektrik', sector: 'hane', amount: 10 }] }; };
const muts: Record<string, (sc: any) => void> = {
  degisiklik_yok: () => {},
  asama_yok: (sc) => { sc.stages = []; },
  asama_basligi_bos: (sc) => { sc.stages[0].title = '  '; },
  asama_anahtari_tekrar: (sc) => { sc.stages[1].key = sc.stages[0].key; },
  tek_secenek: (sc) => { const { d } = firstDec(sc); d.options = d.options.slice(0, 1); },
  kosulsuz_secenek_az: (sc) => {
    const i = laterStageIdx(sc); const st = sc.stages[i]; const d: any = Object.values(st.decisions).find((x: any) => x && x.options.length >= 2);
    const prev = firstDec(sc); const w = { stage_key: prev.st.key, role: prev.r, option_key: prev.d.options[0].key };
    d.options.forEach((o: any, k: number) => { if (k > 0) o.available_when = w; });
  },
  kosul_sonraki_asamaya: (sc) => {
    const prev = firstDec(sc); const last = sc.stages[sc.stages.length - 1];
    const lastDec: any = Object.entries(last.decisions || {}).find(([, d]: any) => d && d.options.length);
    const tgt = lastDec ? { stage_key: last.key, role: lastDec[0], option_key: lastDec[1].options[0].key } : { stage_key: 'yok', role: 'kamu', option_key: 'x' };
    prev.d.options.push({ ...clone(prev.d.options[0]), key: 'kosullu_yeni', title: 'Koşullu yeni', available_when: tgt, default: false, approval: null });
  },
  kosul_bilinmeyen_secenek: (sc) => {
    const i = laterStageIdx(sc); const st = sc.stages[i]; const d: any = Object.values(st.decisions).find((x: any) => x && x.options.length >= 2);
    d.options.push({ ...clone(d.options[0]), key: 'kosullu_yeni', title: 'Koşullu yeni', available_when: { stage_key: sc.stages[0].key, role: 'kamu', option_key: 'olmayan' }, default: false, approval: null });
  },
  secenek_anahtari_tekrar: (sc) => { const { d } = firstDec(sc); d.options[1].key = d.options[0].key; },
  tanimsiz_gosterge: (sc) => { const { d } = firstDec(sc); d.options[0].country_effects = { ...(d.options[0].country_effects || {}), yok_gosterge: 3 }; },
  tanimsiz_olcut: (sc) => { const { d } = firstDec(sc); d.options[0].group_scores = { ...(d.options[0].group_scores || {}), yok_olcut: 3 }; },
  onay_grubu_bos: (sc) => { const { d } = firstDec(sc); d.options[0].approval = { required_roles: [], timeout_seconds: 60, on_reject: { type: 'no_effect' } }; },
  onay_kendi_grubu: (sc) => { const { r, d } = firstDec(sc); d.options[0].approval = { required_roles: [r], timeout_seconds: 60, on_reject: { type: 'no_effect' } }; },
  ret_alternatifi_gecersiz: (sc) => { const { r, d } = firstDec(sc); const other = r === 'kamu' ? 'uretici' : 'kamu'; d.options[0].approval = { required_roles: [other], timeout_seconds: 60, on_reject: { type: 'fallback', option_key: 'olmayan' } }; },
  ret_alternatifi_kendisi: (sc) => { const { r, d } = firstDec(sc); const other = r === 'kamu' ? 'uretici' : 'kamu'; d.options[0].approval = { required_roles: [other], timeout_seconds: 60, on_reject: { type: 'fallback', option_key: d.options[0].key } }; },
  ret_alternatifi_gecerli: (sc) => { const { r, d } = firstDec(sc); const other = r === 'kamu' ? 'uretici' : 'kamu'; d.options[0].approval = { required_roles: [other], timeout_seconds: 60, on_reject: { type: 'fallback', option_key: d.options[1].key } }; },
  gelisme_tanimsiz_gosterge: (sc) => { const prev = firstDec(sc); const st = sc.stages[sc.stages.length - 1]; st.conditional_texts = [...(st.conditional_texts || []), { when: { stage_key: prev.st.key, role: prev.r, option_key: prev.d.options[0].key }, text: 'x', effects: { yok_gosterge: 1 } }]; },
  gelisme_bilinmeyen_asama: (sc) => { const st = sc.stages[sc.stages.length - 1]; st.conditional_texts = [...(st.conditional_texts || []), { when: { stage_key: 'olmayan', role: 'kamu', option_key: 'x' }, text: 'x' }]; },
  gelisme_sonraki_asama: (sc) => { const st = sc.stages[0]; const last = sc.stages[sc.stages.length - 1]; st.conditional_texts = [...(st.conditional_texts || []), { when: { stage_key: last.key, role: 'kamu', option_key: 'x' }, text: 'x' }]; },
  gelisme_bilinmeyen_secenek: (sc) => { const prev = firstDec(sc); const st = sc.stages[sc.stages.length - 1]; st.conditional_texts = [...(st.conditional_texts || []), { when: { stage_key: prev.st.key, role: prev.r, option_key: 'olmayan' }, text: 'x' }]; },
  agirlik_sifir: (sc) => { sc.scoring.indicators.forEach((i: any) => { i.weight = 0; }); },
  yalniz_uyari_giris_yok: (sc) => { sc.intro = ''; sc.stages[0].public_text = ''; },
  // 008: alt sektör ve ekonomi kuralları
  eko_modeli_yok_etki: (sc) => { const { d } = firstDec(sc); d.options[0].econ = [{ op: 'import', resource: 'elektrik', amount: 5 }]; },
  eko_tanimsiz_faaliyet: (sc) => { ekoEkle(sc); const { d } = firstDec(sc); d.options[0].econ = [{ op: 'capacity', activity: 'olmayan', delta: 2 }, { op: 'level', activity: 'santral', pct: 5 }]; },
  eko_tanimsiz_kaynak: (sc) => { ekoEkle(sc); sc.stages[0].econ_effects = [{ op: 'import', resource: 'plazma', amount: 1 }, { op: 'demand', resource: 'elektrik', pct: 3 }]; },
  eko_tanimsiz_gosterge: (sc) => { ekoEkle(sc); const { d } = firstDec(sc); d.options[1].econ = [{ op: 'indicator', key: 'yok', delta: 1 }]; },
  eko_yeni_faaliyet_kaynak: (sc) => { ekoEkle(sc); const { d } = firstDec(sc); d.options[0].econ = [{ op: 'new_activity', activity: { key: 'yeni', label: 'Yeni', output_resource: 'plazma', output: 3 } }]; d.options[1].econ = [{ op: 'capacity', activity: 'yeni', delta: 1 }]; },
  eko_ret_etkisi: (sc) => { ekoEkle(sc); const { r, d } = firstDec(sc); const other = r === 'kamu' ? 'uretici' : 'kamu'; d.options[0].approval = { required_roles: [other], on_reject: { type: 'no_effect', econ: [{ op: 'storage', resource: 'yok', amount: 1 }] } }; },
  eko_gelisme_etkisi: (sc) => { ekoEkle(sc); const prev = firstDec(sc); const st = sc.stages[sc.stages.length - 1]; st.conditional_texts = [...(st.conditional_texts || []), { when: { stage_key: prev.st.key, role: prev.r, option_key: prev.d.options[0].key }, text: 'x', econ: [{ op: 'efficiency', activity: 'yok', input: 'elektrik', pct: 5 }] }]; },
  eko_faaliyet_girdisi: (sc) => { ekoEkle(sc); sc.economy.activities.push({ key: 'f2', label: 'F2', output_resource: 'yok_cikti', output: 1, inputs: { yok_girdi: 2, elektrik: 0 } }); sc.economy.demand.push({ resource: 'yok_talep', sector: 'hane', amount: 1 }); },
  eko_gecerli: (sc) => { ekoEkle(sc); const { d } = firstDec(sc); d.options[0].econ = [{ op: 'capacity', activity: 'santral', delta: 2, delay: 1 }]; d.options[0].details = { cost: 3, environment: 'orta' }; },
  org_anahtar_tekrar: (sc) => { sc.organization = { enabled: true, subsectors: { kamu: [{ key: 'a', name: 'A' }, { key: 'a', name: 'B' }], uretici: [{ key: 'b', name: '  ' }] } }; },
  org_oran_gecersiz: (sc) => { sc.organization = { enabled: true, consensus_ratio: 1.5, subsectors: { kamu: [{ key: 'a', name: 'A' }] } }; },
  org_kapali_hatali: (sc) => { sc.organization = { enabled: false, subsectors: { kamu: [{ key: 'a', name: '' }, { key: 'a', name: '' }] } }; },
  org_gecerli: (sc) => { sc.organization = { enabled: true, consensus_ratio: 0.6, subsectors: { kamu: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B' }] } }; },
  // Son teslim: ekonomi değer denetimi ve alt sektör temsili
  eko_deger_gecersiz: (sc) => { ekoEkle(sc); const { d } = firstDec(sc); d.options[0].econ = [{ op: 'import', resource: 'elektrik', amount: -3 }, { op: 'efficiency', activity: 'santral', input: 'dogalgaz', pct: -250 }, { op: 'level', activity: 'santral', pct: -150 }, { op: 'efficiency', activity: 'santral', input: 'dogalgaz', pct: 100 }, { op: 'capacity', activity: 'santral', delta: 'çok' }]; },
  eko_bilinmeyen_islem: (sc) => { ekoEkle(sc); const { d } = firstDec(sc); d.options[1].econ = [{ op: 'sihir', resource: 'elektrik', amount: 1 }, { op: 'demand', resource: 'elektrik' }]; },
  eko_gecikme_gecersiz: (sc) => { ekoEkle(sc); sc.stages[0].econ_effects = [{ op: 'import', resource: 'elektrik', amount: 1, delay: -1 }, { op: 'storage', resource: 'elektrik', amount: 1, duration: 1.5 }, { op: 'new_activity', activity: { key: '', label: 'X', output: 1 } }]; },
  eko_faaliyet_negatif: (sc) => { ekoEkle(sc); sc.economy.activities.push({ key: 'f3', label: 'F3', output_resource: 'elektrik', output: -1, inputs: { dogalgaz: -2 } }); sc.economy.demand.push({ resource: 'elektrik', sector: 'sanayi', amount: -4 }); },
  org_temsil_gecersiz: (sc) => { sc.organization = { enabled: true, subsectors: { kamu: [{ key: 'a', name: 'A', represented_by: 'a' }, { key: 'b', name: 'B', represented_by: 'yok' }, { key: 'c', name: 'C', represented_by: 'd' }, { key: 'd', name: 'D', represented_by: 'e' }, { key: 'e', name: 'E' }] } }; },
  org_temsil_gecerli: (sc) => { sc.organization = { enabled: true, max_active_per_role: 1, subsectors: { kamu: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B', represented_by: 'a' }] } }; },
  coklu_hata: (sc) => { sc.stages[0].title = ''; const { d } = firstDec(sc); d.options[0].country_effects = { a_yok: 1, b_yok: 2 }; },
};

const cases: any[] = [];
for (const [bn, b] of Object.entries(base)) for (const [mn, fn] of Object.entries(muts)) {
  const raw = clone(b); fn(raw);
  let norm: any = null, tsNorm: string[] | null = null;
  try { norm = normalizeScenario(clone(raw)); tsNorm = validateScenario(norm).filter((i) => i.severity === 'hata').map((i) => i.message); } catch (e) { tsNorm = null; }
  let tsRaw: string[] | null = null;
  try { tsRaw = validateScenario(clone(raw)).filter((i) => i.severity === 'hata').map((i) => i.message); } catch (e) { tsRaw = null; }
  cases.push({ name: `${bn}/${mn}`, raw, norm, ts_raw: tsRaw, ts_norm: tsNorm });
}
writeFileSync(process.argv[2], JSON.stringify(cases));
console.log(`${cases.length} vaka yazıldı`);
