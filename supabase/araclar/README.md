# Canlıya geçiş araçları (migration DEĞİLDİR)

Bu klasördeki dosyalar numaralı migration değildir ve `veritabani_kur.sh` tarafından çalıştırılmaz.
Canlıda her biri yalnızca ayrı ve açık onayla çalıştırılır.

| Dosya | Tür | Ne yapar |
|---|---|---|
| `00_canli_oncesi_yedek_sorgusu.sql` | SALT OKUNUR | 006/007'nin değiştireceği fonksiyon, politika ve tetikleyicilerin canlıdaki tanımını ve özetini verir; yürüyen oturum olup olmadığını gösterir. Çıktı saklanır. |
| `01_canli_senaryo_disa_aktarim.sql` | SALT OKUNUR | Simülasyon ve canlı oturum senaryolarını tek JSON olarak verir (kişisel veri yok). `tests/sql/canli_senaryo_kontrol.py` ile yerelde denetlenir. |
| `uygulama_006_007_tek_islem.sql` | YAZAR | 006 + 007'yi tek işlemde uygular; herhangi bir hata olursa hiçbir şey değişmez. |
| `geri_donus_007.sql` | YAZAR | 007'yi geri alır (006 durumuna). |
| `geri_donus_006.sql` | YAZAR | 006'yı geri alır (005 durumuna); önce 007 geri alınmalıdır. |

Geri dönüş dosyalarındaki gövdeler depodaki 001–005'ten üretilmiştir. Canlı özetler `00_...` çıktısında
beklenen değerlerden farklıysa geri dönüşte o çıktıdaki tanımlar kullanılmalıdır.
