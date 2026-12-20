# Kırılgan Zincir

Yapay zekâ destekli, gerçek zamanlı gıda krizi paydaş simülasyon platformu.

- Canlı adres: https://kirilgan-zincir.vercel.app
- Yönetici paneli: /yonetici · Katılımcı girişi: /k/<kod> · Alt sektör ekranı: /alan/<kod> · Lider ekranı: /lider/<kod> · Projeksiyon: /ekran/<kod> · Seyirci ekranı: /seyirci/<kod>

## Kurulum
1. Supabase'de yeni proje açın, `supabase/001_schema.sql` … `008_alt_sektor_lider_ekonomi.sql` dosyalarını numara sırasıyla SQL Editor'de çalıştırın (001 … 008). Var olan bir veritabanında 006–008 için `supabase/araclar/` altındaki tek işlem dosyalarını kullanın. Eski migration dosyalarını değiştirmeyin; değişiklikler yeni numaralı dosyayla yapılır.
   `app_settings` tablosundaki `admin_email` değerini yönetici e-postanızla değiştirin.
2. `.env.example` dosyasını `.env.local` olarak kopyalayıp Supabase URL ve publishable anahtarını yazın.
3. `npm install` → `npm run dev` (yerel) · `npm test` (ayrıştırıcı testleri) · `npm run build`.
   SQL motoru testi (yalnızca yerel PostgreSQL): `tests/sql/README.md`.
4. Vercel'e aynı iki ortam değişkeniyle yayımlayın. İsteğe bağlı: `GEMINI_API_KEY` (Google AI Studio ücretsiz anahtarı).
   İsteğe bağlı: `NEXT_PUBLIC_ADMIN_SIGNUP=false` yönetici giriş ekranındaki "hesap oluştur" bağlantısını gizler (varsayılan: görünür). Yeni kaydı gerçekten kapatmak Supabase › Authentication ayarından yapılır; önce tüm yönetici hesaplarının oluşturulduğundan emin olun.

Ayrıntılı kurulum: `docs/KURULUM.md`. Yönetici kılavuzu: `docs/YONETICI_KILAVUZU.md`. Örnek konferans kurgusu: `tests/fixtures/konferans-kurgu.json`.

## Klasörler
- `app/` sayfalar ve API rotaları (`api/parse` PDF/Word metin çıkarma, `api/ai` isteğe bağlı Gemini)
- `components/` katılımcı ekranı, gösterge ekranı, yönetici modülleri
- `lib/` senaryo tipleri, şablon ayrıştırıcı, doğrulayıcı, rapor üretici
- `supabase/` veritabanı şeması, RLS kuralları ve iş mantığı fonksiyonları
- `tests/` otomatik testler (`tests/run.ts` TypeScript, `tests/sql/` SQL uçtan uca, `tests/ui/` tarayıcı, `tests/yuk/` 50 katılımcılı yük testi)
- `docs/` kurulum ve yönetici kılavuzu
