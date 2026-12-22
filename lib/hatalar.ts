// Katılımcıya gösterilen hata metinleri.
// İki ayrı katman vardır:
//  1) Kayıt: ham teknik ileti (kod, ayrıntı, ipucu) değiştirilmeden tarayıcı konsoluna `[kz-hata]` önekiyle yazılır ve
//     sayfa belleğinde son 50 kayıt olarak tutulur (window.__kzHatalar). Sunucu tarafındaki Supabase günlükleri ayrıca durur.
//  2) Gösterim: katılımcı yalnızca ne olduğunu ve ne yapması gerektiğini anlatan kısa Türkçe metni görür.
// Yönetici paneli bu katmanı kullanmaz; orada `errText` (lib/supabase.ts) teknik ayrıntıyı korur.

type Raw = { message?: string; code?: string; details?: string; hint?: string } | string | null | undefined;

const GENEL = 'İşleminiz şu anda tamamlanamadı. Lütfen biraz sonra tekrar deneyin.';

// Sunucunun kendi yazdığı Türkçe iletilerden, katılımcı için daha açık bir karşılığı olanlar.
const ACIKLAMA: [RegExp, string][] = [
  [/^Kod geçersiz\.?$|Kod geçersiz veya artık kullanılmıyor/i, 'Girdiğiniz kod geçerli değil. Lütfen kodunuzu kontrol ederek tekrar deneyin; sorun sürerse görevliye başvurun.'],
  [/onay talebinin süresi doldu/i, 'Bu onay talebi için verilen yanıt süresi sona erdi. Senaryodaki süre kuralı uygulanacak; sonucu “Karar” sekmesinden takip edebilirsiniz.'],
  [/karar süresi kapalı|karar almaya açık değil|Aşama açık değil|öneri alınmıyor|Açık aşama yok/i, 'Bu aşamanın karar süresi sona erdi ya da aşama henüz açılmadı. Yeni aşama açıldığında ekranınız kendiliğinden güncellenir.'],
  [/Oturum bulunamadı/i, 'Girişiniz bu cihazda bulunamadı. Lütfen kodunuzla yeniden giriş yapın.'],
  [/yetki(si|niz)? (yok|sona erdi)/i, 'Bu girişin süresi sona erdi. Lütfen yeni kodunuzla tekrar giriş yapın ya da görevliye başvurun.'],
  [/Ortak karar için yeterli destek yok: (\d+) \/ (\d+)/i, 'Taslak henüz iletilemez: $1 / $2 alt sektör destekledi. Gerekli destek sayısına ulaşınca yeniden deneyin.'],
  [/zaten iletildi|zaten karar gönderdi/i, 'Bu aşama için kararınız zaten iletildi. Sonucu “Karar” sekmesinden takip edebilirsiniz.'],
  [/zaten (sonuçlandı|yanıtlandı)|artık beklemede değil/i, 'Bu talep zaten sonuçlandı. Güncel durumu “Karar” sekmesinde görebilirsiniz.'],
  [/artık oylamaya açık değil|zaten iletildi ya da geri çekildi/i, 'Bu taslak artık oylamada değil; iletilmiş ya da geri çekilmiş olabilir. Ekranınız güncelleniyor.'],
  [/Çok hızlı mesaj/i, 'Çok kısa sürede birden fazla mesaj gönderdiniz. Birkaç saniye bekleyip tekrar deneyin.'],
  [/Simülasyon sona erdi/i, 'Simülasyon sona erdi; yeni işlem alınmıyor. Sonuçları ekranınızda görebilirsiniz.'],
];

// Teknik ileti kalıpları: bunlar katılımcıya asla olduğu gibi gösterilmez.
const TEKNIK: [RegExp, string][] = [
  [/statement timeout|canceling statement|57014/i, 'Sunucu şu anda yoğun; işleminiz kaydedilmemiş olabilir. Birkaç saniye bekleyin; ekranınızda görünmüyorsa aynı düğmeye yeniden basın.'],
  [/Failed to fetch|NetworkError|Load failed|fetch failed|ERR_NETWORK|network/i, 'Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin.'],
  [/JWT|jwt expired|PGRST30/i, 'Oturumunuzun süresi doldu. Sayfayı yenileyip tekrar deneyin.'],
  [/rate limit|too many requests|429/i, 'Kısa sürede çok fazla işlem yapıldı. Birkaç saniye bekleyip tekrar deneyin.'],
  [/503|502|504|upstream|Service Unavailable|Bad Gateway/i, 'Sunucuya şu anda ulaşılamıyor. Birkaç saniye sonra tekrar deneyin.'],
];

// Türkçe karakter ya da Türkçe sözcük içermeyen, kod benzeri iletiler teknik sayılır.
const TURKCE = /[çğıöşüÇĞİÖŞÜ]|\b(ve|bu|bir|için|değil|yok|lütfen|seçin|olamaz|zorunlu|bulunamadı)\b/i;
const KOD_IZI = /\b(rpc|sql|postgres|pgrst|uuid|syntax|relation|function|column|constraint|violates|duplicate key|embed|null value|undefined|exception|error|42\d{3}|23\d{3}|22P02)\b|[0-9a-f]{8}-[0-9a-f]{4}-/i;

function kaydet(raw: Raw, baglam?: string) {
  try {
    const o = typeof raw === 'string' ? { message: raw } : { message: raw?.message, code: raw?.code, details: raw?.details, hint: raw?.hint };
    console.error('[kz-hata]', baglam || '', o);
    if (typeof window !== 'undefined') {
      const w = window as any;
      (w.__kzHatalar ||= []).push({ t: new Date().toISOString(), baglam, ...o });
      if (w.__kzHatalar.length > 50) w.__kzHatalar.shift();
    }
  } catch { /* kayıt hiçbir zaman ekranı bozmaz */ }
}

/** Katılımcı ve lider ekranları için: ham hatayı kaydeder, anlaşılır Türkçe metni döndürür. */
export function userErr(raw: Raw, baglam?: string): string {
  kaydet(raw, baglam);
  const m0 = (typeof raw === 'string' ? raw : raw?.message) || '';
  const m = m0.replace(/^.*?P0001:\s*/, '').trim();
  if (!m) return GENEL;
  for (const [re, t] of TEKNIK) if (re.test(m) || re.test(typeof raw === 'object' && raw?.code ? raw.code : '')) return t;
  for (const [re, t] of ACIKLAMA) {
    const g = m.match(re);
    if (g) return t.replace(/\$(\d)/g, (_, i) => g[Number(i)] ?? '');
  }
  if (KOD_IZI.test(m) || !TURKCE.test(m)) return GENEL;
  return m; // sunucunun yazdığı, zaten anlaşılır Türkçe ileti
}
