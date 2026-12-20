# Canlıya geçiş araçları (migration DEĞİLDİR)

Bu klasördeki dosyalar numaralı migration değildir ve `veritabani_kur.sh` tarafından çalıştırılmaz.
Canlıda her biri yalnızca ayrı ve açık onayla çalıştırılır.

| Dosya | Tür | Ne yapar |
|---|---|---|
| `00_canli_oncesi_yedek_sorgusu.sql` | SALT OKUNUR | 006/007'nin değiştireceği fonksiyon, politika ve tetikleyicilerin canlıdaki tanımını ve özetini verir; yürüyen oturum olup olmadığını gösterir. Çıktı saklanır. |
| `01_canli_senaryo_disa_aktarim.sql` | SALT OKUNUR | Simülasyon ve canlı oturum senaryolarını tek JSON olarak verir (kişisel veri yok). `tests/sql/canli_senaryo_kontrol.py` ile yerelde denetlenir. |
| `02_veri_butunlugu_ozeti.sql` | SALT OKUNUR | Her tablonun satır sayısı ve md5 özeti; migration öncesi ve sonrası çıktılar birebir aynı olmalı. |
| `uygulama_006_007_tek_islem.sql` | YAZAR | 006 + 007'yi tek işlemde uygular; herhangi bir hata olursa veya 10 sn içinde kilit alınamazsa hiçbir şey değişmez. |
| `geri_donus_007.sql` | YAZAR | 007'yi geri alır (006 durumuna). |
| `geri_donus_006.sql` | YAZAR | 006'yı geri alır (005 durumuna); önce 007 geri alınmalıdır. |
| `uygulama_008_tek_islem.sql` | YAZAR | 008'i (alt sektör, liderlik, ortak karar, kaynak ekonomisi) tek işlemde uygular; ön koşul 006 ve 007. Hata olursa veya 10 sn içinde kilit alınamazsa hiçbir şey değişmez. |
| `geri_donus_008.sql` | YAZAR | 008'i geri alır (007 durumuna): tetikleyiciler ve yeni fonksiyonlar kaldırılır, değişen 4 fonksiyon 006/007 gövdesine döner. Eklenen tablo ve kolonlar veri kaybı olmasın diye bırakılır. |
| `03_ekonomi_butunlugu.sql` | SALT OKUNUR | 008 sonrası ekonomi ve ortak karar verisinin tutarlılığını 7 kontrolle denetler; sağlıklı sistemde hepsi 0. |

Geri dönüş dosyalarındaki gövdeler depodaki 001–005'ten üretilmiştir. Canlı özetler `00_...` çıktısında
beklenen değerlerden farklıysa geri dönüşte o çıktıdaki tanımlar kullanılmalıdır.
