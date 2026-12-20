// Kaynak ve üretim ekonomisi motoru testleri (lib/economy.ts). tests/run.ts içinden çağrılır.
import { computeEconomy, nextRisks, withDeltas, econRefErrors, econValueErrors, COMPUTED, type EconEvent } from '../lib/economy';
import { readFileSync } from 'fs';
import { normalizeScenario, validateScenario } from '../lib/scenario';
import type { Economy } from '../lib/types';

export function ekonomiTestleri(ok: (c: any, m: string) => void) {
  // Küçük, elle hesaplanabilir model: elektrik ← gaz; su arıtma ← ham su + elektrik; tarım ← su + gübre; gıda işleme ← tarım ürünü + elektrik
  const eco: Economy = {
    reference_year: 2023, note: 'test',
    resources: [
      { key: 'elektrik', label: 'Elektrik', unit: 'TWh' }, { key: 'dogalgaz', label: 'Doğal gaz', unit: 'bcm' },
      { key: 'su_ham', label: 'Ham su', unit: 'bcm' }, { key: 'su', label: 'Arıtılmış su', unit: 'bcm' },
      { key: 'urun', label: 'Tarım ürünü', unit: 'Mt' }, { key: 'gida', label: 'Gıda', unit: 'Mt' }, { key: 'gubre', label: 'Gübre', unit: 'Mt' },
    ],
    indicators: [
      { key: 'elektrik_dengesi', label: 'Elektrik dengesi', group: 'enerji', unit: 'TWh', value: 0, assumption: true },
      { key: 'su_cekimi', label: 'Su çekimi', group: 'su', unit: 'bcm', value: 0, assumption: true },
      { key: 'su_tuketimi', label: 'Su tüketimi', group: 'su', unit: 'bcm', value: 0, assumption: true },
      { key: 'su_kirliligi', label: 'Arıtılmamış deşarj', group: 'su', unit: 'bcm', value: 0, assumption: true },
      { key: 'co2', label: 'CO₂', group: 'cevre', unit: 'Mt', value: 0, assumption: true },
      { key: 'hava_diger', label: 'Diğer kirleticiler', group: 'cevre', unit: 'kt', value: 0, assumption: true },
      { key: 'gida_fiyat_endeksi', label: 'Gıda fiyat endeksi', group: 'gida', unit: '', value: 100, assumption: true },
      { key: 'disa_bagimlilik', label: 'Dışa bağımlılık', group: 'ekonomi', unit: '%', value: 0, assumption: true },
      { key: 'nufus', label: 'Nüfus', group: 'nufus', unit: 'kişi', value: 85372377, source: 'TÜİK 2023', year: 2023 },
    ],
    activities: [
      { key: 'gaz_santrali', label: 'Gaz santrali', sector: 'enerji', output_resource: 'elektrik', output: 100, capacity: 120, inputs: { dogalgaz: 20 }, co2: 40, air_other: 5, water_consumption: 1, land: 10, production_cost: 50 },
      { key: 'aritma', label: 'Su arıtma', sector: 'su', output_resource: 'su', output: 10, inputs: { su_ham: 11, elektrik: 10 }, water_consumption: 0.5, wastewater: 0, production_cost: 10 },
      { key: 'tarim', label: 'Tarım', sector: 'tarim', output_resource: 'urun', output: 50, inputs: { su_ham: 40, gubre: 5 }, water_consumption: 30, wastewater: 4, land: 200, production_cost: 40 },
      { key: 'isleme', label: 'Gıda işleme', sector: 'gida_isleme', output_resource: 'gida', output: 40, inputs: { urun: 50, elektrik: 20, su: 2 }, wastewater: 1, solid_waste: 3, recycled: 1, production_cost: 60 },
    ],
    demand: [
      { resource: 'elektrik', sector: 'hane', amount: 70 }, { resource: 'su', sector: 'hane', amount: 8 }, { resource: 'gida', sector: 'hane', amount: 40 },
    ],
    imports: { dogalgaz: 20, gubre: 5 },
    import_prices: { dogalgaz: 2, gubre: 3 },
    storage: {},
  };
  const s0 = computeEconomy(eco, [], 0)!;
  const R0 = (k: string) => s0.resources.find((r) => r.key === k)!;
  ok(R0('su_ham').supply === 0 && R0('su_ham').ratio === 0 && R0('su').balance < 0, 'ekonomi: doğal kaynak (ham su) arzı yoksa arıtma duruyor ve su açığı oluşuyor');
  const R = (s: any, k: string) => s.resources.find((r: any) => r.key === k);
  const I = (s: any, k: string) => s.indicators.find((r: any) => r.key === k);
  const A = (s: any, k: string) => s.activities.find((r: any) => r.key === k);
  // Doğal kaynak olarak ham su arzı yoksa açık verir; testte ham su doğal arz olarak eklenir
  eco.imports!.su_ham = 51; // (doğal kaynak arzı; aşağıda gerçek fikstürde "su_kaynagi" faaliyeti kullanılır)
  const s1 = computeEconomy(eco, [], 0)!;
  ok(R(s1, 'su_ham').balance === 0 && R(s1, 'su_ham').demand === 51, 'ekonomi: ham su talebi faaliyet girdilerinden (11+40) hesaplanır ve arz tanımlanınca denge 0');
  ok(R(s1, 'elektrik').balance === 0 && R(s1, 'su').balance === 0 && R(s1, 'gida').balance === 0, 'ekonomi: başlangıçta elektrik, su ve gıda dengede');
  ok(I(s1, 'su_cekimi').value === 51 && I(s1, 'su_tuketimi').value === 31.5 && I(s1, 'su_kirliligi').value === 5, 'ekonomi: su çekimi (51), su tüketimi (31,5) ve arıtılmamış deşarj (5) ayrı hesaplanır');
  ok(I(s1, 'co2').value === 40 && I(s1, 'hava_diger').value === 5, 'ekonomi: CO₂ ve diğer hava kirleticileri ayrı');
  ok(I(s1, 'nufus').value === 85372377 && I(s1, 'nufus').computed === false, 'ekonomi: hesaplanmayan gösterge başlangıç değerini korur');
  ok(Math.abs(I(s1, 'gida_fiyat_endeksi').value - 100) < 0.01, 'ekonomi: dengede gıda fiyat endeksi 100');

  // Kriz: gaz ithalatı %50 düşer → elektrik açığı → arıtma ve gıda işleme düşer (zincirleme)
  const kriz: EconEvent[] = [{ period: 1, effects: [{ op: 'import', resource: 'dogalgaz', amount: -10 }], source: 'kriz', label: 'Gaz kesintisi' }];
  const k0 = computeEconomy(eco, kriz, 0)!;
  ok(R(k0, 'elektrik').balance === 0, 'ekonomi: kriz etkisi kendi döneminden önce uygulanmaz');
  const k1 = computeEconomy(eco, kriz, 1)!;
  ok(A(k1, 'gaz_santrali').output === 50 && A(k1, 'gaz_santrali').limited_by === 'dogalgaz', 'ekonomi: gaz açığı santral üretimini yarıya indirir');
  ok(R(k1, 'elektrik').balance < 0 && R(k1, 'elektrik').ratio < 1, 'ekonomi: elektrik açığı oluşur');
  ok(A(k1, 'aritma').limited_by === 'elektrik' && A(k1, 'isleme').output < 40 && ['elektrik', 'su'].includes(A(k1, 'isleme').limited_by), 'ekonomi: elektrik açığı su arıtmayı, o da gıda işlemeyi düşürür (zincir)');
  ok(R(k1, 'gida').balance < 0, 'ekonomi: zincirin sonunda gıda açığı');
  ok(I(k1, 'gida_fiyat_endeksi').value > 100, 'ekonomi: gıda açığında fiyat endeksi yükselir');
  ok(k1.chains.some((c) => c.from === 'dogalgaz' && c.to === 'gaz_santrali') && k1.chains.some((c) => c.from === 'elektrik' && c.to === 'aritma') && k1.chains.some((c) => c.to === 'isleme'), 'ekonomi: zincirleme etki kayıtları (gaz → santral, elektrik → arıtma, → gıda işleme)');
  ok(I(k1, 'co2').value === 20, 'ekonomi: üretim düşünce CO₂ orantılı düşer');
  ok(Math.abs(withDeltas(k1, s1)!.indicators.find((i) => i.key === 'co2')!.delta - -20) < 0.01, 'ekonomi: önceki döneme göre değişim (CO₂ −20)');

  // Yatırım: yenilenebilir santral 2 dönem sonra devreye girer; otomatik yatırım yok, yalnızca karar etkisiyle
  const yatirim: EconEvent[] = [...kriz, { period: 1, role: 'kamu', option_key: 'ges', label: 'GES yatırımı', effects: [{ op: 'new_activity', delay: 2, activity: { key: 'ges', label: 'Güneş santrali', sector: 'enerji', output_resource: 'elektrik', output: 60, renewable: true, inputs: {}, land: 30, investment_cost: 90 } }] }];
  const y1 = computeEconomy(eco, yatirim, 1)!, y2 = computeEconomy(eco, yatirim, 2)!, y3 = computeEconomy(eco, yatirim, 3)!;
  ok(!A(y1, 'ges') && !A(y2, 'ges') && A(y3, 'ges')?.output === 60, 'ekonomi: yatırım karar döneminden 2 dönem sonra devreye girer');
  ok(y1.investments[0]?.ready === false && y3.investments[0]?.ready === true && y1.investments[0]?.ready_period === 3, 'ekonomi: yatırım durumu (hazır olacağı dönem 3)');
  ok(R(y3, 'elektrik').balance > R(y2, 'elektrik').balance, 'ekonomi: yatırım sonrası elektrik dengesi iyileşir');
  ok(nextRisks(eco, yatirim, 2).some((t) => t.includes('Güneş santrali') && t.includes('devreye')), 'ekonomi: sonraki dönem riskleri yatırımın devreye girişini bildirir');
  ok(nextRisks(eco, kriz, 1).some((t) => t.startsWith('Elektrik')), 'ekonomi: sonraki dönem riskleri süren elektrik açığını bildirir');

  // Açık otomatik kapanmaz: ithalat ancak kararla eklenir ve dışa bağımlılığı artırır
  const ithal: EconEvent[] = [...kriz, { period: 1, effects: [{ op: 'import', resource: 'elektrik', amount: 30, duration: 1 }], label: 'Elektrik ithalatı' }];
  const i1 = computeEconomy(eco, ithal, 1)!, i2 = computeEconomy(eco, ithal, 2)!;
  ok(I(i1, 'disa_bagimlilik').value > I(k1, 'disa_bagimlilik').value, 'ekonomi: ithalat dışa bağımlılığı artırır');
  ok(R(i2, 'elektrik').imports === 0, 'ekonomi: süreli ithalat süresi bitince kalkar');
  ok(nextRisks(eco, ithal, 1).some((t) => t.includes('geçici ithalat')), 'ekonomi: geçici ithalatın bitişi risk olarak bildirilir');

  // Verimlilik: tarımda damla sulama su girdisini %25 azaltır
  const verim = computeEconomy(eco, [{ period: 0, effects: [{ op: 'efficiency', activity: 'tarim', input: 'su_ham', pct: 25 }] }], 0)!;
  ok(I(verim, 'su_cekimi').value === 41 && R(verim, 'su_ham').balance === 10, 'ekonomi: verimlilik etkisi su çekimini azaltır (51 → 41)');
  // Gösterge etkisi
  const gst = computeEconomy(eco, [{ period: 0, effects: [{ op: 'indicator', key: 'nufus', delta: 1000 }] }], 0)!;
  ok(I(gst, 'nufus').value === 85373377, 'ekonomi: gösterge etkisi eklenir');
  ok(computeEconomy(undefined, [], 0) === null, 'ekonomi: ekonomi modeli olmayan senaryoda hesap yapılmaz (eski senaryolar etkilenmez)');

  // Doğrulama: tanımsız başvurular
  const sc = normalizeScenario({ economy: eco, stages: [{ key: 'a', title: 'A', public_text: 'x', econ_effects: [{ op: 'import', resource: 'yok', amount: 1 }], decisions: { kamu: { options: [
    { key: 'k1', title: 'K1', econ: [{ op: 'capacity', activity: 'olmayan', delta: 3 }, { op: 'indicator', key: 'yok_gosterge', delta: 1 }] },
    { key: 'k2', title: 'K2', econ: [{ op: 'new_activity', activity: { key: 'x', label: 'X', output_resource: 'plazma', output: 1 } }] }, { key: 'k3', title: 'K3', econ: [{ op: 'level', activity: 'x', pct: 10 }] }] } } }] });
  const iss = validateScenario(sc).filter((i) => i.severity === 'hata').map((i) => i.message);
  ok(iss.some((m) => m.includes('tanımsız faaliyet "olmayan"')), 'doğrulama: tanımsız faaliyet hata verir');
  ok(iss.some((m) => m.includes('tanımsız gösterge "yok_gosterge"')), 'doğrulama: tanımsız ekonomi göstergesi hata verir');
  ok(iss.some((m) => m.includes('tanımsız kaynak "yok"')), 'doğrulama: kriz etkisinde tanımsız kaynak hata verir');
  ok(iss.some((m) => m.includes('"plazma"')), 'doğrulama: yeni faaliyetin tanımsız kaynağı hata verir');
  ok(!iss.some((m) => m.includes('tanımsız faaliyet "x"')), 'doğrulama: kararla eklenen faaliyete başka seçenekten başvurulabilir');
  ok(econRefErrors(normalizeScenario({ stages: [] }), [{ op: 'import', resource: 'su', amount: 1 }], 'x')[0]?.includes('ekonomi modeli yok'), 'doğrulama: ekonomi modeli yokken etki tanımlanamaz');
  const org = normalizeScenario({ organization: { enabled: true, subsectors: { kamu: [{ key: 'a', name: 'A' }, { key: 'a', name: '' }] } }, stages: [{ key: 's', title: 'S', public_text: 'x' }] });
  const oi = validateScenario(org).filter((i) => i.severity === 'hata').map((i) => i.message);
  ok(oi.some((m) => m.includes('alt sektör anahtarı tekrarlanıyor')) && oi.some((m) => m.includes('alt sektör adı boş')), 'doğrulama: alt sektör anahtar tekrarı ve boş ad hata verir');
  ok(normalizeScenario({ stages: [{ key: 's', title: 'S', decisions: { kamu: { governance: { affected: ['uretici', 'yok'], mode: 'uzlasi' }, options: [{ key: 'o', title: 'O', details: { cost: 5, environment: 'az' }, econ: [{ op: 'zzz' }, { op: 'level', activity: 'a', pct: '5' }] }] } } }] })
    .stages[0].decisions!.kamu!.options[0].econ?.length === 1, 'normalizasyon: bilinmeyen ekonomi etkisi atılır, sayılar dönüştürülür');
  // --- Son teslim: ekonomi değer kuralları ---
  ok(econValueErrors({ op: 'import', resource: 'x', amount: -3 }, 'c').length === 0, 'değer: eksi ithalat (azalma) geçerlidir');
  ok(econValueErrors({ op: 'efficiency', activity: 'a', input: 'x', pct: -250 }, 'c').length === 0 && econValueErrors({ op: 'efficiency', activity: 'a', input: 'x', pct: 100 }, 'c').length === 1, 'değer: verimlilik oranı 100 ve üstü reddedilir, eksi oran (yoğunluk artışı) geçerli');
  ok(econValueErrors({ op: 'level', activity: 'a', pct: -101 }, 'c').length === 1 && econValueErrors({ op: 'capacity', activity: 'a', delta: 'x' }, 'c').length === 1, 'değer: -%100 altı düzey ve sayı olmayan değer reddedilir');
  ok(econValueErrors({ op: 'storage', resource: 'x', amount: 1, delay: 1.5 }, 'c').length === 1 && econValueErrors({ op: 'storage', resource: 'x', amount: 1, duration: 0 }, 'c').length === 1, 'değer: gecikme ve süre tam sayı, süre en az 1');
  ok(econValueErrors({ op: 'yok' }, 'c')[0]?.includes('bilinmeyen'), 'değer: bilinmeyen işlem reddedilir');

  // --- Konferans kurgusu: göstergelerin kaynak / varsayım / model ayrımı ---
  const kk = normalizeScenario(JSON.parse(readFileSync(new URL('./fixtures/konferans-kurgu.json', import.meta.url), 'utf8')));
  const ke = kk.economy!; const kb0 = computeEconomy(ke, [], 0)!;
  const tag = (i: any) => (i.key in COMPUTED ? 'model' : i.assumption ? 'varsayim' : i.source ? 'kaynakli' : 'yok');
  ok(ke.indicators.every((i) => tag(i) !== 'yok'), 'göstergeler: her gösterge model, varsayım veya kaynaklı olarak etiketli');
  ok(ke.indicators.filter((i) => tag(i) === 'kaynakli').every((i) => i.source && i.year), 'göstergeler: kaynaklı her değerin kaynağı ve yılı var');
  const srcModel = ke.indicators.filter((i) => i.key in COMPUTED && i.source && !i.assumption);
  ok(srcModel.length >= 2 && srcModel.every((i) => Math.abs((kb0.indicators.find((x) => x.key === i.key)?.value ?? NaN) - i.value) <= Math.abs(i.value) * 0.01),
    `göstergeler: kaynaklı başlangıç değeri olan model göstergeleri başlangıçta kaynakla aynı (${srcModel.map((i) => i.key).join(', ')})`);
  ok(kb0.resources.every((r) => Math.abs(r.balance) < 1e-6), 'konferans kurgusu: başlangıçta her kaynağın dengesi 0');
  const yen = kb0.indicators.find((x) => x.key === 'yenilenebilir_payi')?.value ?? 0;
  ok(yen > 40 && yen < 44, `konferans kurgusu: yenilenebilir payı Ember 2023 (fosil %58) ile tutarlı (${yen.toFixed(1)})`);
}
