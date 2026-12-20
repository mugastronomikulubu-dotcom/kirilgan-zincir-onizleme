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
  stages: [
    {
      key: 's0', title: 'Başlangıç: ülkenin ve krizin tanıtımı', type: 'intro', public_text: 'Ülke, gıda sistemi ve krizin ayrıntılı tanıtımı; simülasyonun işleyişi',
      private_info: { uretici: 'Bu grubun başlangıçtaki özel durumu' }, decisions: {}, conditional_texts: [],
    },
    {
      key: 's1', title: '1. kriz aşamasının başlığı', type: 'decision', duration_sec: 420,
      public_text: 'Tüm katılımcıların göreceği kriz gelişmesi',
      private_info: { kamu: 'Yalnızca Kamu grubunun göreceği bilgi' },
      decisions: {
        uretici: {
          prompt: 'Üretici grubuna sorulan karar sorusu',
          options: [
            { key: 's1_uretici_1', title: 'Seçenek 1', ...OPT_TEXT, country_effects: { arz: -3, ekonomi: 2 }, group_scores: { ortak_cikar: -2 }, approval: null },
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
- Tüm metinler Türkçe olsun. JSON içinde yorum, sondaki virgül veya akıllı tırnak (“ ”) kullanma.

ŞEMA ÖRNEĞİ (yapıyı gösterir; içerikleri kurgudan üret):
${JSON.stringify(SCHEMA_EXAMPLE, null, 1)}

KURGU:
`;
