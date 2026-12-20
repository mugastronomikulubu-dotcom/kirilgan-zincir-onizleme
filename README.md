# Kırılgan Zincir

Yapay zekâ destekli, gerçek zamanlı gıda krizi paydaş simülasyon platformu.

- Canlı adres: https://kirilgan-zincir.vercel.app
- Yönetici paneli: /yonetici · Katılımcı girişi: /k/<kod> · Projeksiyon: /ekran/<kod>

## Kurulum
1. Supabase'de yeni proje açın, `supabase/001_schema.sql`, `002_logic.sql`, `003_publish_guard.sql` dosyalarını sırayla SQL Editor'de çalıştırın.
   `app_settings` tablosundaki `admin_email` değerini yönetici e-postanızla değiştirin.
2. `.env.example` dosyasını `.env.local` olarak kopyalayıp Supabase URL ve publishable anahtarını yazın.
3. `npm install` → `npm run dev` (yerel) · `npm test` (ayrıştırıcı testleri) · `npm run build`.
4. Vercel'e aynı iki ortam değişkeniyle yayımlayın. İsteğe bağlı: `GEMINI_API_KEY` (Google AI Studio ücretsiz anahtarı).

Ayrıntılı yönetici kılavuzu ayrı belge olarak teslim edilmiştir.

## Klasörler
- `app/` sayfalar ve API rotaları (`api/parse` PDF/Word metin çıkarma, `api/ai` isteğe bağlı Gemini)
- `components/` katılımcı ekranı, gösterge ekranı, yönetici modülleri
- `lib/` senaryo tipleri, şablon ayrıştırıcı, doğrulayıcı, rapor üretici
- `supabase/` veritabanı şeması, RLS kuralları ve iş mantığı fonksiyonları
- `tests/` otomatik testler
