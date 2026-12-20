import type { Scenario } from './types';

export const DEFAULT_INDICATORS = [
  { key: 'arz', label: 'Gıda arzı', initial: 70, weight: 1 },
  { key: 'erisim', label: 'Gıdaya erişim', initial: 70, weight: 1 },
  { key: 'ekonomi', label: 'Ekonomik denge', initial: 70, weight: 1 },
  { key: 'sureklilik', label: 'Üretim ve tedarik sürekliliği', initial: 70, weight: 1 },
  { key: 'dayaniklilik', label: 'Sistem dayanıklılığı', initial: 70, weight: 1 },
];

export const DEFAULT_CRITERIA = [
  { key: 'ortak_cikar', label: 'Ortak çıkarı gözetme', weight: 1.5 },
  { key: 'isbirligi', label: 'Diğer paydaşlarla iş birliği', weight: 1.2 },
  { key: 'kriz_yonetimi', label: 'Kriz yönetimi', weight: 1 },
  { key: 'kaynak', label: 'Kaynakların sorumlu kullanımı', weight: 1 },
  { key: 'uzun_vade', label: 'Uzun vadeli düşünme', weight: 1 },
  { key: 'diger_etki', label: 'Kararların diğer gruplara etkisi', weight: 1 },
  { key: 'butunluk', label: 'Gıda sisteminin bütünlüğüne katkı', weight: 1 },
];

export const DEFAULT_ROLES = {
  uretici: { name: 'Üretici', responsibilities: '' },
  tedarikci: { name: 'Tedarikçi', responsibilities: '' },
  isletme: { name: 'Gıda İşletmesi', responsibilities: '' },
  kamu: { name: 'Kamu', responsibilities: '' },
  tuketici: { name: 'Tüketici', responsibilities: '' },
};

export function emptyScenario(): Scenario {
  return {
    title: '',
    intro: '',
    roles: JSON.parse(JSON.stringify(DEFAULT_ROLES)),
    scoring: {
      indicators: JSON.parse(JSON.stringify(DEFAULT_INDICATORS)),
      criteria: JSON.parse(JSON.stringify(DEFAULT_CRITERIA)),
    },
    settings: {
      default_duration_sec: 300,
      approval_duration_sec: 120,
      timeout_behavior: 'none',
      approval_timeout_behavior: 'reject',
      auto_close_on_timeout: false,
    },
    stages: [],
    issues: [],
  };
}

export const TEMPLATE_TEXT = `# SİMÜLASYON: Kırılgan Zincir – Kuraklık Krizi
AMAÇ: Paydaşların gıda krizinde ortak çıkarı gözeterek karar almasını deneyimlemek.
GİRİŞ: Ülke üç yıldır süren kuraklıkla mücadele ediyor. Buğday rekoltesi %30 düştü.

## ROLLER
- Üretici: Tarımsal üretimi sürdürmek, girdi maliyetlerini yönetmek.
- Tedarikçi: Lojistik, depolama ve dağıtım zincirini yönetmek.
- Gıda İşletmesi: Gıdayı işlemek ve piyasaya sunmak.
- Kamu: Düzenleme, destek ve stok politikalarını yönetmek.
- Tüketici: Gıdaya erişim ve hane bütçesini korumak.

## AŞAMA: Kuraklığın ilk etkileri
SÜRE: 5
KRİZ: Hasat beklenenden %30 düşük. Un fiyatları iki haftada %15 arttı.
GİZLİ Üretici: Depolarınızda geçen yıldan kalan sınırlı bir stok var.
GİZLİ Kamu: Stratejik stokta iki aylık buğday bulunuyor.

### KARAR Üretici
SORU: Düşük rekolte karşısında ne yaparsınız?
- SEÇENEK: Ürünü bekletip fiyat artışını beklemek
  AÇIKLAMA: Stoku piyasaya sürmeyip daha yüksek fiyat beklenir.
  KISA VADE: Üreticinin geliri artar.
  UZUN VADE: Piyasada güven kaybı ve kıtlık algısı oluşur.
  DİĞER GRUPLARA ETKİ: Tedarikçi ve tüketici olumsuz etkilenir.
  ÜLKE: arz -5, erisim -6, ekonomi -3
  PUAN: ortak_cikar -3, isbirligi -2, uzun_vade -2
- SEÇENEK: Kamudan girdi desteği talep etmek
  AÇIKLAMA: Gübre ve mazot desteği karşılığında ürünü piyasaya sürmek.
  ÜLKE: arz +4, erisim +3, ekonomi -1
  PUAN: ortak_cikar +3, isbirligi +3, uzun_vade +2
  ONAY: Kamu
  ONAY METNİ: Üretici grubu girdi desteği talep ediyor. Onaylıyor musunuz?
  RET: alternatif 3
- SEÇENEK: Ürünü kooperatif aracılığıyla satmak
  AÇIKLAMA: Kooperatif üzerinden sabit fiyatla satış yapılır.
  ÜLKE: arz +2, erisim +2
  PUAN: ortak_cikar +2, isbirligi +2, kaynak +1
  VARSAYILAN

### KARAR Kamu
SORU: Fiyat artışına nasıl müdahale edersiniz?
- SEÇENEK: Stratejik stokları piyasaya sürmek
  ÜLKE: arz +5, erisim +4, dayaniklilik -3
  PUAN: ortak_cikar +3, kriz_yonetimi +2, uzun_vade -1
- SEÇENEK: Fiyat tavanı uygulamak
  ÜLKE: erisim +4, sureklilik -4, ekonomi -2
  PUAN: ortak_cikar +1, kriz_yonetimi +1, uzun_vade -2
- SEÇENEK: Müdahale etmeyip izlemek
  ÜLKE: erisim -4
  PUAN: kriz_yonetimi -3

### GELİŞME
EĞER Üretici 1 SEÇTİYSE (sonraki aşamada gösterilir): Pazarlarda kıtlık söylentileri yayıldı.

## AŞAMA: Lojistik darboğaz
KRİZ: Akaryakıt fiyatları arttı, nakliye maliyetleri %40 yükseldi.
...

## FİNAL
Final değerlendirmesi.
`;

// Claude/Gemini komutundaki şema örneği koddan üretilir; böylece her zaman geçerli JSON'dur
// ve içe aktarıcının (lib/scenarioImport.ts) beklediği yapıyla birebir aynıdır.
const OPT_TEXT = {
  description: 'Seçeneğin ne olduğunu anlatan 2-3 cümle',
  rationale: 'Bu kararı seçen grup neyi amaçlar, hangi çıkarını korumaya çalışır',
  implementation: 'Hangi koşullarda ve nasıl uygulanır',
  advantages: 'Sağlayacağı avantajlar',
  risks: 'Maliyetleri, riskleri ve olumsuzlukları',
  requirements: 'Uygulanması için gereken kaynak, destek veya iş birliği',
  short_term: 'Kısa vadede olabilecekler',
  long_term: 'Uzun vadede olabilecekler',
  effects_on_others: 'Diğer paydaşları nasıl etkiler',
  stability_note: 'Yalnızca yöneticinin göreceği not',
};

export const SCHEMA_EXAMPLE = {
  title: 'Simülasyon adı',
  purpose: 'Simülasyonun amacı',
  intro: 'Katılımcılar gruba katıldığında göreceği kısa karşılama metni',
  roles: Object.fromEntries(Object.entries(DEFAULT_ROLES).map(([k, v]) => [k, { name: v.name, responsibilities: 'Bu grubun sorumlulukları ve çıkarları' }])),
  scoring: { indicators: DEFAULT_INDICATORS, criteria: DEFAULT_CRITERIA },
  settings: { default_duration_sec: 300, approval_duration_sec: 120, timeout_behavior: 'none', approval_timeout_behavior: 'reject', auto_close_on_timeout: false },
  // Alt sektör ve liderlik (isteğe bağlı). Alt sektör anahtarları rol içinde benzersizdir.
  organization: {
    enabled: true, consensus_ratio: 0.5, max_active_per_role: 10,
    subsectors: {
      uretici: [{ key: 'enerji', name: 'Enerji üretimi', description: 'Alt sektörün ekranında görünen kısa tanım', profile: { activities: ['gaz_santrali'], problems: 'Temel sorunlar', dependencies: 'Bağlı olduğu kaynaklar ve aktörler' } }, { key: 'tarim', name: 'Tarımsal üretim' }],
      tedarikci: [{ key: 'lojistik', name: 'Taşımacılık' }, { key: 'depolama', name: 'Depolama' }],
      isletme: [{ key: 'restoran', name: 'Restoran ve lokantalar' }, { key: 'perakende', name: 'Market ve perakende' }],
      kamu: [{ key: 'lisans', name: 'Lisans ve izinler' }, { key: 'denetim', name: 'Denetim', represented_by: 'lisans' }],
      tuketici: [{ key: 'hane', name: 'Hane halkları' }, { key: 'dusuk_gelir', name: 'Düşük gelirli tüketiciler' }],
    },
  },
  leadership: {
    criteria: [{ key: 'muzakere', label: 'Müzakere', weight: 1.2 }, { key: 'ortak_yarar', label: 'Ortak yarar', weight: 1.5 }],
    questions: [
      { key: 'q1', criterion: 'muzakere', type: 'coktan', text: 'İki alt sektör zıt öneri getirdi. İlk adımınız?', choices: [{ text: 'Kendi görüşümü iletirim', points: 0 }, { text: 'Gerekçeleri özetler, ortak nokta ararım', points: 10 }], max_points: 10 },
      { key: 'q2', criterion: 'ortak_yarar', type: 'acik', text: 'Grubunuzun çıkarı ülke çıkarıyla çatışırsa ne yaparsınız?', max_points: 10 },
    ],
  },
  // Kaynak ekonomisi (isteğe bağlı). Kaynağı olmayan her değer "assumption": true ile işaretlenir.
  economy: {
    reference_year: 2023, note: 'Değerlerin nereden geldiğini ve hangilerinin varsayım olduğunu açıklayan not',
    resources: [{ key: 'elektrik', label: 'Elektrik', unit: 'TWh' }, { key: 'dogalgaz', label: 'Doğal gaz', unit: 'milyar m³' }, { key: 'su_ham', label: 'Ham su', unit: 'milyar m³' }],
    indicators: [
      { key: 'nufus', label: 'Nüfus', group: 'nufus', unit: 'kişi', value: 85372377, source: 'TÜİK ADNKS 2023', year: 2023 },
      { key: 'karbon_maliyeti', label: 'Karbon maliyeti', group: 'cevre', unit: 'endeks', value: 1, assumption: true, note: 'Simülasyon varsayımı' },
    ],
    activities: [{ key: 'gaz_santrali', label: 'Doğal gaz santralleri', role: 'uretici', subsector: 'enerji', output_resource: 'elektrik', output: 70, capacity: 90, inputs: { dogalgaz: 14, su_ham: 0.2 }, co2: 30, water_withdrawal: 0.2, water_consumption: 0.1, source: 'Kaynak adı', assumption: false }],
    demand: [{ resource: 'elektrik', sector: 'hane', amount: 70 }],
    imports: { dogalgaz: 14 }, exports: {}, storage: {},
  },
  stages: [
    {
      key: 's0', title: 'Başlangıç: ülkenin ve krizin tanıtımı', type: 'intro', public_text: 'Ülke, gıda sistemi ve krizin ayrıntılı tanıtımı; simülasyonun işleyişi',
      private_info: { uretici: 'Bu grubun başlangıçtaki özel durumu' }, decisions: {}, conditional_texts: [],
    },
    {
      key: 's1', title: '1. kriz aşamasının başlığı', type: 'decision', duration_sec: 420,
      econ_effects: [{ op: 'import', resource: 'dogalgaz', amount: -3, duration: 1, note: 'Krizin kaynak etkisi (ithalat azalması eksi değerle yazılır)' }],
      public_text: 'Tüm katılımcıların göreceği kriz gelişmesi',
      private_info: { kamu: 'Yalnızca Kamu grubunun göreceği bilgi' },
      decisions: {
        uretici: {
          prompt: 'Üretici grubuna sorulan karar sorusu',
          governance: { affected: ['tedarikci', 'tuketici'], consulted: ['kamu'], mode: 'onayli', note: 'Kararın kimleri etkilediği' },
          options: [
            { key: 's1_uretici_1', title: 'Seçenek 1', ...OPT_TEXT, country_effects: { arz: -3, ekonomi: 2 }, group_scores: { ortak_cikar: -2 }, approval: null, default: true,
              details: { cost: 1.5, duration_periods: 1, resource_need: 'Gereken kaynak', capacity_effect: 'Kapasiteye etkisi', energy_water: 'Enerji ve su ihtiyacı', environment: 'Çevre etkisi', uncertainty: 'Belirsizlikler' },
              econ: [{ op: 'level', activity: 'gaz_santrali', pct: 10 }, { op: 'import', resource: 'dogalgaz', amount: 2, duration: 1 }, { op: 'indicator', key: 'karbon_maliyeti', delta: 0.2, delay: 1 }] },
            { key: 's1_uretici_2', title: 'Seçenek 2', ...OPT_TEXT, country_effects: { arz: 3, dayaniklilik: 2 }, group_scores: { isbirligi: 3 },
              approval: { required_roles: ['kamu'], request_text: 'Kamudan istenen onayın metni', on_reject: { type: 'fallback', option_key: 's1_uretici_3' } } },
            { key: 's1_uretici_3', title: 'Seçenek 3', ...OPT_TEXT, country_effects: { sureklilik: 2 }, group_scores: { kaynak: 2 }, approval: null },
          ],
        },
      },
      conditional_texts: [],
    },
    {
      key: 's2', title: '2. kriz aşamasının başlığı', type: 'decision', duration_sec: 420, public_text: 'Önceki aşamadan sonra krizin aldığı yeni biçim', private_info: {},
      decisions: {
        kamu: {
          prompt: 'Kamuya sorulan karar sorusu',
          options: [
            { key: 's2_kamu_1', title: 'Seçenek 1', ...OPT_TEXT, country_effects: { erisim: 2 }, group_scores: { kriz_yonetimi: 2 }, approval: null },
            { key: 's2_kamu_2', title: 'Seçenek 2', ...OPT_TEXT, country_effects: { ekonomi: -2 }, group_scores: { uzun_vade: 3 }, approval: null },
            { key: 's2_kamu_3', title: 'Seçenek 3 (yalnızca üretici 1. aşamada Seçenek 2’yi seçtiyse açılır)', ...OPT_TEXT, country_effects: { dayaniklilik: 3 }, group_scores: { isbirligi: 2 }, approval: null,
              available_when: { stage_key: 's1', role: 'uretici', option_key: 's1_uretici_2' } },
          ],
        },
      },
      conditional_texts: [
        { when: { stage_key: 's1', role: 'uretici', option_key: 's1_uretici_1' }, text: 'Herkesin göreceği gelişme', effects: { arz: -2 } },
        { when: { stage_key: 's1', role: 'uretici', option_key: 's1_uretici_2' }, text: 'Yalnızca Kamu ve Tüketici gruplarının göreceği gelişme', audience: ['kamu', 'tuketici'] },
      ],
    },
    { key: 's9', title: 'Final: sonuçların değerlendirilmesi', type: 'final', public_text: 'Kapanış ve değerlendirme metni', private_info: {}, decisions: {}, conditional_texts: [] },
  ],
  issues: [{ severity: 'uyari', message: 'Kurgudaki eksik veya çelişkili nokta', suggestion: 'Önerilen düzeltme', stage_key: 's1' }],
};

export const CLAUDE_PROMPT = `Aşağıdaki simülasyon kurgusunu "Kırılgan Zincir" platformunun JSON biçimine dönüştür.
Yanıt olarak YALNIZCA geçerli bir JSON nesnesi ver; öncesine veya sonrasına açıklama yazma.

ZORUNLU YAPI (alan adlarını aynen kullan, yeni alan uydurma):
- En üstte: title, purpose, intro, roles, scoring, settings, stages, issues.
- "stages" ZORUNLUDUR ve boş olamaz. Sıra: önce "type":"intro" bir başlangıç bölümü (ülke, gıda sistemi, kriz ve işleyiş; karar yok), sonra "type":"decision" kriz aşamaları (en az 4; sayıyı kurgu belirler, her aşamanın kendine özgü gelişmesi ve karar problemi olsun), en sonda "type":"final" değerlendirme bölümü (karar yok).
- Rol anahtarları sabittir ve küçük harf, Türkçe karaktersiz yazılır: uretici, tedarikci, isletme, kamu, tuketici. ("Üretici" gibi görünen adlar yalnızca "name" alanında yer alır.)
- "decisions" bir nesnedir: anahtar rol, değer {"prompt": "...", "options": [...]}. Her kriz aşamasında beş rolün her biri için en az 3 seçenek yaz. Seçenekler birbirinin tekrarı olmasın; gerçek ikilemler içersin (ör. kısa vadede kazanç / uzun vadede kayıp, tüketiciyi koruyup bütçeye yük, grubun çıkarı / tedarik zincirinde yeni sorun). Hiçbir seçeneği açıkça "doğru" ya da "yanlış" gösterme.
- Seçenek anahtarı biçimi: <aşama anahtarı>_<rol>_<sıra>, ör. s1_uretici_1. Anahtarlar benzersiz olmalı.
- Her seçenekte katılımcının göreceği ayrıntılar: description, rationale (amaç ve korunan çıkar), implementation (koşullar ve uygulama), advantages, risks (maliyet, risk, olumsuzluk), requirements (gereken kaynak/destek/iş birliği), short_term, long_term, effects_on_others. Yalnızca yöneticinin göreceği: stability_note. Puanlar: country_effects, group_scores. Ve approval.
- country_effects yalnızca şu göstergeleri kullanır (-10..+10 tam sayı): ${DEFAULT_INDICATORS.map((i) => i.key).join(', ')}.
- group_scores yalnızca şu ölçütleri kullanır (-5..+5 tam sayı): ${DEFAULT_CRITERIA.map((c) => c.key).join(', ')}.
- "approval" yalnızca başka bir grubun yetkisini, kaynağını veya sorumluluğunu GERÇEKTEN gerektiren seçeneklerde doldurulur; diğerlerinde null. on_reject.type: fallback (option_key aynı karardaki başka bir seçenek), revote veya no_effect. Bir grup kendi kararını onaylayamaz.
- Ortak bilgiyi public_text'e, yalnızca bir grubun görmesi gereken bilgiyi private_info'ya yaz.
- Kararların birbirini etkilemesi için: (1) conditional_texts ile SONRAKİ aşamalara gelişme ekle; "when" önceki aşamadaki gerçek bir seçenek anahtarına işaret eder. "audience" verilirse gelişme yalnızca o gruplara gizli gösterilir; "effects" verilirse koşul gerçekleştiğinde aşama açılırken ülke göstergelerine bir kez uygulanır. (2) Bir seçeneğe "available_when" eklenirse o seçenek yalnızca belirtilen önceki karar alındıysa görünür; her kararda koşulsuz en az 2 seçenek kalmalı.
- Kurguda eksik, çelişkili veya belirsiz bir nokta görürsen uydurma; "issues" listesine ekle.

ALT SEKTÖR, LİDERLİK VE KAYNAK EKONOMİSİ (kurguda bu yapı varsa doldur; yoksa bu üç alanı hiç yazma):
- "organization": enabled true; consensus_ratio 0..1 (ortak karar için gereken alt sektör desteği oranı); max_active_per_role (ana aktör başına en çok katılımcı, varsayılan 10).
  subsectors: her rol için alt sektör listesi {key, name, description, profile:{activities, problems, dependencies}}. key rol içinde benzersiz, küçük harf ve Türkçe karaktersiz.
  Bir rolde alt sektör sayısı max_active_per_role'dan fazlaysa, fazla olanlara "represented_by": "<aynı roldeki başka alt sektörün key'i>" yaz (temsil eden alt sektörün kendisi temsil edilmiş olamaz).
- "leadership": criteria [{key,label,weight}] ve questions [{key, criterion, type:"coktan"|"acik", text, choices:[{text, points}], max_points}]. Çoktan seçmeli sorularda tek doğru cevap gibi görünen seçenek yazma; puanlar liderlik davranışını yansıtsın.
- Seçeneklerde "details": cost (sayı, simülasyon birimi), duration_periods (tam sayı), resource_need, capacity_effect, energy_water, environment, uncertainty. Bir karar için "governance": affected, consulted (rol listeleri), mode (tek | onayli | uzlasi), note. Her kararda en fazla bir seçenekte "default": true (süre dolunca uygulanır).
- "economy": resources [{key,label,unit}], indicators [{key,label,group(nufus|ekonomi|enerji|su|gida|cevre),unit,value,source,year}] ve activities [{key,label,role,subsector,output_resource,output,capacity,inputs:{kaynak:miktar},co2,water_withdrawal,water_consumption,wastewater,...}], demand [{resource,sector,amount}], imports, exports.
  GERÇEK VERİ KURALI: Kaynağını bilmediğin hiçbir sayıyı gerçek veri gibi yazma. Kaynağı olan göstergeye "source" ve "year" yaz; olmayanlara "assumption": true ve "note" ekle. Kaynak uydurma.
  Başlangıçta her kaynağın arzı (üretim + ithalat) talebe ve girdilere yetmeli; açık yalnızca krizlerle ve kararlarla oluşmalı.
- Ekonomi etkileri ("econ" seçeneklerde, "econ_effects" aşamalarda): {op, ...}. op yalnızca şunlardan biri: capacity (activity, delta), level (activity, pct; -100'den küçük olamaz), efficiency (activity, input, pct; 100'den küçük olmalı, eksi değer girdi yoğunluğunu artırır), import / export / storage (resource, amount; eksi değer azalma demektir), demand (resource, sector, pct veya amount), indicator (key, delta), new_activity (activity: tam faaliyet nesnesi). İsteğe bağlı delay (0 veya pozitif tam sayı: kaç dönem sonra başlar) ve duration (pozitif tam sayı: kaç dönem sürer; yoksa kalıcı). Başvurulan activity, resource ve key ekonomi bölümünde tanımlı olmalı.
- Tüm metinler Türkçe olsun. JSON içinde yorum, sondaki virgül veya akıllı tırnak (“ ”) kullanma.

ŞEMA ÖRNEĞİ (yapıyı gösterir; içerikleri kurgudan üret):
${JSON.stringify(SCHEMA_EXAMPLE, null, 1)}

KURGU:
`;
