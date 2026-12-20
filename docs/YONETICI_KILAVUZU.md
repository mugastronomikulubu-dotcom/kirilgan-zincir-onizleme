# Yönetici kullanım kılavuzu

Bu kılavuz, konferans simülasyonunu (5 ana aktör, aktör başına 10 katılımcı, sınırsız seyirci) hazırlamayı ve yönetmeyi anlatır.
Alt sektörsüz eski 7 aşamalı kurgular eskisi gibi çalışır; onlar için yalnızca 1, 4, 5 ve 9. bölümler geçerlidir.

## Ekranlar ve adresler

| Kim | Adres | Ne görür |
|---|---|---|
| Yönetici | `/yonetici` | Simülasyonlar, kurgu düzenleyici, canlı panel, rapor |
| Alt sektör katılımcısı | `/k/<bağlantı>` → `/alan/<bağlantı>` | Kriz metni, kendi alt sektörünün profili, seçenekler, öneri, oylama, müzakere |
| Lider | `/k/<bağlantı>` → `/lider/<bağlantı>` | Öneri dağılımı, itirazlar, ortak karar taslağı, onay yanıtları, diğer aktörlere talep |
| Eski grup temsilcisi | `/k/<bağlantı>` → `/oyun/<bağlantı>` | Eski 5 kişilik grup ekranı |
| Projeksiyon | `/ekran/<bağlantı>` | Eski büyük ekran |
| Seyirci | `/seyirci/<bağlantı>` | Büyük ekran: istikrar, arz–talep, riskler, kararlar. Kişisel veri yok |

## 1. Kurguyu yükleyin

1. **Yeni simülasyon** oluşturun. "1 · Kurgu yükle" sekmesinde örnek kurguyu (`ornek-konferans-kurgu.json`) yapıştırıp **JSON'u içe aktar**'a basın.
2. Yeni bir kurguyu Claude veya Gemini ile üretmek için **Komutu kopyala** düğmesini kullanın. Komut alt sektör, temsil, liderlik, seçenek ayrıntısı ve ekonomi alanlarını da anlatır.
   Yapay zekânın ürettiği sayıları gerçek veri saymayın: kaynağı yazılmayan değer "varsayım" olarak işaretlenmelidir.
3. Mevcut simülasyonları (ör. `80eca6c8`) **değiştirmeyin**; yeni kurgu her zaman yeni simülasyon olarak yüklenir.

## 2. Alt sektörleri ve liderliği ayarlayın ("2a · Alt sektör ve liderlik")

- **Alt sektörlü organizasyonu** açın. Uzlaşı oranı (varsayılan 0,5) ve ana aktör başına katılımcı sınırını (varsayılan 10) kontrol edin.
- Her aktörün alt sektörlerini ekleyin, adlandırın, sıralayın, açıp kapatın.
- **Temsil eden:** Bir aktörde alt sektör sayısı katılımcı sınırından fazlaysa (konferans kurgusunda Kamu 11, Tedarikçi 12),
  fazla alt sektörü en yakın alt sektörün temsiline verin. Örnek kurguda: Denetim → Lisans ve izinler; Elektrik şebekesi ekipmanları → Enerji ve yakıt tedariki;
  Su ve altyapı ekipmanları → Makine ve bakım hizmetleri. Temsil edilen alt sektörün kendi katılımcısı yokken oyu temsilci alt sektörün oyuyla birlikte verilir
  ve ortak karar eşiğinde sayılır. Kendi katılımcısı gelirse kendi oyu geçerli olur. Kontrol sekmesi, sınırı aşan ve temsil edilmeyen alt sektör kalırsa uyarır.
- **Liderlik ölçütleri ve soruları:** ağırlıklar, çoktan seçmeli soruların puanları ve açık uçlu soruların üst puanı.

## 3. Ekonomiyi kontrol edin ("2b · Kaynak ekonomisi")

- Her göstergenin etiketi şunlardan biridir: **kaynaklı** (kaynak ve yıl yazılı), **varsayım** (tahmin), **model** (simülasyonda hesaplanır).
  Kaynağı olmayan bir değeri kaynaklı göstermeyin.
- "Başlangıç arz–talep dengesi" tablosunda her kaynağın dengesi 0 olmalıdır; açıklar yalnızca kriz ve kararlarla oluşur.
- Seçeneklerin ekonomi etkileri sunucuda da denetlenir: tanımsız kaynak/faaliyet, sayı olmayan değer, −%100'ün altında üretim düzeyi,
  %100 ve üstü verimlilik ve tam sayı olmayan gecikme/süre onayı engeller.

## 4. Seçenekleri ve aşamaları düzenleyin ("2 · Akış ve düzenleme", "4 · Kontrol")

- Seçenek sayısı sınırsızdır; yeni karar 4 seçenekle açılır. ↑/↓ ile sıralayın.
- Her seçeneğe ayrıntı (maliyet, süre, kaynak, kapasite, enerji/su, çevre, belirsizlik), ekonomi etkisi ve gerekirse onay koşulu girin.
- Karar yönetişimi: etkilenen ve görüşü alınan aktörler ile karar biçimi.
- "4 · Kontrol" sekmesinde **hata** kalmamalıdır; hata varken sunucu onayı reddeder.

## 5. Prova, onay ve yayın ("6 · Prova", "7 · Onay, yayın ve canlı")

- Prova oturumunda alt sektör ve lider koduyla giriş yapılamaz; yönetici gruplar adına karar verir.
- Onaylayıp yayımlayın. Yayın bağlantısı katılımcı ve seyirci adreslerinde kullanılır.

## 6. Kodları dağıtın

- Canlı paneldeki **Alt sektör ve liderlik (canlı)** bölümünde her aktörün alt sektörleri, kodları ve katılımcıları görünür. Kodlar maskelidir; **Göster** ile açılır.
- **Kod ve QR sayfası** her aktör için yazdırılabilir sayfa üretir. QR, kodu giriş sayfasına önceden doldurur.
- Temsil edilen alt sektörlerin kodunu dağıtmanız gerekmez.
- Güvenlik: Kodlar 32 harfli alfabeden güvenli rastgele üretilir (alt sektör 6, lider 8 karakter). Aynı cihazdan 10 dakikada 20 hatalı denemeden sonra
  giriş birkaç dakika engellenir. Bir kod sızarsa **Kodu yenile**; eski kodla yeni giriş yapılamaz.

## 7. Lideri seçin

1. **Değerlendirmeyi aç**: alt sektör katılımcıları soruları kendi ekranlarında yanıtlar; puanlarını görmezler.
2. Açık uçlu yanıtları puanlayın. Sıralama ağırlıklı toplamla oluşur.
3. **Lider ata** ve gerekçe yazın. Ekranda çıkan lider kodunu yalnızca lidere verin. Değerlendirmeyi kapatın.
4. Lider değişecekse **Liderliği sonlandır** ve yeniden atayın; eski lider girişi hemen kapanır. Aynı lider kodu ikinci cihazda kullanılırsa yalnızca son giriş geçerlidir.

## 8. Aşamaları yönetin

- **Sonraki aşama** ile kriz aşamasını açın. Akış: alt sektörler öneri yapar ve müzakere eder → lider taslak açar → alt sektörler destekler veya gerekçeyle karşı çıkar →
  eşik sağlanınca lider iletir → karar mevcut 5 aktörlü motora gider (onay, ret, yedek seçenek ve süre kuralları değişmedi).
- Lider tek başına karar veremez. Gerekirse **Yönetici olarak ilet** ile eşik aranmadan iletebilirsiniz; gerekçe kayda ve rapora geçer.
- Katılımcıyı pasifleştirebilir veya başka alt sektöre taşıyabilirsiniz. Temsil ilişkisini canlıda alt sektör satırındaki "temsil" seçiminden değiştirebilirsiniz.
- Ortak karar gelmezse süre dolduğunda varsayılan seçenek uygulanır.

## 9. Seyirci ekranı

- `/seyirci/<bağlantı>` adresini salondaki ekranda açın; 1920×1080 ve 1280×720'de denendi.
- Ekonomi sunucuda hesaplanır ve en fazla 3 saniye önbellekte tutulur; bu yüzden sayılar birkaç saniye gecikmeli güncellenebilir.
- Alt sektör önerileri yalnızca canlı panelde **seyirciye göster** işaretlenirse görünür. Kararları gizlemek için "2a" sekmesindeki işareti kaldırın.
- Final bölümünde ekran son karar aşamasının kararlarını "Son kararlar" başlığıyla gösterir.

## 10. Rapor ve denetim

- "8 · Final raporu" sekmesinde raporu oluşturun. Rapor 3 karar düzeyini (alt sektör önerileri, ortak karar, nihai karar), başlangıç ve son göstergeleri,
  yatırımları, çevre ve güvenlik göstergelerini, ortak yarar endeksini (formülüyle) ve liderlik kayıtlarını içerir. Kişi adı içermez.
- Ekonomi verisinin tutarlılığını görmek için `supabase/araclar/03_ekonomi_butunlugu.sql` sorgusu salt okunur çalıştırılabilir; bütün satırlar 0 olmalıdır.

## Sorun giderme

| Durum | Ne yapılır |
|---|---|
| "Bu ana aktörün aktif katılımcı sayısı dolu" | Pasif bir katılımcıyı kaldırın ya da "2a" sekmesinde sınırı artırın |
| "Çok fazla hatalı kod denemesi" | Birkaç dakika bekleyin; kodu yönetici ekranından kontrol edin |
| Lider "Lider yetkiniz yok" görüyor | Kod yenilenmiş veya lider değişmiş olabilir; yeni kodu verin |
| Ortak karar iletilemiyor | Destek eşiğine ulaşılmadı; lider ekranındaki sayaçlara bakın ya da gerekçeyle yönetici olarak iletin |
| Seyirci ekranı boş | Simülasyon yayında mı ve oturum canlı mı, kontrol edin |
