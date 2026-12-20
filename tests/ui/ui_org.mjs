// Alt sektör / lider / seyirci arayüz testi (YEREL İZOLE ORTAM: localhost PostgreSQL + PostgREST + next start). Canlı sistemle ilgisi yoktur.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
const BASE = 'http://localhost:3123', SH = '/tmp/kzlogs2/shots/org_';
mkdirSync('/tmp/kzlogs2/shots', { recursive: true });
const sc = JSON.parse(readFileSync('/tmp/kzdev/tests/fixtures/konferans-kurgu.json', 'utf8'));
const res = []; const consoleErrs = [];
const rec = (n, ok, d = '') => { res.push([n, !!ok, String(d).slice(0, 300)]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + String(d).slice(0, 200) : '')); };
const sql = (q) => execSync(`psql -h /tmp -p 5433 -U postgres -d kzui -Atc ${JSON.stringify(q)}`).toString().trim();
const asAdmin = (q) => sql(`set role authenticated; set request.jwt.claims to '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}'; ${q}`).split('\n').pop();
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const MOB = { width: 390, height: 844 };
async function ctx(name, vp, mobile = false) {
  const c = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, locale: 'tr-TR' });
  const p = await c.newPage();
  p.on('console', (m) => { if (m.type() === 'error' && !/WebSocket|realtime/.test(m.text())) consoleErrs.push(`[${name}] ${m.text()}`); });
  p.on('pageerror', (e) => consoleErrs.push(`[${name}] PAGEERROR ${e.message}`));
  p.on('dialog', (d) => d.accept(d.type() === 'prompt' ? 'UI test gerekçesi' : undefined).catch(() => {}));
  return p;
}
const shot = (p, f) => p.screenshot({ path: SH + f, fullPage: true }).catch((e) => console.log('shot fail', f, e.message));
const step = async (n, fn) => { try { const d = await fn(); rec(n, true, d || ''); return true; } catch (e) { rec(n, false, e.message.split('\n')[0]); return false; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const noOverflow = async (p) => { const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]); if (sw > iw + 1) throw new Error(`yatay taşma ${sw}>${iw}`); return `genişlik ${sw}/${iw}`; };

// ----- Yönetici: simülasyonu oluştur, kurguyu JSON ile içe aktar, onayla, yayımla -----
const A = await ctx('yonetici', { width: 1440, height: 900 });
let simId, slug, sess;
await step('Yönetici girişi', async () => {
  await A.goto(BASE + '/yonetici'); await A.getByLabel('E-posta').fill('ui-admin@test.local'); await A.getByLabel('Şifre').fill('test-sifre-123');
  await A.getByRole('button', { name: 'Giriş yap' }).click(); await A.getByText('Oluştur ve kurgu yükle').waitFor({ timeout: 10000 }); });
await step('Konferans kurgusu (alt sektör + ekonomi) JSON ile içe aktarılır', async () => {
  await A.getByPlaceholder('ör. Kuraklık Krizi 2027').fill('UI TEST – Konferans alt sektör'); await A.getByRole('button', { name: /Oluştur ve kurgu yükle/ }).click();
  await A.waitForURL(/\/yonetici\/[0-9a-f-]+\?tab=kurgu/, { timeout: 10000 }); simId = A.url().split('/yonetici/')[1].split('?')[0];
  await A.getByPlaceholder('Claude’un verdiği JSON’u buraya yapıştırın').fill(JSON.stringify(sc));
  await A.getByRole('button', { name: 'JSON’u içe aktar' }).click(); await wait(2500);
  if (await A.getByRole('button', { name: 'Kaydet', exact: true }).isEnabled()) { await A.getByRole('button', { name: 'Kaydet', exact: true }).click(); await wait(1500); }
  const r = sql(`select (scenario->'organization'->>'enabled')||'|'||jsonb_array_length(scenario->'economy'->'activities')||'|'||(scenario->'organization'->>'max_active_per_role') from simulations where id='${simId}'`);
  if (r !== 'true|24|10') throw new Error('kaydedilen: ' + r); return r; });
await step('Organizasyon sekmesi: alt sektörler, ölçütler ve sorular görünür', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=org`); await A.getByText('Alt sektörlü organizasyon').waitFor({ timeout: 8000 });
  const n = await A.getByLabel('Alt sektör adı').count(); await A.getByText('Lider değerlendirmesi: sorular').waitFor();
  await shot(A, '01_organizasyon_sekmesi.png'); if (n !== 10) throw new Error('üretici alt sektör sayısı ' + n); return `${n} üretici alt sektörü`; });
await step('Ekonomi sekmesi: göstergeler kaynak/varsayım alanlarıyla ve başlangıç dengesi', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=ekonomi`); await A.getByText('Başlangıç arz–talep dengesi (model)').waitFor({ timeout: 8000 });
  const t = await A.locator('table').first().innerText(); await shot(A, '02_ekonomi_sekmesi.png');
  if (!/TÜİK/.test(await A.locator('input[aria-label="Nüfus kaynağı"]').inputValue())) throw new Error('nüfus kaynağı yok'); return t.split('\n').length + ' satır'; });
await step('Akış: yeni karar ekranı 4 seçenekle açılır, ↓ ile sıralama ve ayrıntı alanları var', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=akis`); await wait(1500);
  const before = await A.getByTitle('Aşağı taşı').count();
  const cb = A.getByRole('checkbox', { name: 'Üretici', exact: true }).first();
  if (await cb.isChecked()) throw new Error('ilk aşamada üretici kararı zaten var');
  await cb.check(); await wait(500);
  const after = await A.getByTitle('Aşağı taşı').count();
  await A.getByRole('button', { name: 'Düzenle' }).last().click(); await A.getByText('Seçenek ayrıntıları (alt sektör ve lider ekranlarında gösterilir)').first().waitFor();
  await A.getByText('Kaynak ekonomisine etkiler (JSON)').first().waitFor();
  await shot(A, '03_akis_4_secenek.png');
  await A.reload(); // kaydedilmeden bırakılır
  if (after - before !== 4) throw new Error(`eklenen seçenek ${after - before}`); return '4 seçenek eklendi (kaydedilmedi)'; });
await step('Onay ve yayın', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=yayin`); await A.getByRole('button', { name: /onaylıyorum/ }).click(); await wait(1500);
  await A.getByRole('button', { name: /Yayımla ve giriş bağlantısı/ }).click(); await wait(2500);
  slug = sql(`select join_slug from simulations where id='${simId}'`); sess = sql(`select id from sessions where simulation_id='${simId}' and mode='live' and not archived`);
  if (sql(`select status from simulations where id='${simId}'`) !== 'published') throw new Error('yayımlanmadı'); return 'slug=' + slug; });
await step('Canlı panelde alt sektör/liderlik paneli ve kodlar gizli', async () => {
  await A.getByText('Alt sektör ve liderlik (canlı)').waitFor({ timeout: 10000 });
  const code = sql(`select code from subsectors where session_id='${sess}' and role='uretici' order by sort limit 1`);
  const txt = await A.locator('body').innerText(); if (txt.includes(code)) throw new Error('kod açıkta');
  await shot(A, '04_canli_org_panel.png'); return 'kodlar maskeli'; });

const sub = Object.fromEntries(sql(`select key||'='||code from subsectors where session_id='${sess}' and role='uretici'`).split('\n').map((l) => l.split('=')));
const gcode = Object.fromEntries(sql(`select role||'='||code from groups where session_id='${sess}'`).split('\n').map((l) => l.split('=')));

// ----- Mobil: alt sektör girişleri -----
const S1 = await ctx('alt1', MOB, true), S2 = await ctx('alt2', MOB, true), S3 = await ctx('kamu1', MOB, true);
const joinSub = async (p, code, name) => {
  await p.goto(`${BASE}/k/${slug}?kod=${code}`); await p.getByLabel('Adınız').fill(name);
  await p.getByRole('button', { name: 'Giriş yap' }).click(); await p.waitForURL(new RegExp(`/alan/${slug}`), { timeout: 10000 });
};
await step('QR bağlantısı (?kod=) alt sektör ekranına yönlendirir (mobil)', async () => {
  await S1.goto(`${BASE}/k/${slug}?kod=${sub.enerji}`);
  const v = await S1.getByLabel('Giriş kodu').inputValue(); if (v !== sub.enerji) throw new Error('kod ön dolmadı');
  await shot(S1, '05_kodla_giris_mobil.png');
  await S1.getByLabel('Adınız').fill('Mobil Enerji'); await S1.getByRole('button', { name: 'Giriş yap' }).click();
  await S1.waitForURL(new RegExp(`/alan/${slug}`), { timeout: 10000 }); await S1.getByText('Enerji üretimi').first().waitFor({ timeout: 8000 });
  return S1.url(); });
await step('İkinci alt sektör ve başka aktörden alt sektör girişi', async () => {
  await joinSub(S2, sub.tarim, 'Mobil Tarım');
  const kc = sql(`select code from subsectors where session_id='${sess}' and role='kamu' order by sort limit 1`); await joinSub(S3, kc, 'Mobil Kamu');
  return sql(`select count(*) from participants where session_id='${sess}' and kind='alt_sektor'`) + ' alt sektör katılımcısı'; });
await step('Alt sektör ekranı bekleme durumunda taşmasız (mobil)', async () => { await shot(S1, '06_alt_sektor_bekleme_mobil.png'); return noOverflow(S1); });

// ----- Lider değerlendirmesi -----
await step('Değerlendirme açılınca alt sektör ekranında form görünür ve yanıt kaydedilir', async () => {
  asAdmin(`select admin_leader_assessment('${sess}', true)`); await S1.reload(); await S1.getByText('Liderlik değerlendirmesi').waitFor({ timeout: 10000 });
  const qs = sc.leadership.questions;
  for (const q of qs) {
    if (q.type === 'acik') await S1.getByLabel(q.text).fill('Ortak yararı gözetir, herkesi dinlerim.');
    else await S1.locator(`input[name="${q.key}"]`).first().check();
  }
  await shot(S1, '07_lider_degerlendirme_mobil.png');
  await S1.getByRole('button', { name: 'Yanıtları gönder' }).click(); await wait(1500);
  const n = sql(`select count(*) from leader_answers where session_id='${sess}'`); if (n !== '1') throw new Error('yanıt ' + n);
  return 'toplam puan ' + sql(`select total from leader_answers where session_id='${sess}'`); });
let leaderCode;
await step('Yönetici panelinden lider atanır (değerlendirme sonucu)', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=yayin`); await A.getByText('Değerlendirme sonuçları').waitFor({ timeout: 10000 });
  await A.getByRole('button', { name: 'Lider ata' }).first().click(); await wait(2000);
  leaderCode = sql(`select leader_code from groups where session_id='${sess}' and role='uretici' and leader_code_active`);
  if (!leaderCode) throw new Error('lider kodu yok'); await shot(A, '08_lider_atandi.png'); return 'lider kodu üretildi (8 karakter: ' + (leaderCode.length === 8) + ')'; });

// ----- Lider girişi ve yetki sınırları -----
const L = await ctx('lider', MOB, true);
await step('Lider kodu lider ekranını açar (mobil)', async () => {
  await L.goto(`${BASE}/k/${slug}?kod=${leaderCode}`); await L.getByRole('button', { name: 'Giriş yap' }).click();
  await L.waitForURL(new RegExp(`/lider/${slug}`), { timeout: 10000 }); await L.getByText('Lider ekranı').waitFor({ timeout: 8000 }); return L.url(); });
await step('Alt sektör katılımcısı lider sayfasına giderse kendi ekranına yönlendirilir', async () => {
  await S2.goto(`${BASE}/lider/${slug}`); await S2.waitForURL(new RegExp(`/alan/${slug}`), { timeout: 10000 }); return S2.url(); });
await step('Normal grup kodu ile giriş eski grup ekranını açar (lider ekranı değil)', async () => {
  const G = await ctx('grup', MOB, true); await G.goto(`${BASE}/k/${slug}?kod=${gcode.tedarikci}`);
  await G.getByLabel('Adınız').fill('Eski Grup'); await G.getByRole('button', { name: 'Giriş yap' }).click();
  await G.waitForURL(new RegExp(`/oyun/${slug}`), { timeout: 10000 }); await G.goto(`${BASE}/lider/${slug}`); await wait(1500);
  const u = G.url(); const lid = await G.getByText('Lider ekranı').count(); await G.context().close(); if (u.includes('/lider/') || lid) throw new Error('lider sayfası açıldı: ' + u); return 'grup girişi → /oyun, /lider isteği → ' + u.replace(BASE, ''); });
await step('Eski rol seçerek giriş akışı çalışır', async () => {
  const G = await ctx('grup2', MOB, true); await G.goto(`${BASE}/k/${slug}`); await G.getByRole('button', { name: /Kamu/ }).first().click();
  await G.getByPlaceholder('GRUP KODU').fill(gcode.kamu); await G.getByPlaceholder('Adınız').fill('Eski Kamu'); await G.getByRole('button', { name: 'Gruba katıl' }).click();
  await G.waitForURL(new RegExp(`/oyun/${slug}`), { timeout: 10000 }); await G.context().close(); return 'ok'; });

// ----- Aşama açılır: öneri → ortak taslak → oy → iletim -----
await step('Aşama açılınca alt sektör ekranında seçenekler ayrıntılarıyla görünür', async () => {
  asAdmin(`select admin_leader_assessment('${sess}', false)`); asAdmin(`select admin_control('${sess}','next',null)`); asAdmin(`select admin_control('${sess}','next',null)`);
  await S1.reload(); await S1.getByText('Seçenekler ve önerileriniz').waitFor({ timeout: 10000 });
  const n = await S1.locator('button[aria-expanded]').count(); await S1.locator('button[aria-expanded]').first().click();
  await S1.getByText('Kaynak ve üretim etkileri (simülasyon modeli)').first().waitFor(); await S1.getByText('Ekonomik maliyet').first().waitFor();
  await shot(S1, '09_secenekler_ayrinti_mobil.png'); if (n < 4) throw new Error('seçenek ' + n); return `${n} seçenek; ${await noOverflow(S1)}`; });
const k1 = sc.stages.find((s) => s.key === 'k1'); const o1 = k1.decisions.uretici.options[0], o2 = k1.decisions.uretici.options[1];
await step('Alt sektörler gerekçeli öneri verir (iki farklı seçenek)', async () => {
  await S1.getByLabel('Öneri gerekçesi').fill('Arz güvenliği için hızlı çözüm.'); await S1.getByRole('button', { name: 'Bu seçeneği öner' }).click(); await wait(1500);
  await S2.reload(); await S2.getByText(o2.title).first().click(); await S2.getByLabel('Öneri gerekçesi').fill('Sulama suyu önceliği.'); await S2.getByRole('button', { name: 'Bu seçeneği öner' }).click(); await wait(1500);
  const n = sql(`select count(*) from sub_proposals where session_id='${sess}' and not withdrawn`); if (n !== '2') throw new Error('öneri ' + n); return n + ' öneri'; });
await step('Lider ekranında öneriler, görüş ayrılığı uyarısı ve destek eşiği görünür', async () => {
  await L.reload(); await L.getByText('Ortak karar ekranı: seçenekler ve öneriler').waitFor({ timeout: 10000 });
  await L.getByText(/Görüş ayrılığı/).waitFor(); await shot(L, '10_lider_ekrani_mobil.png'); return noOverflow(L); });
await step('Lider ortak karar taslağı açar; tek başına iletemez', async () => {
  await L.getByText(o1.title).first().click(); await L.getByLabel('Taslak notu').fill('Enerji önerisi, tarımın su kaygısıyla birlikte.');
  await L.getByRole('button', { name: 'Bu seçenekle ortak karar taslağı aç' }).click(); await wait(1500);
  const btn = L.getByRole('button', { name: 'Ortak kararı ilet' }); await btn.waitFor({ timeout: 8000 });
  if (await btn.isEnabled()) throw new Error('destek olmadan iletilebiliyor'); return 'iletme düğmesi destek gelene kadar kapalı'; });
await step('Alt sektör taslağı destekler, diğeri karşı çıkar', async () => {
  await S1.reload(); await S1.getByText('Ortak karar taslakları (oylamada)').waitFor({ timeout: 10000 });
  await S1.getByRole('button', { name: '✓ Destekle' }).click(); await wait(1200);
  await S2.reload(); await S2.getByLabel('Oy gerekçesi').fill('Su maliyeti yüksek.'); await S2.getByRole('button', { name: '✕ Karşı çık' }).click(); await wait(1200);
  await shot(S2, '11_oylama_mobil.png'); return sql(`select string_agg(support::text, ',') from joint_votes v join joint_drafts d on d.id=v.draft_id where d.session_id='${sess}'`); });
await step('Destek eşiği karşılanınca lider ortak kararı iletir; karar motora ulaşır', async () => {
  await L.reload(); const btn = L.getByRole('button', { name: 'Ortak kararı ilet' }); await btn.waitFor({ timeout: 8000 });
  await btn.click(); await wait(2000);
  const d = sql(`select option_key||'|'||status||'|'||via from decisions where session_id='${sess}' and stage_key='k1' and role='uretici' and status<>'void'`);
  await shot(L, '12_ortak_karar_iletildi_mobil.png'); if (!d.startsWith(o1.key)) throw new Error('karar ' + d); return d; });
await step('Alt sektör ekranında iletilen karar ve destek sayısı görünür', async () => {
  await S2.reload(); await S2.getByText('Ana aktörün iletilen kararı').waitFor({ timeout: 10000 }); return (await S2.getByText(/alt sektör desteği/).first().innerText()); });
await step('Alt sektör mesajlaşması ve lider → diğer aktör talebi', async () => {
  await S1.getByLabel('Mesaj', { exact: true }).fill('Gaz ithalatı için kamu desteği gerekli.'); await S1.getByRole('button', { name: 'Gönder', exact: true }).click(); await wait(1200);
  await L.reload(); await L.getByLabel('Alıcı').selectOption('kamu'); await L.getByLabel('Mesaj türü').selectOption('talep');
  await L.getByLabel('Mesaj', { exact: true }).fill('Kamu: acil gaz ithalatı izni talep ediyoruz.'); await L.getByRole('button', { name: 'Gönder', exact: true }).click(); await wait(1200);
  await S3.reload(); await S3.getByText('Diğer aktörlerden gelen:').waitFor({ timeout: 10000 }); return 'kamu alt sektörü talebi gördü'; });

// ----- Lider kodu yenileme: eski lider oturumu düşer -----
await step('Lider kodu yenilenince eski lider ekranı yetkisini kaybeder', async () => {
  asAdmin(`select admin_leader_code('${sess}','uretici','yenile')`); await L.reload(); await wait(3500);
  const u = L.url(); if (!u.includes(`/k/${slug}`)) throw new Error('hâlâ ' + u); return 'yönlendirildi: ' + u.replace(BASE, ''); });

// ----- Seyirci ekranı (konferans 1920×1080) -----
const V = await ctx('seyirci', { width: 1920, height: 1080 });
await step('Seyirci ekranı: kararlar, arz-talep, göstergeler, riskler (1920×1080)', async () => {
  asAdmin(`select admin_proposal_public(id, true) from sub_proposals where session_id='${sess}' limit 1`);
  await V.goto(`${BASE}/seyirci/${slug}`); await V.getByTestId('kararlar').waitFor({ timeout: 12000 }); await wait(4500); await V.reload(); await V.getByTestId('arz-talep').waitFor({ timeout: 10000 });
  await V.getByTestId('gostergeler').waitFor(); await V.getByTestId('arz-elektrik').waitFor();
  const t = await V.locator('body').innerText(); await V.screenshot({ path: SH + '13_seyirci_1920.png' });
  if (!t.includes(o1.title)) throw new Error('karar başlığı yok'); if (!/Açık/.test(t)) throw new Error('elektrik açığı görünmüyor');
  return `${await noOverflow(V)}; öneri bölümü: ${await V.getByTestId('oneriler').count()}`; });
await step('Seyirci ekranında kişisel veri ve kod yok', async () => {
  const t = await V.locator('body').innerText(); const html = await V.content();
  const names = sql(`select string_agg(display_name, '|') from participants where session_id='${sess}'`).split('|');
  const codes = sql(`select string_agg(code, '|') from subsectors where session_id='${sess}'`).split('|').concat(Object.values(gcode));
  const leak = [...names.filter((n) => n && (t.includes(n) || html.includes(n))), ...codes.filter((c) => html.includes(c))];
  if (leak.length) throw new Error('sızıntı: ' + leak.slice(0, 3).join(', ')); return `${names.length} ad, ${codes.length} kod denetlendi`; });
await step('Seyirci API yanıtı önbellek başlığı taşır ve token/ad içermez', async () => {
  const r = await fetch(`${BASE}/api/seyirci/${slug}`); const body = await r.text(); const cc = r.headers.get('cache-control');
  const tokens = sql(`select string_agg(token::text, '|') from participants where session_id='${sess}'`).split('|');
  if (tokens.some((x) => body.includes(x))) throw new Error('token sızıntısı'); if (!/s-maxage=3/.test(cc)) throw new Error('cache-control ' + cc);
  return cc; });
await step('Seyirci ekranı 1280×720 projeksiyonda da taşmasız', async () => { await V.setViewportSize({ width: 1280, height: 720 }); await wait(500); await V.screenshot({ path: SH + '14_seyirci_1280.png', fullPage: true }); return noOverflow(V); });
await step('Eski projeksiyon ekranı (/ekran) çalışmaya devam eder', async () => { await V.goto(`${BASE}/ekran/${slug}`); await V.getByText('Ülke Gıda Sistemi İstikrarı').waitFor({ timeout: 10000 }); return 'ok'; });

// ----- Yönetici: canlı ekonomi kartı ve rapor -----
await step('Yönetici canlı panelinde ekonomi özeti (elektrik açığı ve zincir etkisi)', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=yayin`); await A.getByText(/Kaynak ekonomisi \(dönem/).waitFor({ timeout: 10000 }); await shot(A, '15_canli_ekonomi.png'); return 'ok'; });
await step('Final raporu üç karar düzeyi ve ekonomi bölümüyle oluşturulur', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=rapor`); await A.getByRole('button', { name: /Final raporu oluştur|Raporu yeniden oluştur/ }).click();
  await A.getByText('Alt sektörler, ortak kararlar ve kaynak ekonomisi').waitFor({ timeout: 10000 });
  await A.getByText('Ortak yarar ve grup çıkarı değerlendirmesi').waitFor(); await A.getByText('Liderlik kayıtları').waitFor();
  const t = await A.locator('body').innerText(); await shot(A, '16_final_rapor.png');
  if (t.includes('Mobil Enerji')) throw new Error('raporda kişi adı'); return 'ok'; });

writeFileSync('/tmp/kzlogs2/ui_org.json', JSON.stringify({ res, consoleErrs }, null, 1));
console.log('\nKonsol hataları:', consoleErrs.length); consoleErrs.slice(0, 8).forEach((e) => console.log('  ' + e.slice(0, 220)));
console.log(`ÖZET ${res.filter((r) => r[1]).length} geçti / ${res.filter((r) => !r[1]).length} kaldı`);
await browser.close();
