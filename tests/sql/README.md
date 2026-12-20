# SQL motoru uçtan uca testi

Simülasyon motorunu (SQL fonksiyonları) gerçek bir PostgreSQL üzerinde baştan sona çalıştırır:
yönetici yetkisi, onay/yayın, katılım, 5 rol, 5 kriz aşaması, onay/ret/yeniden oylama/yedek seçenek,
koşullu seçenek ve gelişmeler, puanların bağımsız bir modelle karşılaştırılması, süre dolumu,
bitmiş oturum kuralları, geri bildirim, rapor erişimi ve audit_log korumaları.

**Yalnızca yerel, izole veritabanında çalıştırın. Canlı Supabase'e bağlanmayın.**

Gereksinim: PostgreSQL 15+ (yerel), Python 3.

    tests/sql/veritabani_kur.sh kz_test          # 001–006
    python3 tests/sql/motor_e2e.py tests/fixtures/derin-kurgu.json kz_test /tmp/sonuc.json

Bağlantı ayarları betiğin başındaki `DB` satırındadır (varsayılan: soket /tmp, port 5433, kullanıcı postgres).
Beklenen sonuç: `ÖZET 115 geçti / 0 kaldı`. 006 olmadan (`veritabani_kur.sh kz_eski 5`) 18 kontrol kalır;
bunlar 006'nın düzelttiği hatalardır.
