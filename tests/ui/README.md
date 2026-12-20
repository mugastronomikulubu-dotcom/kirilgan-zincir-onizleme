# Tarayıcı testleri (yalnızca yerel, izole ortam)

Gereksinim: yerel PostgreSQL (5433), PostgREST (3001), yerel kimlik vekili (54321), `next start -p 3123`, Chrome ve `playwright-core`.
Canlı Supabase veya Vercel adresine yönlendirmeyin.

| Betik | Kapsam |
|---|---|
| `ui_reg.mjs` | Mevcut sistem regresyonu: yönetici akışı, grup kodu ve temsilci ekranı, projeksiyon, rapor |
| `ui_fix.mjs` | Önceki düzeltmelerin arayüz kontrolleri |
| `ui_org.mjs` | Alt sektör ve lider ekranları (mobil 390×844), seyirci ekranı (1920×1080, 1280×720), yönetici sekmeleri, rapor |
| `ui_son.mjs` | Son teslim: geçersiz kod mesajı, temsil seçimi, seyirci etiketleri ve final ekranı (önce `tests/yuk/yuk_50.mjs`) |

Not: `ui_fix.mjs` yönetici parolasını bellekteki kimlik vekilinde değiştirir; betikler arasında vekili yeniden başlatın.
