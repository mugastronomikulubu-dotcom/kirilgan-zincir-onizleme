# SQL motoru uçtan uca testi

Simülasyon motorunu (SQL fonksiyonları) gerçek bir PostgreSQL üzerinde baştan sona çalıştırır:
yönetici yetkisi, onay/yayın, katılım, 5 rol, 5 kriz aşaması, onay/ret/yeniden oylama/yedek seçenek,
koşullu seçenek ve gelişmeler, puanların bağımsız bir modelle karşılaştırılması, süre dolumu,
bitmiş oturum kuralları, geri bildirim, rapor erişimi ve audit_log korumaları.

**Yalnızca yerel, izole veritabanında çalıştırın. Canlı Supabase'e bağlanmayın.**

Gereksinim: PostgreSQL 15+ (yerel), Python 3.

    tests/sql/veritabani_kur.sh kz_test          # 001–007
    python3 tests/sql/motor_e2e.py tests/fixtures/derin-kurgu.json kz_test /tmp/sonuc.json

Bağlantı ayarları betiğin başındaki `DB` satırındadır (varsayılan: soket /tmp, port 5433, kullanıcı postgres).
Beklenen sonuç: `ÖZET 115 geçti / 0 kaldı`. 006 olmadan (`veritabani_kur.sh kz_eski 5`) 18 kontrol kalır;
bunlar 006'nın düzelttiği hatalardır.

Motor testi yalnızca `derin-kurgu.json` için yazılmıştır (başlangıç aşaması varsayar); `ornek-kurgu.json` ile 3 kontrol
beklendiği gibi uymaz (006 ve 007'de aynı sonuç).

## Sunucu tarafı onay doğrulaması (007)

`admin_approve_simulation` ve `simulations` tablosundaki onay alanı, Kontrol sekmesindeki "hata" düzeyindeki
sorunlar varken reddedilir. Test, TS `validateScenario()` ile SQL `kz_validate_scenario()` sonuçlarını 46 bozulma
vakasında (ham ve normalize edilmiş hâl) karşılaştırır, ardından RPC ve doğrudan tablo yazımıyla atlatma denemelerini yapar.

    npx tsx tests/sql/dogrulama_esitlik.ts /tmp/esitlik.json
    tests/sql/veritabani_kur.sh kz_onay
    python3 tests/sql/onay_dogrulama.py kz_onay /tmp/esitlik.json /tmp/onay.json

Beklenen sonuç: `TOPLAM 25, BAŞARILI 25, BAŞARISIZ 0`.

## Canlı senaryoların salt okunur denetimi

Canlıda yönetici `supabase/araclar/01_canli_senaryo_disa_aktarim.sql` sorgusunu çalıştırıp çıktıyı JSON olarak kaydeder.
Yerelde (canlıya bağlanmadan):

    tests/sql/veritabani_kur.sh kz_kontrol
    python3 tests/sql/canli_senaryo_kontrol.py canli_senaryolar.json kz_kontrol rapor.json

## Oturum ortasında migration

    python3 tests/sql/oturum_ortasi_migration.py /tmp/ortasi.json

Yürüyen oturumda 006+007'nin kilit süresiyle güvenli biçimde durduğunu, engel kalkınca uygulandığını, oturumun devam ettiğini
ve koşullu seçenek davranışındaki (onaylanmış tasarıma uygun) farkı gösterir. Beklenen: `TOPLAM 9, BAŞARILI 9`.
