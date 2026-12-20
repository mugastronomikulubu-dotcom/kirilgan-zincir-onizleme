# Kırılgan Zincir

Yapay zekâ destekli, gerçek zamanlı gıda krizi paydaş simülasyon platformu.

- Canlı adres: https://kirilgan-zincir.vercel.app
- Yönetici paneli: /yonetici · Katılımcı girişi: /k/<kod> · Projeksiyon: /ekran/<kod>

## Kurulum
1. Supabase'de yeni proje açın, `supabase/001_schema.sql` … `007_sunucu_senaryo_dogrulama.sql` dosyalarını numara sırasıyla SQL Editor'de çalıştırın (001, 002, 003, 004, 005, 006, 007). Eski migration dosyalarını değiştirmeyin; değişiklikler yeni numaralı dosyayla yapılır.
   `app_settings` tablosundaki `admin_email` değerini yönetici e-postanızla değiştirin.
2. `.env.example` dosyasını `.env.local` olarak kopyalayıp Supabase URL ve publishable anahtarını yazın.
3. `npm install` → `npm run dev` (yerel) · `npm test` (ayrıştırıcı testleri) · `npm run build`.
   SQL motoru testi (yalnızca yerel PostgreSQL): `tests/sql/README.md`.
4. Vercel'e aynı iki ortam değişkeniyle yayımlayın. İsteğe bağlı: `GEMINI_API_KEY` (Google AI Studio ücretsiz anahtarı).
   İsteğe bağlı: `NEXT_PUBLIC_ADMIN_SIGNUP=false` yönetici giriş ekranındaki "hesap oluştur" bağlantısını gizler (varsayılan: görünür). Yeni kaydı gerçekten kapatmak Supabase › Authentication ayarından yapılır; önce tüm yönetici hesaplarının oluşturulduğundan emin olun.

Ayrıntılı yönetici kılavuzu ayrı belge olarak teslim edilmiştir.

## Klasörler
- `app/` sayfalar ve API rotaları (`api/parse` PDF/Word metin çıkarma, `api/ai` isteğe bağlı Gemini)
- `components/` katılımcı ekranı, gösterge ekranı, yönetici modülleri
- `lib/` senaryo tipleri, şablon ayrıştırıcı, doğrulayıcı, rapor üretici
- `supabase/` veritabanı şeması, RLS kuralları ve iş mantığı fonksiyonları
- `tests/` otomatik testler (`tests/run.ts` TypeScript, `tests/sql/` SQL motoru uçtan uca)
