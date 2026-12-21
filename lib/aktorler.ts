// Katılımcı arayüzünün açıklayıcı metinleri: aktör karşılamaları, kaynak açıklamaları, kavram sözlüğü.
// Yalnızca arayüz metnidir: senaryo içeriğini, karar kurallarını, puanlamayı ve yetkileri DEĞİŞTİRMEZ.
// Aktör adları senaryodan gelir (role_names); burada yalnızca rol anahtarlarına göre yol gösterici açıklama tutulur.
import type { Role } from './types';

export interface ActorGuide {
  /** "Sen bu simülasyonda {ad} aktörünün bir parçasısın." cümlesinden sonra gelen görev cümlesi. */
  mission: string;
  /** Zincirdeki yeri, tek cümle. */
  place: string;
  /** Bu aktörün kararlarında özellikle dikkat etmesi gereken şeyler. */
  focus: string[];
  /** İzlemesi gereken kaynak anahtarları (ekonomi modelindeki resources.key). */
  resources: string[];
  /** Kararlarından en çok etkilenen aktörler. */
  affects: Role[];
  /** En çok bağımlı olduğu aktörler. */
  dependsOn: Role[];
}

export const ACTOR_GUIDE: Record<Role, ActorGuide> = {
  uretici: {
    mission: 'Görevin, enerji, su, tarım ve hammadde üretimini krizlere rağmen sürdürmenin yolunu aramak; bunu yaparken çevreyi ve diğer aktörlerin ihtiyacını gözetmek.',
    place: 'Zincirin ilk halkasısın: elektriği, suyu, bitkisel ve hayvansal ürünü, gübreyi ve hammaddeyi sen üretiyorsun.',
    focus: ['Üretim kapasitesi ve maliyet', 'Su ve enerji kullanımı', 'Emisyon ve çevresel etki'],
    resources: ['elektrik', 'su_ham', 'tarim_urunu', 'hayvansal_urun', 'gubre'],
    affects: ['tedarikci', 'isletme', 'tuketici'],
    dependsOn: ['kamu', 'tedarikci'],
  },
  tedarikci: {
    mission: 'Görevin, üretilenin zamanında ve bozulmadan yerine ulaşmasını sağlamak: şebeke, taşıma ve soğuk zincir kesintiye uğramamalı.',
    place: 'Zincirin bağlantı halkasısın: elektrik iletimi, lojistik ve soğuk zincir senin elinde.',
    focus: ['Taşıma ve depolama kapasitesi', 'Yakıt ve elektrik ihtiyacı', 'Gıda kaybı ve gecikmeler'],
    resources: ['lojistik', 'soguk_depo', 'yakit', 'elektrik'],
    affects: ['isletme', 'tuketici', 'uretici'],
    dependsOn: ['uretici', 'kamu'],
  },
  isletme: {
    mission: 'Görevin, ham ürünü güvenli ve erişilebilir gıdaya dönüştürmeyi sürdürmek; girdi kıtlığında üretimi ve fiyatı dengede tutmak.',
    place: 'Zincirin dönüştürme halkasısın: gıda işleme, ambalaj ve gıda hizmetleri senin alanın.',
    focus: ['Girdi (ürün, ambalaj, enerji, su) bulunabilirliği', 'Gıda arzı ve fiyatı', 'İsraf ve kayıp'],
    resources: ['gida', 'tarim_urunu', 'hayvansal_urun', 'ambalaj', 'su'],
    affects: ['tuketici'],
    dependsOn: ['uretici', 'tedarikci'],
  },
  kamu: {
    mission: 'Görevin, enerji ve su kaynaklarının yönetiminde toplumsal faydayı gözeten kararların geliştirilmesine katkı sunmak; kuralları koymak ve krizde dengeyi korumak.',
    place: 'Zincirin düzenleyici halkasısın: izin, denetim, su yönetimi, sosyal destek ve kriz yönetimi senin sorumluluğunda.',
    focus: ['Toplumsal fayda ve adalet', 'Su ve enerji güvenliği', 'Bütçe ve uzun vadeli dayanıklılık'],
    resources: ['su', 'su_ham', 'elektrik', 'gida'],
    affects: ['uretici', 'tedarikci', 'isletme', 'tuketici'],
    dependsOn: ['uretici'],
  },
  tuketici: {
    mission: 'Görevin, hanelerin gıdaya, suya ve enerjiye erişimini savunmak; tüketim davranışının krizdeki gücünü ortak karara taşımak.',
    place: 'Zincirin son ve en kalabalık halkasısın: haneleri, alım gücünü ve gündelik tüketimi temsil ediyorsun.',
    focus: ['Gıdaya erişim ve fiyat', 'Su ve enerji faturası', 'Kırılgan grupların korunması'],
    resources: ['gida', 'su', 'elektrik'],
    affects: ['isletme', 'kamu', 'uretici'],
    dependsOn: ['uretici', 'tedarikci', 'isletme', 'kamu'],
  },
};

/** Kaynakların sade dilde açıklaması. Anahtar senaryoda yoksa genel açıklama kullanılır. */
export const RESOURCE_GUIDE: Record<string, { what: string; why: string; icon: string }> = {
  elektrik: { icon: 'simsek', what: 'Ülkede bir yılda üretilen ve kullanılan elektrik enerjisi.', why: 'Açık oluşursa sanayi, gıda işleme, su arıtma ve soğuk zincirde kesinti başlar.' },
  dogalgaz: { icon: 'simsek', what: 'Isınma, elektrik ve gübre üretiminde kullanılan doğal gaz.', why: 'Gaz açığı hem elektrik üretimini hem gübreyi, dolayısıyla tarımı zorlar.' },
  komur: { icon: 'simsek', what: 'Santrallerde ve sanayide yakılan kömür.', why: 'Arz güvenliği sağlar ama emisyonu ve su kullanımını artırır.' },
  yakit: { icon: 'tedarikci', what: 'Taşımacılıkta ve tarım makinelerinde kullanılan akaryakıt.', why: 'Yakıt sıkıntısı lojistiği ve hasadı yavaşlatır.' },
  su_ham: { icon: 'damla', what: 'Nehir, baraj ve yeraltından çekilen, henüz arıtılmamış su.', why: 'Tarım, santraller ve şehirler aynı suyu paylaşır; açık, kimin suyunun kısılacağı sorusunu doğurur.' },
  su_aritilmis: { icon: 'damla', what: 'Arıtma tesislerinden geçmiş, dağıtıma hazır su.', why: 'Arıtma enerji ister; elektrik açığı içme suyunu da etkiler.' },
  su: { icon: 'damla', what: 'Şebeke ile hanelere ve işletmelere ulaşan su.', why: 'Hanelerin ve gıda işletmelerinin günlük ihtiyacıdır; kesinti doğrudan toplumu etkiler.' },
  tarim_urunu: { icon: 'yaprak', what: 'Tahıl, sebze, meyve gibi bitkisel ürünler.', why: 'Gıda işlemenin ve hayvancılığın temel girdisidir.' },
  hayvansal_urun: { icon: 'yaprak', what: 'Et, süt, yumurta gibi hayvansal ürünler.', why: 'Yem, su ve soğuk zincire bağımlıdır; kesinti hızla bozulmaya yol açar.' },
  gida: { icon: 'isletme', what: 'İşlenmiş ve paketlenmiş, sofraya ulaşan gıda.', why: 'Açık; fiyat artışı, raf boşluğu ve gıdaya erişim sorunu demektir.' },
  gubre: { icon: 'yaprak', what: 'Tarımda verimi artırmak için kullanılan gübre.', why: 'Gaz ve elektrikle üretilir; azalırsa bir sonraki hasat düşer.' },
  ambalaj: { icon: 'isletme', what: 'Gıdanın korunması ve taşınması için gereken ambalaj.', why: 'Ambalaj yoksa işlenmiş gıda rafa ulaşamaz.' },
  lojistik: { icon: 'tedarikci', what: 'Yük taşıma kapasitesi (ton-km: bir tonun bir kilometre taşınması).', why: 'Ürün üretilse bile taşınamazsa şehirlere ulaşmaz.' },
  soguk_depo: { icon: 'tedarikci', what: 'Bozulabilir gıdayı soğukta saklama ve taşıma kapasitesi.', why: 'Kesintide süt, et ve taze ürün kısa sürede kaybolur.' },
};

/** Birimlerin sade dilde karşılığı. */
export const UNIT_GUIDE: Record<string, string> = {
  'TWh': 'terawatt-saat: milyar kilowatt-saat. Türkiye bir yılda yaklaşık 320 TWh elektrik kullanır.',
  'milyar m³': 'milyar metreküp su ya da gaz. 1 milyar m³ su, yaklaşık 400 bin olimpik havuz eder.',
  'Mt': 'milyon ton.',
  'Mtep': 'milyon ton eşdeğer petrol: farklı yakıtları ortak birimle ölçmek için kullanılır.',
  'milyar ton-km': 'taşınan yük × gidilen mesafe. 1 ton yükün 1 km taşınması 1 ton-km eder.',
};

/** Arayüzde geçen kavramlar. InfoTip ile gösterilir. */
export const GLOSSARY: Record<string, string> = {
  'Ana aktör': 'Zincirdeki beş büyük taraftan biri: Üretici, Tedarikçi, Gıda İşletmesi, Kamu, Tüketici. Her ana aktör alt sektörlerden oluşur.',
  'Alt sektör': 'Ana aktörün içindeki uzmanlık alanı (ör. Su yönetimi). Aynı alt sektördeki katılımcılar birlikte öneri ve oy verir.',
  'Lider': 'Ana aktörü temsil eden kişi. Önerileri toplar, ortak karar taslağı açar ve yeterli destek gelirse kararı iletir. Tek başına karar veremez.',
  'Öneri': 'Alt sektörünüzün, krize karşı hangi seçeneği desteklediğini gerekçesiyle bildirmesi. Lider taslağı önerilere bakarak hazırlar.',
  'Ortak karar taslağı': 'Liderin oylamaya açtığı karar. Alt sektörler destekler ya da karşı çıkar; yeterli destek gelirse lider iletebilir.',
  'Destek eşiği': 'Taslağın iletilebilmesi için gereken en az alt sektör desteği.',
  'Onay talebi': 'Bazı seçenekler başka bir ana aktörü doğrudan etkiler; o aktör onaylamadan uygulanmaz.',
  'Uzlaşı': 'Kararın etkilediği tüm aktörlerin görüşünün alınması ve uzlaşmanın gözetilmesi.',
  'İstikrar': 'Ülkenin gıda sisteminin genel durumunu gösteren 0–100 arası puan. Beş göstergenin ortalamasından hesaplanır.',
  'Arz': 'Bir kaynağın ülkede bulunan miktarı: yerli üretim + ithalat + depodan çekilen.',
  'Talep': 'O kaynağa duyulan ihtiyaç: üretimde kullanılan + hanelerin tükettiği + ihraç edilen.',
  'Açık': 'Talebin arzı aştığı miktar. Açık büyüdükçe o kaynağı kullanan faaliyetlerin üretimi düşer.',
  'Gizli bilgi': 'Yalnızca sizin ana aktörünüzün gördüğü bilgi. Müzakerede paylaşıp paylaşmamak size kalmış.',
};

/** Mesaj türleri: ne zaman kullanılır. */
export const MSG_GUIDE: Record<string, { label: string; hint: string; tone: string }> = {
  gorus: { label: 'Görüş', hint: 'Bir seçenek ya da durum hakkında değerlendirmeniz', tone: 'blue' },
  destek: { label: 'Destek', hint: 'Bir öneriyi ya da görüşü desteklediğinizi belirtin', tone: 'green' },
  itiraz: { label: 'İtiraz', hint: 'Bir seçeneğe karşı çıkma gerekçeniz', tone: 'red' },
  talep: { label: 'Talep', hint: 'Diğer alt sektörlerden ya da liderden bir isteğiniz', tone: 'amber' },
  mesaj: { label: 'Mesaj', hint: 'Genel not ya da soru', tone: 'slate' },
};

/** İstikrar puanını oluşturan beş göstergenin sade açıklaması (anahtar senaryoda yoksa gösterilmez). */
export const INDICATOR_GUIDE: Record<string, string> = {
  arz: 'Ülkede yeterli gıda üretilip ithal edilebiliyor mu?',
  erisim: 'Haneler gıdaya fiziksel ve ekonomik olarak ulaşabiliyor mu?',
  ekonomi: 'Kararların maliyeti, bütçe ve dış ödemeler dengede mi?',
  sureklilik: 'Üretim ve tedarik zinciri kesintisiz çalışıyor mu?',
  dayaniklilik: 'Sistem bir sonraki krize ne kadar hazırlıklı?',
};
