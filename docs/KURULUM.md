# Kurulum ve çalıştırma

Bu belge Kırılgan Zincir'i sıfırdan kurmayı, yerelde çalıştırmayı, testleri koşturmayı ve var olan canlı sisteme
güvenli geçişi anlatır. **Canlı veritabanında çalıştırılan her adım ayrı onay gerektirir.**

## 1. Gereksinimler

- Node.js 20 veya üstü (geliştirme ve testler Node 26 ile yapıldı), npm
- Bir Supabase projesi (PostgreSQL 15+; canlı sistem Postgres 17)
- Barındırma için Vercel (ya da Next.js 15 çalıştırabilen herhangi bir Node sunucusu)
- Testler için: yerel PostgreSQL 15+ ve Python 3; arayüz testleri için Chrome ve `playwright-core`

## 2. Ortam değişkenleri

`.env.example` dosyasını `.env.local` olarak kopyalayın.

| Değişken | Zorunlu | Açıklama |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | evet | Supabase proje adresi |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | evet | Supabase publishable (anon) anahtarı. Gizli (service role) anahtar **kullanılmaz** |
| `GEMINI_API_KEY` | hayır | Google AI Studio ücretsiz anahtarı; yoksa "Gemini ile analiz" düğmesi kapalı kalır |
| `GEMINI_MODEL` | hayır | Varsayılan `gemini-2.5-flash` |
| `NEXT_PUBLIC_ADMIN_SIGNUP` | hayır | `false` ise giriş ekranındaki "hesap oluştur" bağlantısı gizlenir |

## 3. Yeni (boş) bir Supabase projesine kurulum

1. Supabase › SQL Editor'de `supabase/001_schema.sql` … `supabase/008_alt_sektor_lider_ekonomi.sql` dosyalarını numara sırasıyla çalıştırın.
2. `app_settings` tablosunda `admin_email` değerini yönetici e-postasıyla değiştirin; bu e-postayla kayıt olup giriş yapın.
3. `npm install`, ardından `npm run build` ve `npm start` (ya da geliştirme için `npm run dev`).
4. Vercel'de projeyi depoya bağlayın, 2. bölümdeki değişkenleri girin ve yayımlayın.

## 4. Var olan canlı sisteme geçiş (006 → 007 → 008)

Canlıda 001–005 uygulanmış durumdadır. Aşağıdaki adımların **hiçbiri** bu teslimde canlıda yapılmamıştır; her biri ayrı onayla yapılır.

1. **Yedek ve salt okunur ölçüm:** Supabase yedeğini doğrulayın. `supabase/araclar/00_canli_oncesi_yedek_sorgusu.sql`,
   `01_canli_senaryo_disa_aktarim.sql` ve `02_veri_butunlugu_ozeti.sql` çıktılarını kaydedin.
2. **Önce hazırlık projesinde prova (önerilir):** Ayrı bir Supabase projesine canlının yedeğini yükleyin, aşağıdaki 3. adımı orada uygulayın,
   uygulamanın bu dalını Vercel *önizleme* ortamında o projeye bağlayıp prova edin.
3. **Canlıda, yürüyen oturum yokken:** `supabase/araclar/uygulama_006_007_tek_islem.sql`, ardından `uygulama_008_tek_islem.sql`.
   Her dosya tek işlemdir; hata olursa veya 10 saniyede kilit alınamazsa hiçbir değişiklik kalmaz.
4. **Doğrulama:** `02_veri_butunlugu_ozeti.sql` çıktısı 1. adımdakiyle birebir aynı olmalı (008'in eklediği kolonlar özet dışıdır).
   `03_ekonomi_butunlugu.sql` bütün satırlarda 0 vermeli. `80eca6c8` simülasyonunun senaryo, oturum ve karar sayıları değişmemeli.
5. **Uygulama:** `gelistirme/alt-sektor-sistemi` dalını Vercel üretimine dağıtın.
6. **Konferans kurgusu:** `tests/fixtures/konferans-kurgu.json` *yeni* bir simülasyon olarak yüklenir (mevcut simülasyonlar değiştirilmez).
7. **Geri dönüş gerekirse:** Vercel'de önceki dağıtıma dönün; `geri_donus_008.sql` (veri silmez), gerekirse `geri_donus_007.sql`, `geri_donus_006.sql`.

## 5. Kaynak koddan alma

Teslim paketinde depo, `git bundle` olarak da vardır:

```
git clone kirilgan-zincir.bundle kirilgan-zincir
cd kirilgan-zincir
git checkout gelistirme/alt-sektor-sistemi
```

Kendi GitHub deponuza göndermek için: `git remote add origin <depo adresi>` ve `git push origin gelistirme/alt-sektor-sistemi`.

## 6. Testler

Tümü yerel, izole ortam içindir. **Canlı Supabase'e bağlanmayın.** `tests/sql/veritabani_kur.sh` yalnızca yerel PostgreSQL'e izin verir.

| Komut | Ne sınar | Son sonuç |
|---|---|---|
| `npx tsc --noEmit` | Tip denetimi | Hatasız |
| `npm test` | Ayrıştırıcı, doğrulayıcı, ekonomi motoru, rapor, şema örneği (115 kontrol) | Tümü geçti |
| `tests/sql/veritabani_kur.sh kz 8 && python3 tests/sql/motor_e2e.py tests/fixtures/derin-kurgu.json kz o.json` | Mevcut 5 aktörlü motor (onay, ret, yedek, süre, puan) | 115/115 |
| `tests/sql/veritabani_kur.sh kz_org 8 && python3 tests/sql/org_e2e.py tests/fixtures/konferans-kurgu.json kz_org o.json` | Alt sektör, lider, ortak karar, temsil, ekonomi bütünlüğü, kod deneme sınırı | 106/106 |
| `npx tsx tests/sql/dogrulama_esitlik.ts e.json && tests/sql/veritabani_kur.sh kz_onay 8 && python3 tests/sql/onay_dogrulama.py kz_onay e.json o.json` | İstemci ve sunucu doğrulamasının eşitliği (84 vaka) | 25/25 |
| `python3 tests/sql/eski_oturum_008.py o.json` | Yürüyen eski tip oturumda 008 uygulanması | 10/10 |
| `python3 tests/sql/oturum_ortasi_migration.py o.json` | Yürüyen oturumda 006+007 | 9/9 |
| `ANON=<yerel anon anahtar> node tests/yuk/yuk_50.mjs tests/fixtures/konferans-kurgu.json o.json` | 50 katılımcı + 300 seyirci, 5 karar aşaması | 22/22 |
| `node tests/ui/ui_org.mjs` (yerel `next start` gerekir) | Mobil alt sektör/lider ekranı, konferans seyirci ekranı | bkz. teslim raporu |

Yerel test ortamı: PostgreSQL 5433 portunda, PostgREST 3001'de, Supabase Auth yerine basit bir yerel kimlik vekili 54321'de, `next start` 3123'te.
Bu ortam Supabase'in kendisi değildir; Supabase Auth, Realtime ve Postgres 17 farkları canlı öncesi hazırlık projesinde ayrıca prova edilmelidir.
