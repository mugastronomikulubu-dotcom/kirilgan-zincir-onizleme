// Son teslim arayüz kontrolleri (YEREL İZOLE ORTAM: localhost PostgreSQL + PostgREST + next start). Canlı sistemle ilgisi yoktur.
// Ön koşul: tests/yuk/yuk_50.mjs çalıştırılmış olmalı (yayındaki YÜK TESTİ oturumunu kullanır).
// kullanım: node tests/ui/ui_son.mjs [ekran görüntüsü klasörü]
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const BASE = 'http://localhost:3123';
const DIR = process.argv[2] || '/tmp/kzlogs2/shots'; mkdirSync(DIR, { recursive: true });
const sql = (q) => execSync(`psql -h /tmp -p 5433 -U postgres -d kzui -Atc ${JSON.stringify(q)}`).toString().trim();
const res = []; const rec = (n, ok, d = '') => { res.push([n, !!ok]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + String(d).slice(0, 200) : '')); };
const step = async (n, fn) => { try { rec(n, true, (await fn()) || ''); } catch (e) { rec(n, false, e.message.split('\n')[0]); } };
const [simId, slug] = sql("select m.id||'|'||m.join_slug from simulations m join sessions s on s.simulation_id=m.id where m.name like 'YÜK TESTİ%' and s.status='running' order by s.created_at desc limit 1").split('|');
if (!slug) throw new Error('Önce tests/yuk/yuk_50.mjs çalıştırın');
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = async (vp, mobile = false) => (await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, locale: 'tr-TR' })).newPage();
const noOverflow = async (p) => { const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]); if (sw > iw + 1) throw new Error(`yatay taşma ${sw}>${iw}`); return `${sw}/${iw}`; };

await step('Mobil giriş: geçersiz alt sektör kodu Türkçe hata mesajı gösterir (yanıt olarak dönen hata)', async () => {
  const p = await page({ width: 390, height: 844 }, true);
  await p.goto(`${BASE}/k/${slug}?kod=ZZZZZZ`); await p.getByLabel('Adınız').fill('Deneme');
  await p.getByRole('button', { name: 'Giriş yap' }).click();
  await p.getByText(/Kod geçersiz/).waitFor({ timeout: 8000 }); await p.screenshot({ path: `${DIR}/son_01_gecersiz_kod_mobil.png`, fullPage: true });
  return await noOverflow(p);
});
await step('Masaüstü giriş sayfası taşmasız', async () => { const p = await page({ width: 1440, height: 900 }); await p.goto(`${BASE}/k/${slug}`); await p.getByText('Alt sektör / lider kodu').waitFor(); return await noOverflow(p); });

await step('Yönetici canlı panelinde Denetim alt sektörü "temsil: Lisans ve izinler" olarak görünür', async () => {
  const A = await page({ width: 1440, height: 900 });
  A.on('dialog', (d) => d.accept().catch(() => {}));
  await A.goto(BASE + '/yonetici'); await A.getByLabel('E-posta').fill('ui-admin@test.local'); await A.getByLabel('Şifre').fill('test-sifre-123');
  await A.getByRole('button', { name: 'Giriş yap' }).click(); await A.waitForTimeout(2500);
  await A.goto(`${BASE}/yonetici/${simId}?tab=yayin`); await A.getByText('Alt sektör ve liderlik (canlı)').waitFor({ timeout: 12000 });
  await A.getByRole('button', { name: /^Kamu/ }).first().click(); await A.waitForTimeout(800);
  const sel = A.getByLabel('Denetim temsil eden');
  const txt = await sel.evaluate((e) => e.options[e.selectedIndex].text);
  if (!/Lisans ve izinler/.test(txt)) throw new Error('seçili: ' + txt);
  await A.screenshot({ path: `${DIR}/son_02_yonetici_temsil.png`, fullPage: false });
  await A.goto(`${BASE}/yonetici/${simId}?tab=org`); await A.getByText('Alt sektörlü organizasyon').waitFor({ timeout: 8000 });
  await A.getByRole('button', { name: /^Kamu/ }).first().click(); await A.waitForTimeout(500);
  const n = await A.getByLabel('Temsil eden alt sektör').count();
  if (n < 11) throw new Error('düzenleyicide temsil alanı sayısı ' + n);
  return txt;
});

for (const [w, h] of [[1920, 1080], [1280, 720]]) await step(`Seyirci ekranı ${w}×${h}: sunucu ekonomisi, "başlangıç kaynaklı" model etiketi, finalde son kararlar, taşma yok`, async () => {
  const V = await page({ width: w, height: h }); await V.goto(`${BASE}/seyirci/${slug}`); await V.getByTestId('gostergeler').waitFor({ timeout: 12000 });
  const t = await V.getByTestId('gostergeler').innerText();
  if (!/başlangıç kaynaklı/.test(t)) throw new Error('etiket yok');
  const k = await V.getByTestId('kararlar').innerText();
  if (!/Son kararlar/.test(k) || /Bekleniyor/.test(k)) throw new Error('final bölümünde son kararlar gösterilmiyor: ' + k.slice(0, 80));
  await V.screenshot({ path: `${DIR}/son_03_seyirci_${w}.png` });
  return await noOverflow(V);
});
await browser.close();
console.log(`\nÖZET ${res.filter((r) => r[1]).length} geçti / ${res.filter((r) => !r[1]).length} kaldı`);
