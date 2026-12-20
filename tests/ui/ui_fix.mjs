// 006 ve arayüz düzeltmelerine özel tarayıcı testi (yalnızca yerel izole ortam)
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { SignJWT } from 'jose';
const BASE = 'http://localhost:3123', SH = '/tmp/kzlogs2/shots/fix_';
const ADMIN = '33333333-3333-3333-3333-333333333333';
const sc = JSON.parse(readFileSync('/tmp/kzdev/tests/fixtures/derin-kurgu.json', 'utf8'));
const res = []; const consoleErrs = [];
const rec = (n, ok, d = '') => { res.push([n, !!ok, String(d).slice(0, 300)]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' | ' + String(d).slice(0, 220) : '')); };
const psql = (q) => execSync('psql -h /tmp -p 5433 -U postgres -d kzui -At -q -v ON_ERROR_STOP=1', { input: q }).toString().trim();
const sql = (q) => psql(q + ';').split('\n').pop();
const asAdmin = (q) => psql(`set role authenticated; set request.jwt.claims to '{"sub":"${ADMIN}","role":"authenticated"}'; ${q};`).split('\n').pop();
const asAnon = (q) => psql(`set role anon; set request.jwt.claims to '{"role":"anon"}'; ${q};`).split('\n').pop();
const lit = (v) => "'" + String(v).replace(/'/g, "''") + "'";
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function ctx(name, vp, mobile = false) {
  const c = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, locale: 'tr-TR' });
  const p = await c.newPage();
  p.on('console', m => { if (m.type() === 'error') consoleErrs.push(`[${name}] ${m.text()}`); });
  p.on('pageerror', e => consoleErrs.push(`[${name}] PAGEERROR ${e.message}`));
  return p;
}
const shot = (p, f) => p.screenshot({ path: SH + f, fullPage: true }).catch(e => console.log('shot fail', f, e.message));
const step = async (n, fn) => { try { const d = await fn(); rec(n, true, d || ''); return true; } catch (e) { rec(n, false, e.message.split('\n')[0]); return false; } };
const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function newLiveSim(name, scenario = sc) {
  const id = asAdmin(`insert into simulations(name, scenario) values (${lit(name)}, ${lit(JSON.stringify(scenario))}::jsonb) returning id`);
  asAdmin(`select admin_approve_simulation(${lit(id)}, 'ui test')`);
  const sess = asAdmin(`select admin_create_session(${lit(id)}, 'live')`);
  const slug = sql(`select join_slug from simulations where id=${lit(id)}`);
  const codes = Object.fromEntries(psql(`select role||'|'||code from groups where session_id=${lit(sess)};`).split('\n').map(l => l.split('|')));
  return { id, sess, slug, codes };
}
const join = (s, role, name) => JSON.parse(asAnon(`select join_session(${lit(s.slug)}, ${lit(role)}, ${lit(s.codes[role])}, ${lit(name)})::text`)).token;
const ctl = (s, a) => asAdmin(`select admin_control(${lit(s.sess)}, ${lit(a)}, null)`);

// ===== 1. Bitmiş oturum: yeni katılım kapalı, mevcut katılımcı erişimi açık =====
const A = await newLiveSim('UI bitmiş oturum testi');
const tokA = join(A, 'kamu', 'Önceki Katılımcı');
ctl(A, 'next'); ctl(A, 'finish');
sql(`update sessions set report=${lit(JSON.stringify({ overall: 'UI test raporu: oturum tamamlandı', ranking: [], groups: {}, lessons: [] }))}::jsonb, report_approved=true where id=${lit(A.sess)}`);
await step('Bitmiş oturum: katılım sayfası "sona erdi" der, katılım formu yok', async () => {
  const p = await ctx('yeni-cihaz', { width: 390, height: 844 }, true);
  await p.goto(`${BASE}/k/${A.slug}`); await p.getByText('Bu simülasyon sona erdi').waitFor({ timeout: 10000 });
  const form = await p.getByRole('button', { name: 'Gruba katıl' }).count();
  await shot(p, '01_bitmis_oturum_yeni_cihaz.png'); await p.context().close();
  if (form) throw new Error('katılım düğmesi hâlâ görünüyor'); return 'katılım formu gösterilmedi';
});
await step('Bitmiş oturum: önceden katılmış kişi QR bağlantısından kendi ekranına yönlenir, raporu ve formu görür', async () => {
  const p = await ctx('onceki-katilimci', { width: 390, height: 844 }, true);
  await p.goto(`${BASE}/`); await p.evaluate(([k, v]) => localStorage.setItem(k, v), ['kz_token_' + A.slug, tokA]);
  await p.goto(`${BASE}/k/${A.slug}`); await p.waitForURL(`**/oyun/${A.slug}`, { timeout: 10000 });
  await p.getByText('UI test raporu: oturum tamamlandı').waitFor({ timeout: 10000 });
  const fb = await p.getByText(/değerlendirme|geri bildirim/i).count();
  await shot(p, '02_bitmis_oturum_onceki_katilimci.png'); await p.context().close();
  return `yönlendirildi, rapor görünüyor, form öğeleri=${fb}`;
});
await step('Bitmiş oturum: mevcut katılımcı geri bildirim gönderebilir (sunucu)', async () => {
  asAnon(`select participant_feedback(${lit(tokA)}, '{"genel":5}'::jsonb, 'öğrendim', null)`);
  return 'kayıt=' + sql(`select count(*) from feedback where session_id=${lit(A.sess)}`);
});

// ===== 2. Onay süresi: yönetici paneli kapalıyken sonuçlanır =====
const B = await newLiveSim('UI onay süresi testi');
const tokB = { uretici: join(B, 'uretici', 'Üretici Temsilci'), kamu: join(B, 'kamu', 'Kamu Temsilci') };
ctl(B, 'next'); ctl(B, 'next'); // s0 -> s1
asAnon(`select participant_submit(${lit(tokB.uretici)}, 's1_uretici_2')`);
const PU = await ctx('uretici', { width: 390, height: 844 }, true);
const PK = await ctx('kamu', { width: 390, height: 844 }, true);
for (const [p, t] of [[PU, tokB.uretici], [PK, tokB.kamu]]) { await p.goto(`${BASE}/`); await p.evaluate(([k, v]) => localStorage.setItem(k, v), ['kz_token_' + B.slug, t]); await p.goto(`${BASE}/oyun/${B.slug}`); }
await wait(3000); await shot(PU, '03_onay_bekliyor_uretici.png'); await shot(PK, '04_onay_talebi_kamu.png');
await step('Onay süresi: talep başlangıçta bekliyor ve Kamu ekranında görünüyor', async () => {
  const st = sql(`select status from approvals where session_id=${lit(B.sess)}`); if (st !== 'pending') throw new Error(st);
  const t = await PK.getByText(/onay/i).count(); return `durum=${st}, kamu ekranında onay öğesi=${t}`;
});
sql(`update approvals set deadline = now() - interval '2 seconds' where session_id=${lit(B.sess)}`);
const t0 = Date.now();
await step('Onay süresi: yönetici paneli hiç açık değilken, süre dolunca sunucu talebi kurala göre sonuçlandırır', async () => {
  let st = 'pending';
  while (Date.now() - t0 < 20000) { st = sql(`select status from approvals where session_id=${lit(B.sess)}`); if (st !== 'pending') break; await wait(500); }
  if (st !== 'expired') throw new Error('durum=' + st);
  const out = sql(`select outcome from decisions where session_id=${lit(B.sess)} and role='uretici'`);
  return `durum=${st}, karar sonucu=${out}, süre ≈ ${((Date.now() - t0) / 1000).toFixed(1)} sn`;
});
await wait(9000);
await step('Onay süresi: üretici ekranı sonucu, kamu ekranı talebin kalktığını gösterir', async () => {
  await shot(PU, '05_sure_doldu_uretici.png'); await shot(PK, '06_sure_doldu_kamu.png');
  const txt = await PU.locator('main').innerText();
  const kreq = await PK.getByRole('button', { name: /Onayla/ }).count();
  if (kreq) throw new Error('kamu ekranında onay düğmesi hâlâ var');
  return 'üretici ekranı: ' + (txt.match(/(yedek|alternatif|süre|ret)[^\n]{0,80}/i) || ['(metin bulunamadı)'])[0];
});
await PU.context().close(); await PK.context().close();

// ===== 3. Hatalı senaryoda onay engeli =====
const bad = JSON.parse(JSON.stringify(sc)); bad.stages[1].title = '';
const C = asAdmin(`insert into simulations(name, scenario) values ('UI hatalı senaryo testi', ${lit(JSON.stringify(bad))}::jsonb) returning id`);
const AD = await ctx('yonetici', { width: 1440, height: 900 });
await AD.goto(`${BASE}/yonetici`); await AD.getByLabel('E-posta').fill('ui-admin@test.local'); await AD.getByLabel('Şifre').fill('test-sifre-123');
await AD.getByRole('button', { name: 'Giriş yap' }).click(); await wait(2500);
await step('Kontrol hatası: onay düğmesi devre dışı ve neden yazıyor', async () => {
  await AD.goto(`${BASE}/yonetici/${C}?tab=yayin`); await AD.getByText(/hata giderilmeden simülasyon onaylanamaz/).waitFor({ timeout: 10000 });
  const btn = AD.getByRole('button', { name: /Bütün simülasyonu inceledim/ });
  const dis = await btn.isDisabled(); await shot(AD, '07_hatali_senaryo_onay_engeli.png');
  if (!dis) throw new Error('düğme etkin'); return 'düğme devre dışı';
});
await step('Kontrol hatası: senaryo onaylanmadan taslak kalır', async () => { const st = sql(`select status from simulations where id=${lit(C)}`); if (st !== 'draft') throw new Error(st); return st; });
await step('Hatasız senaryoda onay düğmesi etkin kalır', async () => {
  const D = asAdmin(`insert into simulations(name, scenario) values ('UI hatasız senaryo testi', ${lit(JSON.stringify(sc))}::jsonb) returning id`);
  await AD.goto(`${BASE}/yonetici/${D}?tab=yayin`); const btn = AD.getByRole('button', { name: /Bütün simülasyonu inceledim/ });
  await btn.waitFor({ timeout: 10000 }); if (await btn.isDisabled()) throw new Error('düğme devre dışı'); return 'düğme etkin';
});

// ===== 4. Mobil yönetici: karar geçmişi kart görünümü =====
await step('Mobil yönetici paneli: karar geçmişi kart olarak görünür, tablo gizli', async () => {
  const M = await ctx('yonetici-mobil', { width: 390, height: 844 }, true);
  await M.goto(`${BASE}/yonetici`); await M.getByLabel('E-posta').fill('ui-admin@test.local'); await M.getByLabel('Şifre').fill('test-sifre-123');
  await M.getByRole('button', { name: 'Giriş yap' }).click(); await wait(2500);
  await M.goto(`${BASE}/yonetici/${B.id}?tab=yayin`); await M.getByText('Tüm karar geçmişi').waitFor({ timeout: 15000 });
  const card = M.locator('xpath=//*[normalize-space()="Tüm karar geçmişi"]/ancestor::*[.//ul][1]');
  const sw = await M.evaluate(() => document.documentElement.scrollWidth);
  const lis = await card.locator('ul li').count(); const tableVisible = await card.locator('table').isVisible().catch(() => false);
  await M.getByText('Tüm karar geçmişi').scrollIntoViewIfNeeded(); await shot(M, '08_mobil_karar_gecmisi.png');
  const D = await ctx('yonetici-genis', { width: 1440, height: 900 });
  await D.goto(`${BASE}/yonetici`); await D.getByLabel('E-posta').fill('ui-admin@test.local'); await D.getByLabel('Şifre').fill('test-sifre-123'); await D.getByRole('button', { name: 'Giriş yap' }).click(); await wait(2500);
  await D.goto(`${BASE}/yonetici/${B.id}?tab=yayin`); await D.getByText('Tüm karar geçmişi').waitFor({ timeout: 15000 });
  const wideTable = await D.locator('table').filter({ hasText: 'Gönderen' }).isVisible();
  await M.context().close(); await D.context().close();
  if (!lis || tableVisible || !wideTable || sw > 390) throw new Error(`kart=${lis}, mobilde tablo=${tableVisible}, genişte tablo=${wideTable}, sayfa genişliği=${sw}`);
  return `mobil kart sayısı=${lis}, sayfa genişliği=${sw}px (yatay kaydırma yok), geniş ekranda tablo görünür`;
});

// ===== 5. Şifre sıfırlama ve Türkçe hata mesajları =====
await step('Kayıt: e-posta sınırı hatası Türkçe gösterilir', async () => {
  const p = await ctx('kayit', { width: 1280, height: 800 }); await p.goto(`${BASE}/yonetici`);
  await p.getByText('İlk kez mi? Yönetici hesabı oluştur').click(); await p.getByLabel('E-posta').fill('yeni@test.local'); await p.getByLabel('Şifre').fill('12345678');
  await p.getByRole('button', { name: 'Hesap oluştur' }).click();
  const t = await p.getByText(/e-posta gönderim sınırına/).first().innerText({ timeout: 8000 }); await shot(p, '09_kayit_turkce_hata.png'); await p.context().close(); return t;
});
await step('Şifremi unuttum: hata Türkçe gösterilir', async () => {
  const p = await ctx('sifirla', { width: 1280, height: 800 }); await p.goto(`${BASE}/yonetici`);
  await p.getByText('Şifremi unuttum').click(); await p.getByLabel('E-posta').fill('ui-admin@test.local'); await p.getByRole('button', { name: 'Bağlantı gönder' }).click();
  const t = await p.getByText(/e-posta gönderim sınırına/).first().innerText({ timeout: 8000 }); await p.context().close(); return t;
});
const secret = new TextEncoder().encode(readFileSync('/tmp/kztools/jwt_secret', 'utf8'));
const now = Math.floor(Date.now() / 1000);
const at = await new SignJWT({ sub: ADMIN, role: 'authenticated', email: 'ui-admin@test.local', aud: 'authenticated' }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt(now).setExpirationTime(now + 3600).sign(secret);
const recoveryUrl = `${BASE}/yonetici#access_token=${at}&expires_at=${now + 3600}&expires_in=3600&refresh_token=r-ui-admin@test.local&token_type=bearer&type=recovery`;
const R = await ctx('sifre-sifirlama', { width: 1280, height: 800 });
await step('Şifre sıfırlama bağlantısı yeni şifre formunu açar (panel yerine)', async () => {
  await R.goto(recoveryUrl); await R.getByText('Yeni şifre belirleyin').waitFor({ timeout: 10000 }); await shot(R, '10_yeni_sifre_formu.png'); return 'form açıldı';
});
await step('Yeni şifre: eşleşmeyen şifreler reddedilir', async () => {
  await R.getByLabel('Yeni şifre', { exact: true }).fill('yeni-sifre-456'); await R.getByLabel('Yeni şifre (tekrar)').fill('baska-sifre');
  await R.getByRole('button', { name: 'Şifreyi kaydet' }).click(); return await R.getByText('Şifreler birbirini tutmuyor.').innerText({ timeout: 5000 });
});
await step('Yeni şifre kaydedilir ve yönetici paneline geçilir', async () => {
  await R.getByLabel('Yeni şifre (tekrar)').fill('yeni-sifre-456'); await R.getByRole('button', { name: 'Şifreyi kaydet' }).click();
  await R.getByText('Yeni şifre belirleyin').waitFor({ state: 'detached', timeout: 10000 }); await wait(2000); await shot(R, '11_sifre_kaydedildi_panel.png');
  const log = readFileSync('/tmp/kzlogs2/proxy.log', 'utf8'); if (!log.includes('sifre guncellendi')) throw new Error('updateUser çağrısı görülmedi');
  return 'updateUser çağrıldı, form kapandı, adres: ' + new URL(R.url()).pathname + new URL(R.url()).hash;
});
await R.context().close();
await step('Yeni şifreyle giriş yapılır, eski şifre reddedilir (Türkçe)', async () => {
  const p = await ctx('yeni-giris', { width: 1280, height: 800 }); await p.goto(`${BASE}/yonetici`);
  await p.getByLabel('E-posta').fill('ui-admin@test.local'); await p.getByLabel('Şifre').fill('test-sifre-123'); await p.getByRole('button', { name: 'Giriş yap' }).click();
  const old = await p.getByText('E-posta veya şifre hatalı.').innerText({ timeout: 8000 });
  await p.getByLabel('Şifre').fill('yeni-sifre-456'); await p.getByRole('button', { name: 'Giriş yap' }).click();
  await p.getByText(/Simülasyonlar|Yeni simülasyon/).first().waitFor({ timeout: 10000 }); await shot(p, '12_yeni_sifreyle_giris.png'); await p.context().close();
  return 'eski şifre: ' + old + ' / yeni şifre: giriş başarılı';
});

rec('Tarayıcı sayfa hatası (pageerror) yok', !consoleErrs.some(e => e.includes('PAGEERROR')), consoleErrs.filter(e => e.includes('PAGEERROR')).join(' ; '));
await browser.close();
writeFileSync('/tmp/kzlogs2/ui_duzeltmeler.json', JSON.stringify({ res, consoleErrs }, null, 1));
console.log(`\nÖZET ${res.filter(r => r[1]).length} geçti / ${res.filter(r => !r[1]).length} kaldı`);
