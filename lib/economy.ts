// Kaynak ve üretim ekonomisi motoru (saf fonksiyon; aynı girdiyle her yerde aynı sonucu verir).
// Girdi: senaryodaki ekonomi modeli + sunucuda kesinleşmiş karar etkileri (econ_events) + kriz etkileri + dönem.
// Kararların etkisi veritabanında karar başına tek kayıt olarak tutulur (econ_events.decision_id benzersiz),
// bu yüzden aynı etki iki kez uygulanamaz; burada yalnızca o kayıtlardan durum hesaplanır.
//
// Hesap mantığı (her dönem için):
//  1. Faaliyetler: temel faaliyetler + süresi dolmuş "new_activity" yatırımları.
//  2. Kapasite = temel kapasite + aktif "capacity" etkileri; üretim = temel üretim × (kapasite / temel kapasite) × düzey,
//     en fazla kapasite kadar. Bütün dönemlik büyüklükler (girdiler, su, emisyon, atık, maliyet) üretim ölçeğiyle orantılıdır.
//  3. Arz = yerli üretim + ithalat + depodan çekiş; talep = faaliyetlerin girdi talebi + nihai talep + ihracat.
//  4. Açık varsa kıtlık oranı (arz/talep) o kaynağı kullanan faaliyetlerin üretimini sınırlar (Leontief: en kıt girdi
//     belirler). Zincirleme etki için bu adım birkaç kez tekrarlanır (ör. elektrik açığı → sanayi ve gıda işleme düşer).
//  5. Göstergeler: senaryodaki göstergelerin anahtarı aşağıdaki COMPUTED listesindeyse hesaplanan değer gösterilir,
//     değilse senaryodaki başlangıç değeri + "indicator" etkileri kullanılır.
import type { Activity, CountryIndicator, EconEffect, Economy, NumMap, Scenario } from './types';

export interface EconEvent {
  period: number;            // kararın alındığı dönem (aşama sırası)
  effects: EconEffect[];
  stage_key?: string; role?: string; option_key?: string; source?: string; label?: string;
}

export interface ResourceState {
  key: string; label: string; unit: string; public: boolean;
  production: number; imports: number; storage: number; supply: number;
  intermediate: number; final: number; exports: number; demand: number;
  balance: number; ratio: number; unmet: number;
}
export interface ActivityState {
  key: string; label: string; role?: string; subsector?: string; sector?: string; output_resource?: string;
  base_output: number; output: number; capacity: number; base_capacity: number; scale: number; limited_by?: string;
  inputs: NumMap; co2: number; water_withdrawal: number; water_consumption: number; wastewater: number;
  land: number; solid_waste: number; cost: number; added: boolean; public: boolean;
}
export interface IndicatorState extends CountryIndicator { base: number; computed: boolean; delta: number }
export interface Investment { label: string; source?: string; role?: string; decided_period: number; ready_period: number; ready: boolean; kind: string; amount?: number; cost?: number }
export interface EconState {
  period: number;
  resources: ResourceState[];
  activities: ActivityState[];
  indicators: IndicatorState[];
  investments: Investment[];
  chains: { from: string; to: string; note: string }[];
}

const num = (v: any, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const r2 = (v: number) => Math.round(v * 100) / 100;

function active(ev: EconEvent, e: EconEffect, p: number) {
  const start = ev.period + num(e.delay);
  if (p < start) return false;
  if (e.duration && e.duration > 0 && p >= start + e.duration) return false;
  return true;
}

/** Senaryodaki aşamalardan dönem numarası: aşamanın sırası (0'dan başlar). */
export function periodOfStage(sc: Scenario, stageKey: string): number {
  return Math.max(0, sc.stages.findIndex((s) => s.key === stageKey));
}

/** Kriz etkileri (aşama açıldığında) ve koşullu gelişmelerin etkileri olay listesine dönüştürülür. */
export function crisisEvents(sc: Scenario, currentStage: number, condMet?: (w: any) => boolean): EconEvent[] {
  const out: EconEvent[] = [];
  sc.stages.forEach((st, i) => {
    if (i > currentStage) return;
    if (st.econ_effects?.length) out.push({ period: i, effects: st.econ_effects, stage_key: st.key, source: 'kriz', label: st.title });
    for (const ct of st.conditional_texts || []) if (ct.econ?.length && condMet && condMet(ct.when)) out.push({ period: i, effects: ct.econ, stage_key: st.key, source: 'gelisme', label: ct.text.slice(0, 80) });
  });
  return out;
}

// Hesaplanan göstergelerin anahtarları ve anlamları (yönetici panelinde açıklama olarak gösterilir)
export const COMPUTED: Record<string, string> = {
  elektrik_uretimi: 'Yerli elektrik üretimi', elektrik_tuketimi: 'Elektrik talebi (ara + nihai + ihracat)',
  elektrik_dengesi: 'Elektrik arzı − talebi', yenilenebilir_payi: 'Yenilenebilir üretimin elektrik üretimindeki payı (%)',
  enerji_ithalati: 'Elektrik, doğal gaz, kömür ve yakıt ithalatı (kaynak birimleri toplamı değil, ithalat değeri)',
  dogalgaz_arzi: 'Doğal gaz arzı', dogalgaz_talebi: 'Doğal gaz talebi',
  su_arzi: 'Kullanılabilir şebeke ve ham su arzı', su_talebi: 'Toplam su talebi (çekim)', su_acigi: 'Su açığı',
  su_cekimi: 'Faaliyetlerin toplam su çekimi', su_tuketimi: 'Faaliyetlerin toplam su tüketimi (buharlaşan/ürüne geçen)',
  tarimsal_su: 'Tarım ve hayvancılığın su çekimi', endustriyel_su: 'Sanayi, enerji ve madenciliğin su çekimi', hane_su: 'Hane halkı su tüketimi',
  gida_arzi: 'Gıda arzı', gida_ihtiyaci: 'Gıda ihtiyacı', gida_dengesi: 'Gıda arzı − ihtiyacı',
  tarimsal_uretim: 'Bitkisel üretim', hayvansal_uretim: 'Hayvansal ve su ürünleri üretimi',
  gida_ithalati: 'Gıda ithalatı', gida_ihracati: 'Gıda ihracatı', gida_fiyat_endeksi: 'Gıda fiyat endeksi (başlangıç 100)',
  gida_erisilebilirlik: 'Gıda erişilebilirliği (%)', gida_kaybi: 'Gıda kaybı ve israfı (tarım, işleme, hizmet ve hanelerin organik atığı)',
  doviz_ihtiyaci: 'Döviz ihtiyacı: ithalat değeri − ihracat değeri',
  co2: 'CO₂ emisyonu', hava_diger: 'Diğer hava kirleticileri', arazi: 'Faaliyetlerin arazi kullanımı', tarim_arazisi: 'Tarım arazisi',
  su_kirliligi: 'Arıtılmadan deşarj edilen atık su', kati_atik: 'Katı atık', geri_kazanim_orani: 'Geri kazanım oranı (%)', organik_atik: 'Organik atık',
  ekonomik_faaliyet: 'Ekonomik faaliyet düzeyi (başlangıç 100)', uretim_maliyeti: 'Toplam üretim maliyeti', ithalat: 'İthalat değeri', ihracat: 'İhracat değeri',
  disa_bagimlilik: 'Dışa bağımlılık (%): ithalat değeri / (yerli üretim değeri + ithalat değeri)',
  yatirim_maliyeti: 'Kararlaştırılan yatırımların toplam maliyeti',
};

export function computeEconomy(eco: Economy | undefined, events: EconEvent[], period: number): EconState | null {
  if (!eco || !Array.isArray(eco.resources) || !eco.resources.length) return null;
  const P = period;
  const act = events.flatMap((ev) => ev.effects.filter((e) => active(ev, e, P)).map((e) => ({ ev, e })));

  // 1) Faaliyetler
  const base: (Activity & { _added?: boolean })[] = (eco.activities || []).map((a) => ({ ...a }));
  for (const { e } of act) if (e.op === 'new_activity' && e.activity?.key && !base.some((b) => b.key === e.activity.key)) base.push({ ...e.activity, _added: true });

  const st: ActivityState[] = base.map((a) => {
    const baseCap = num(a.capacity, num(a.output)) || num(a.output);
    let cap = baseCap, level = 1;
    const eff: NumMap = {};
    for (const { e } of act) {
      if (e.op === 'capacity' && e.activity === a.key) cap += e.delta;
      if (e.op === 'level' && e.activity === a.key) level *= 1 + e.pct / 100;
      if (e.op === 'efficiency' && e.activity === a.key) eff[e.input] = (eff[e.input] ?? 1) * (1 - e.pct / 100);
    }
    cap = Math.max(0, cap);
    const target = baseCap > 0 ? Math.min(cap, num(a.output) * (cap / baseCap) * level) : 0;
    return {
      key: a.key, label: a.label, role: a.role, subsector: a.subsector, sector: a.sector, output_resource: a.output_resource,
      base_output: num(a.output), output: target, capacity: cap, base_capacity: baseCap, scale: 1,
      inputs: Object.fromEntries(Object.entries(a.inputs || {}).map(([k, v]) => [k, num(v) * (eff[k] ?? 1)])),
      co2: num(a.co2) * (eff.co2 ?? 1), water_withdrawal: 0, water_consumption: num(a.water_consumption) * (eff.water_consumption ?? 1),
      wastewater: num(a.wastewater) * (eff.wastewater ?? 1), land: num(a.land), solid_waste: num(a.solid_waste) * (eff.solid_waste ?? 1),
      cost: num(a.production_cost), added: !!a._added, public: a.public !== false,
      _a: a, _target: target,
    } as any;
  });

  // Nihai talep, ithalat, ihracat, depo
  const sectorDemand = (eco.demand || []).map((d) => ({ ...d, amount: num(d.amount) }));
  for (const { e } of act) if (e.op === 'demand') {
    for (const d of sectorDemand) if (d.resource === e.resource && (!e.sector || e.sector === d.sector)) {
      d.amount = Math.max(0, d.amount * (1 + num(e.pct) / 100) + (e.sector ? num(e.amount) : 0));
    }
    if (!e.sector && e.amount) sectorDemand.push({ resource: e.resource, sector: 'diger', amount: num(e.amount) });
  }
  const fin: NumMap = {};
  for (const d of sectorDemand) fin[d.resource] = (fin[d.resource] || 0) + d.amount;
  const imp: NumMap = { ...(eco.imports || {}) }, exp: NumMap = { ...(eco.exports || {}) }, sto: NumMap = {};
  for (const { e } of act) {
    if (e.op === 'import') imp[e.resource] = Math.max(0, (imp[e.resource] || 0) + e.amount);
    if (e.op === 'export') exp[e.resource] = Math.max(0, (exp[e.resource] || 0) + e.amount);
    if (e.op === 'storage') sto[e.resource] = (sto[e.resource] || 0) + e.amount;
  }

  // 2–4) Arz-talep ve kıtlık yayılımı
  const keys = eco.resources.map((r) => r.key);
  // Orantılı paylaştırma: bir kaynağın kıtlık oranı = arz / (o kaynak kıt olmasaydı kullanıcıların isteyeceği miktar).
  // Bir faaliyetin üretim ölçeği en kıt girdisinin oranıdır. Sabit noktaya kadar (en çok 80 tur) yinelenir;
  // "kendisi hariç" talep kullanıldığı için talebi sıfıra düşen kaynakta salınım olmaz.
  let ratio: NumMap = Object.fromEntries(keys.map((k) => [k, 1]));
  let sup: NumMap = {}, dem: NumMap = {}, inter: NumMap = {}, prod: NumMap = {};
  const limOf = (a: any, r: NumMap, skip?: string) => {
    let lim = 1, by: string | undefined;
    for (const k of Object.keys(a.inputs)) if (k !== skip && r[k] !== undefined && r[k] < lim - 1e-12) { lim = r[k]; by = k; }
    return { lim, by };
  };
  for (let iter = 0; iter < 80; iter++) {
    prod = {};
    for (const a of st as any[]) if (a.output_resource) prod[a.output_resource] = (prod[a.output_resource] || 0) + a._target * limOf(a, ratio).lim;
    const want: NumMap = {};
    for (const a of st as any[]) {
      const sc = a.base_output > 0 ? a._target / a.base_output : (a._target > 0 ? 1 : 0);
      for (const [k, v] of Object.entries(a.inputs as NumMap)) want[k] = (want[k] || 0) + v * sc * limOf(a, ratio, k).lim;
    }
    const next: NumMap = {};
    for (const k of keys) {
      const s = (prod[k] || 0) + (imp[k] || 0) + (sto[k] || 0);
      const d = (want[k] || 0) + (fin[k] || 0) + (exp[k] || 0);
      next[k] = d > 1e-12 ? Math.min(1, s / d) : 1;
    }
    const same = keys.every((k) => Math.abs(next[k] - ratio[k]) < 1e-9);
    ratio = iter < 40 ? next : Object.fromEntries(keys.map((k) => [k, (ratio[k] + next[k]) / 2]));
    if (same) break;
  }
  for (const a of st as any[]) {
    const { lim, by } = limOf(a, ratio);
    a.output = a._target * lim; a.limited_by = lim < 0.995 ? by : undefined;
    a.scale = a.base_output > 0 ? a.output / a.base_output : (a._target > 0 ? a.output / a._target : 0);
  }
  prod = {}; inter = {};
  for (const a of st as any[]) {
    if (a.output_resource) prod[a.output_resource] = (prod[a.output_resource] || 0) + a.output;
    for (const [k, v] of Object.entries(a.inputs as NumMap)) inter[k] = (inter[k] || 0) + v * a.scale;
  }
  // Talep = kullanıcıların o kaynak kıt olmasaydı isteyeceği miktar (kendi kıtlığı hariç diğer kısıtlar uygulanmış);
  // denge = arz − talep; oran = kıtlık oranı (1 = tam karşılanıyor).
  const wantF: NumMap = {};
  for (const a of st as any[]) {
    const sc = a.base_output > 0 ? a._target / a.base_output : (a._target > 0 ? 1 : 0);
    for (const [k, v] of Object.entries(a.inputs as NumMap)) wantF[k] = (wantF[k] || 0) + v * sc * limOf(a, ratio, k).lim;
  }
  for (const k of keys) {
    sup[k] = (prod[k] || 0) + (imp[k] || 0) + (sto[k] || 0);
    dem[k] = (wantF[k] || 0) + (fin[k] || 0) + (exp[k] || 0);
    inter[k] = wantF[k] || 0;
    ratio[k] = dem[k] > 1e-12 ? Math.min(1, sup[k] / dem[k]) : 1;
  }

  for (const a of st as any[]) {
    const s = a.scale;
    a.water_withdrawal = (a.inputs.su_ham ?? num(a._a.water_withdrawal)) * s;
    a.water_consumption *= s; a.wastewater *= s; a.co2 *= s; a.solid_waste *= s; a.cost *= s;
    a.land = a.base_capacity > 0 ? a.land * (a.capacity / a.base_capacity) : a.land;
    a.inputs = Object.fromEntries(Object.entries(a.inputs as NumMap).map(([k, v]) => [k, r2(v * s)]));
    a._air = num(a._a.air_other) * s; a._org = num(a._a.organic_waste) * s; a._rec = num(a._a.recycled) * s;
    a._val = num(a._a.production_cost) * s;
  }

  const resources: ResourceState[] = eco.resources.map((r) => ({
    key: r.key, label: r.label, unit: r.unit, public: r.public !== false,
    production: r2(prod[r.key] || 0), imports: r2(imp[r.key] || 0), storage: r2(sto[r.key] || 0), supply: r2(sup[r.key] || 0),
    intermediate: r2(inter[r.key] || 0), final: r2(fin[r.key] || 0), exports: r2(exp[r.key] || 0), demand: r2(dem[r.key] || 0),
    balance: r2((sup[r.key] || 0) - (dem[r.key] || 0)), ratio: Math.round((ratio[r.key] ?? 1) * 1000) / 1000,
    unmet: r2(Math.max(0, (dem[r.key] || 0) - (sup[r.key] || 0))),
  }));
  const R = Object.fromEntries(resources.map((r) => [r.key, r]));

  // 5) Göstergeler
  const S = st as any[];
  const sum = (f: (a: any) => number, pred: (a: any) => boolean = () => true) => S.filter(pred).reduce((t, a) => t + f(a), 0);
  const sec = (...xs: string[]) => (a: any) => xs.includes(a.sector);
  const importPrice: NumMap = eco.import_prices || {};
  const impVal = Object.entries(imp).reduce((t, [k, v]) => t + v * num(importPrice[k], 1), 0);
  const expVal = Object.entries(exp).reduce((t, [k, v]) => t + v * num(importPrice[k], 1), 0);
  const prodVal = sum((a) => a._val);
  const baseVal = S.filter((a) => !a.added).reduce((t, a) => t + num(a._a.production_cost), 0);
  const elecRen = sum((a) => a.output, (a) => a.output_resource === 'elektrik' && a._a.renewable);
  const foodNeed = (fin.gida || 0) + (exp.gida || 0);
  const foodRatio = R.gida ? R.gida.ratio : 1;
  const foodDef = Math.max(0, 1 - foodRatio);
  const elasticity = num(eco.food_price_elasticity, 2);
  const solid = sum((a) => a.solid_waste);
  const computed: NumMap = {
    elektrik_uretimi: R.elektrik?.production ?? 0, elektrik_tuketimi: R.elektrik?.demand ?? 0, elektrik_dengesi: R.elektrik?.balance ?? 0,
    yenilenebilir_payi: (R.elektrik?.production || 0) > 0 ? (elecRen / R.elektrik.production) * 100 : 0,
    enerji_ithalati: ['elektrik', 'dogalgaz', 'komur', 'yakit'].reduce((t, k) => t + (imp[k] || 0) * num(importPrice[k], 1), 0),
    dogalgaz_arzi: R.dogalgaz?.supply ?? 0, dogalgaz_talebi: R.dogalgaz?.demand ?? 0,
    su_arzi: (R.su_ham?.supply ?? 0), su_talebi: (R.su_ham?.demand ?? 0), su_acigi: (R.su_ham?.unmet ?? 0) + (R.su?.unmet ?? 0),
    su_cekimi: sum((a) => a.water_withdrawal), su_tuketimi: sum((a) => a.water_consumption),
    tarimsal_su: sum((a) => a.water_withdrawal, sec('tarim', 'hayvancilik', 'su_urunleri')),
    endustriyel_su: sum((a) => a.water_withdrawal, sec('sanayi', 'enerji', 'madencilik', 'gida_isleme')),
    hane_su: sectorDemand.filter((d) => d.resource === 'su' && d.sector === 'hane').reduce((t, d) => t + d.amount, 0) * (R.su?.ratio ?? 1),
    gida_arzi: R.gida?.supply ?? 0, gida_ihtiyaci: R.gida?.demand ?? foodNeed, gida_dengesi: R.gida?.balance ?? 0,
    tarimsal_uretim: sum((a) => a.output, sec('tarim')), hayvansal_uretim: sum((a) => a.output, sec('hayvancilik', 'su_urunleri')),
    gida_ithalati: imp.gida || 0, gida_ihracati: exp.gida || 0,
    gida_fiyat_endeksi: 100 * (1 + elasticity * foodDef) * (1 + 0.15 * Math.max(0, 1 - (R.elektrik?.ratio ?? 1))) * (1 + 0.2 * Math.max(0, 1 - (R.gubre?.ratio ?? 1))),
    gida_erisilebilirlik: 100 * foodRatio,
    co2: sum((a) => a.co2), hava_diger: sum((a) => a._air), arazi: sum((a) => a.land), tarim_arazisi: sum((a) => a.land, sec('tarim', 'hayvancilik')),
    su_kirliligi: sum((a) => a.wastewater), kati_atik: solid, geri_kazanim_orani: solid > 0 ? (sum((a) => a._rec) / solid) * 100 : 0, organik_atik: sum((a) => a._org),
    gida_kaybi: sum((a) => a._org, sec('tarim', 'hayvancilik', 'gida_isleme', 'gida_hizmet', 'hane')),
    doviz_ihtiyaci: impVal - expVal,
    ekonomik_faaliyet: baseVal > 0 ? (prodVal / baseVal) * 100 : 100, uretim_maliyeti: prodVal, ithalat: impVal, ihracat: expVal,
    disa_bagimlilik: prodVal + impVal > 0 ? (impVal / (prodVal + impVal)) * 100 : 0,
  };
  const invest: Investment[] = [];
  let investCost = 0;
  for (const ev of events) for (const e of ev.effects) {
    if (e.op === 'capacity' || e.op === 'new_activity') {
      const ready = ev.period + num(e.delay);
      const cost = e.op === 'new_activity' ? num(e.activity.investment_cost) : num(e.cost);
      investCost += cost;
      invest.push({ label: e.op === 'new_activity' ? e.activity.label : `${eco.activities?.find((x) => x.key === e.activity)?.label || e.activity} kapasitesi ${e.delta > 0 ? '+' : ''}${fmt(e.delta)}`, source: ev.label || ev.option_key, role: ev.role,
        decided_period: ev.period, ready_period: ready, ready: P >= ready, kind: e.op, amount: e.op === 'capacity' ? e.delta : e.activity.output, cost });
    }
  }
  computed.yatirim_maliyeti = investCost;
  const indDelta: NumMap = {};
  for (const { e } of act) if (e.op === 'indicator') indDelta[e.key] = (indDelta[e.key] || 0) + e.delta;
  const indicators: IndicatorState[] = (eco.indicators || []).map((i) => {
    const isC = i.key in computed;
    const v = (isC ? computed[i.key] : num(i.value)) + (indDelta[i.key] || 0);
    return { ...i, base: num(i.value), computed: isC, value: Math.round(v * 100) / 100, delta: 0 };
  });

  // Zincirleme etkiler: hangi kıt kaynak hangi faaliyeti sınırladı
  const chains: EconState['chains'] = [];
  for (const a of S) if (a.limited_by) chains.push({ from: a.limited_by, to: a.key, note: `${R[a.limited_by]?.label || a.limited_by} açığı → ${a.label}: üretim %${Math.round((1 - a.output / Math.max(1e-9, a._target)) * 100)} düştü` });

  const activities: ActivityState[] = S.map((a) => {
    const { _a, _target, _air, _org, _rec, _val, ...rest } = a;
    return { ...rest, output: r2(rest.output), capacity: r2(rest.capacity), scale: Math.round(rest.scale * 1000) / 1000,
      co2: r2(rest.co2), water_withdrawal: r2(rest.water_withdrawal), water_consumption: r2(rest.water_consumption),
      wastewater: r2(rest.wastewater), land: r2(rest.land), solid_waste: r2(rest.solid_waste), cost: r2(rest.cost) };
  });
  return { period: P, resources, activities, indicators, investments: invest, chains };
}

/** Önceki döneme göre değişimi göstergelere işler. */
export function withDeltas(now: EconState | null, prev: EconState | null): EconState | null {
  if (!now) return now;
  const pm = new Map((prev?.indicators || []).map((i) => [i.key, i.value]));
  return { ...now, indicators: now.indicators.map((i) => ({ ...i, delta: pm.has(i.key) ? Math.round((i.value - (pm.get(i.key) as number)) * 100) / 100 : 0 })) };
}

/** Sonraki dönemin riskleri: bir sonraki dönemde açık verecek kaynaklar ve devreye girecek/bitecek etkiler. */
export function nextRisks(eco: Economy | undefined, events: EconEvent[], period: number): string[] {
  const cur = computeEconomy(eco, events, period), nxt = computeEconomy(eco, events, period + 1);
  if (!cur || !nxt) return [];
  const out: string[] = [];
  for (const r of nxt.resources) {
    const c = cur.resources.find((x) => x.key === r.key)!;
    if (r.balance < 0 && r.unmet > 0.005 * Math.max(1, r.demand)) out.push(`${r.label}: sonraki dönemde ${fmt(r.unmet)} ${r.unit} açık bekleniyor${c.balance < 0 ? ' (sürüyor)' : ''}.`);
  }
  for (const i of nxt.investments.filter((x) => x.ready_period === period + 1)) out.push(`${i.label} sonraki dönemde devreye giriyor.`);
  for (const ev of events) for (const e of ev.effects) if (e.duration && ev.period + num(e.delay) + e.duration === period + 1 && (e.op === 'import' || e.op === 'storage'))
    out.push(`${eco?.resources.find((r) => r.key === (e as any).resource)?.label || (e as any).resource} için geçici ${e.op === 'import' ? 'ithalat' : 'depo çekişi'} sonraki dönemde bitiyor.`);
  return out;
}

export const fmt = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString('tr-TR') : (Math.round(v * 10) / 10).toLocaleString('tr-TR'));

/** Bir ekonomi etkisinin okunur açıklaması (seyirci ekranı ve rapor için). */
export function describeEffect(e: EconEffect, eco?: Economy): string {
  const al = (k: string) => eco?.activities.find((a) => a.key === k)?.label || k;
  const rl = (k: string) => eco?.resources.find((r) => r.key === k)?.label || k;
  const t = e.delay ? ` (${e.delay} dönem sonra)` : '';
  const d = e.duration ? `, ${e.duration} dönem` : '';
  switch (e.op) {
    case 'capacity': return `${al(e.activity)} kapasitesi ${e.delta > 0 ? '+' : ''}${fmt(e.delta)}${t}${d}`;
    case 'level': return `${al(e.activity)} üretim düzeyi ${e.pct > 0 ? '+' : ''}%${fmt(e.pct)}${t}${d}`;
    case 'efficiency': return `${al(e.activity)}: ${rl(e.input)} yoğunluğu −%${fmt(e.pct)}${t}${d}`;
    case 'import': return `${rl(e.resource)} ithalatı ${e.amount > 0 ? '+' : ''}${fmt(e.amount)}${t}${d}`;
    case 'export': return `${rl(e.resource)} ihracatı ${e.amount > 0 ? '+' : ''}${fmt(e.amount)}${t}${d}`;
    case 'demand': return `${rl(e.resource)} talebi${e.sector ? ` (${e.sector})` : ''} ${e.pct ? `${e.pct > 0 ? '+' : ''}%${fmt(e.pct)}` : `${num(e.amount) > 0 ? '+' : ''}${fmt(num(e.amount))}`}${t}${d}`;
    case 'storage': return `${rl(e.resource)} depodan ${fmt(e.amount)}${t}${d}`;
    case 'indicator': return `${eco?.indicators.find((i) => i.key === e.key)?.label || e.key} ${e.delta > 0 ? '+' : ''}${fmt(e.delta)}${t}${d}`;
    case 'new_activity': return `Yeni faaliyet: ${e.activity.label}${e.activity.output_resource ? ` (+${fmt(e.activity.output)} ${rl(e.activity.output_resource)})` : ''}${t}`;
  }
}

/** Ekonomi etkisi başvurularının doğrulanması (tanımsız kaynak/faaliyet/gösterge). Sunucudaki kz_validate_scenario ile aynı kurallar. */
export function econRefErrors(sc: Scenario, effects: EconEffect[] | undefined, ctx: string): string[] {
  const eco = sc.economy; if (!effects?.length) return [];
  const out: string[] = [];
  const res = new Set((eco?.resources || []).map((r) => r.key));
  const acts = new Set((eco?.activities || []).map((a) => a.key));
  for (const st of sc.stages) for (const d of Object.values(st.decisions || {})) for (const o of d?.options || []) for (const e of o.econ || []) if (e.op === 'new_activity' && e.activity?.key) acts.add(e.activity.key);
  const inds = new Set((eco?.indicators || []).map((i) => i.key));
  if (!eco) { out.push(`${ctx}: ekonomi etkisi var ama senaryoda ekonomi modeli yok`); return out; }
  for (const e of effects) {
    if ((e.op === 'capacity' || e.op === 'level' || e.op === 'efficiency') && !acts.has(e.activity)) out.push(`${ctx}: ekonomi etkisinde tanımsız faaliyet "${e.activity}"`);
    if ((e.op === 'import' || e.op === 'export' || e.op === 'demand' || e.op === 'storage') && !res.has(e.resource)) out.push(`${ctx}: ekonomi etkisinde tanımsız kaynak "${e.resource}"`);
    if (e.op === 'indicator' && !inds.has(e.key)) out.push(`${ctx}: ekonomi etkisinde tanımsız gösterge "${e.key}"`);
    if (e.op === 'new_activity' && e.activity?.output_resource && !res.has(e.activity.output_resource)) out.push(`${ctx}: yeni faaliyetin ürettiği kaynak tanımsız "${e.activity.output_resource}"`);
    out.push(...econValueErrors(e, ctx));
  }
  return out;
}

const ECON_OP_KEYS = ['capacity', 'level', 'efficiency', 'import', 'export', 'demand', 'storage', 'indicator', 'new_activity'];
const isNum = (v: any) => typeof v === 'number' && isFinite(v);

/** Ekonomi etkisinin sayısal değer denetimi. İthalat/ihracat/depo miktarları değişim olduğundan eksi olabilir (motor toplamı 0'ın altına indirmez). Sunucudaki kz_econ_value_errors ile aynı kurallar ve aynı sıra. */
export function econValueErrors(e: any, ctx: string): string[] {
  const out: string[] = [];
  const op = e?.op;
  if (!ECON_OP_KEYS.includes(op)) { out.push(`${ctx}: bilinmeyen ekonomi işlemi "${op ?? ''}"`); return out; }
  const need = op === 'capacity' || op === 'indicator' ? 'delta' : op === 'level' || op === 'efficiency' ? 'pct' : op === 'import' || op === 'export' || op === 'storage' ? 'amount' : null;
  if (need && !isNum(e[need])) out.push(`${ctx}: "${op}" etkisinde ${need} sayı olmalı`);
  if (op === 'demand' && !isNum(e.pct) && !isNum(e.amount)) out.push(`${ctx}: "demand" etkisinde pct veya amount sayı olmalı`);
  if (op === 'level' && isNum(e.pct) && e.pct < -100) out.push(`${ctx}: üretim düzeyi -%100'ün altına inemez`);
  // Negatif oran girdi yoğunluğunu artırır (ör. elektrikli araca geçişte elektrik); %100 ve üstü girdiyi sıfırlar veya eksiye düşürür.
  if (op === 'efficiency' && isNum(e.pct) && e.pct >= 100) out.push(`${ctx}: verimlilik oranı 100'den küçük olmalı`);
  if (op === 'new_activity' && (!e.activity || typeof e.activity !== 'object' || !e.activity.key || !isNum(e.activity.output) || e.activity.output < 0))
    out.push(`${ctx}: yeni faaliyetin anahtarı veya üretimi geçersiz`);
  const badInt = (v: any, min: number) => v !== undefined && v !== null && !(isNum(v) && Number.isInteger(v) && v >= min);
  if (badInt(e.delay, 0) || badInt(e.duration, 1)) out.push(`${ctx}: gecikme 0 veya pozitif, süre pozitif tam sayı olmalı`);
  return out;
}

/** Faaliyet ve talep değerlerinin denetimi (negatif veya sayı olmayan değer). Sunucuyla aynı kural. */
export function activityValueErrors(eco: any): string[] {
  const out: string[] = [];
  for (const a of Array.isArray(eco?.activities) ? eco.activities : []) {
    if (!a?.key) continue;
    const lbl = a.label || a.key;
    const bad = !isNum(a.output) || a.output < 0 || (a.capacity !== undefined && a.capacity !== null && (!isNum(a.capacity) || a.capacity < 0))
      || (a.inputs && typeof a.inputs === 'object' && Object.values(a.inputs).some((v: any) => !isNum(v) || v < 0));
    if (bad) out.push(`Ekonomi: "${lbl}" faaliyetinde negatif veya sayı olmayan değer var`);
  }
  for (const d of Array.isArray(eco?.demand) ? eco.demand : []) if (d?.resource && (!isNum(d.amount) || d.amount < 0)) out.push(`Ekonomi: "${d.resource}" talebi negatif veya sayı değil`);
  return out;
}
