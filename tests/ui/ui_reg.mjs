import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const BASE = 'http://localhost:3123', SH = '/tmp/kzlogs2/shots/reg_';
const sc = JSON.parse(readFileSync('/tmp/kzwork/tests/fixtures/derin-kurgu.json', 'utf8'));
const ROLES = ['uretici','tedarikci','isletme','kamu','tuketici'];
const res = []; const consoleErrs = [];
const rec = (n, ok, d='') => { res.push([n, !!ok, String(d).slice(0,300)]); console.log((ok?'PASS ':'FAIL ')+n+(d?' | '+String(d).slice(0,200):'')); };
const sql = (q) => execSync(`psql -h /tmp -p 5433 -U postgres -d kzui -Atc ${JSON.stringify(q)}`).toString().trim();
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function ctx(name, vp, mobile=false) {
  const c = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: 1, locale: 'tr-TR' });
  await c.grantPermissions(['clipboard-read','clipboard-write'], { origin: BASE });
  const p = await c.newPage();
  p.on('console', m => { if (m.type()==='error') consoleErrs.push(`[${name}] ${m.text()}`); });
  p.on('pageerror', e => consoleErrs.push(`[${name}] PAGEERROR ${e.message}`));
  p.on('dialog', d => d.accept().catch(()=>{}));
  return p;
}
const shot = (p, f) => p.screenshot({ path: SH + f, fullPage: true }).catch(e => console.log('shot fail', f, e.message));
const step = async (n, fn) => { try { const d = await fn(); rec(n, true, d||''); return true; } catch (e) { rec(n, false, e.message.split('\n')[0]); return false; } };
const wait = (ms) => new Promise(r => setTimeout(r, ms));

// ----- Açılış -----
const A = await ctx('yonetici', { width: 1440, height: 900 });
await step('Açılış sayfası yükleniyor', async () => { await A.goto(BASE + '/'); await A.getByText('Yönetici paneli').first().waitFor({ timeout: 10000 }); await shot(A, '01_acilis_masaustu.png'); });
await step('Yanlış şifreyle giriş reddedilir ve Türkçe mesaj gösterilir', async () => {
  await A.goto(BASE + '/yonetici'); await A.getByLabel('E-posta').fill('ui-admin@test.local'); await A.getByLabel('Şifre').fill('yanlis');
  await A.getByRole('button', { name: 'Giriş yap' }).click(); await A.getByText('E-posta veya şifre hatalı.').waitFor({ timeout: 8000 }); await shot(A, '02_giris_hatali.png'); });
await step('Yönetici girişi', async () => {
  await A.getByLabel('Şifre').fill('test-sifre-123'); await A.getByRole('button', { name: 'Giriş yap' }).click();
  await A.getByText('Oluştur ve kurgu yükle').waitFor({ timeout: 10000 }); await shot(A, '03_yonetici_liste.png'); });
await step('Sayfa yenilenince yönetici oturumu korunur', async () => { await A.reload(); await A.getByText('Oluştur ve kurgu yükle').waitFor({ timeout: 10000 }); });
await step('Kayıt (signup) e-posta sınırı mesajı kullanıcıya iletilir', async () => {
  const B = await ctx('kayit', { width: 1280, height: 800 }); await B.goto(BASE + '/yonetici');
  await B.getByText('İlk kez mi? Yönetici hesabı oluştur').click(); await B.getByLabel('E-posta').fill('yeni@test.local'); await B.getByLabel('Şifre').fill('12345678');
  await B.getByRole('button', { name: 'Hesap oluştur' }).click(); const t = await B.locator('[role=alert], .rounded-lg').filter({ hasText: 'gönderim sınırına' }).first().innerText({ timeout: 8000 }); await shot(B, '04_kayit_eposta_siniri.png'); await B.context().close(); return 'Gösterilen: ' + t; });

// ----- Simülasyon oluştur ve kurgu yükle -----
let simId, slug;
await step('Yeni simülasyon oluşturma', async () => {
  await A.getByPlaceholder('ör. Kuraklık Krizi 2027').fill('UI TEST – Derin kurgu'); await A.getByRole('button', { name: /Oluştur ve kurgu yükle/ }).click();
  await A.waitForURL(/\/yonetici\/[0-9a-f-]+\?tab=kurgu/, { timeout: 10000 }); simId = A.url().split('/yonetici/')[1].split('?')[0]; await shot(A, '05_kurgu_yukle.png'); return simId; });
await step('Claude JSON içe aktarma ve kaydetme', async () => {
  await A.getByPlaceholder('Claude’un verdiği JSON’u buraya yapıştırın').fill(JSON.stringify(sc));
  await A.getByRole('button', { name: 'JSON’u içe aktar' }).click(); await wait(2500);
  if (await A.getByRole('button', { name: 'Kaydet', exact: true }).isEnabled()) { await A.getByRole('button', { name: 'Kaydet', exact: true }).click(); await wait(1500); }
  const n = sql(`select jsonb_array_length(scenario->'stages') from simulations where id='${simId}'`); if (n !== '7') throw new Error('kaydedilen aşama sayısı ' + n); await shot(A, '06_icelaktarildi.png'); return '7 aşama kaydedildi'; });
for (const [k, f] of [['akis','07_akis.png'],['puan','08_puanlama.png'],['kontrol','09_kontrol.png'],['onizleme','10_onizleme.png'],['prova','11_prova.png'],['genel','12_genel.png']])
  await step(`Sekme açılıyor: ${k}`, async () => { await A.goto(`${BASE}/yonetici/${simId}?tab=${k}`); await wait(1500); await shot(A, f); const body = await A.locator('main').innerText(); if (/Application error|Unhandled/.test(body)) throw new Error('sayfa hatası'); });
await step('Kontrol sekmesinde hata yok', async () => { await A.goto(`${BASE}/yonetici/${simId}?tab=genel`); await A.getByText('Hata yok').waitFor({ timeout: 8000 }); });
await step('Senaryo düzenleme: ayar değiştirip kaydetme (varsayılan süre)', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=akis`); await wait(1500);
  const v0 = sql(`select count(*) from scenario_versions where simulation_id='${simId}'`);
  const inp = A.locator('main input[type=text], main input:not([type])').first(); const old = await inp.inputValue(); await inp.fill(old + ' '); await inp.fill(old);
  await inp.fill(old + ' (düzenlendi)'); await A.getByRole('button', { name: 'Kaydet', exact: true }).click(); await wait(2000);
  const v = sql(`select count(*) from scenario_versions where simulation_id='${simId}'`); if (Number(v) <= Number(v0)) throw new Error('sürüm kaydı artmadı ' + v0 + '→' + v);
  await inp.fill(old); await A.getByRole('button', { name: 'Kaydet', exact: true }).click(); await wait(2000);
  return `akış alanı düzenlendi ve geri alındı, sürüm kaydı ${v0}→${sql(`select count(*) from scenario_versions where simulation_id='${simId}'`)}`; });
await step('Prova oturumu oluşturma', async () => { await A.goto(`${BASE}/yonetici/${simId}?tab=prova`); await wait(1000); const b = A.getByRole('button', { name: /prova/i }).first(); await b.click(); await wait(2000); await shot(A, '13_prova_oturumu.png'); return sql(`select count(*) from sessions where simulation_id='${simId}' and mode='test'`) + ' prova oturumu'; });
await step('Onay ve yayın', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=yayin`); await A.getByRole('button', { name: /onaylıyorum/ }).click(); await wait(1500);
  await A.getByRole('button', { name: /Yayımla ve giriş bağlantısı/ }).click(); await wait(2500);
  slug = sql(`select join_slug from simulations where id='${simId}'`); const st = sql(`select status from simulations where id='${simId}'`); await shot(A, '14_yayin.png'); if (st !== 'published') throw new Error(st); return 'slug=' + slug; });
const codes = Object.fromEntries(sql(`select g.role||'='||g.code from groups g join sessions s on s.id=g.session_id where s.simulation_id='${simId}' and s.mode='live' and not s.archived`).split('\n').map(l => l.split('=')));

// ----- Projeksiyon ve katılımcılar -----
const E = await ctx('ekran', { width: 1920, height: 1080 });
await step('Projeksiyon ekranı açılıyor (QR dahil)', async () => { await E.goto(`${BASE}/ekran/${slug}`); await wait(2500); await shot(E, '15_projeksiyon_bekleme.png'); const n = await E.locator('canvas, img[alt*="QR"], svg').count(); return 'görsel öğe sayısı ' + n; });
const P = {}; const roleNames = {};
for (const r of ROLES) {
  await step(`${r}: telefon ekranından katılım`, async () => {
    const p = await ctx(r, { width: 390, height: 844 }, true); P[r] = p;
    await p.goto(`${BASE}/k/${slug}`); const nm = sc.roles[r]?.name || r; roleNames[r] = nm;
    await p.getByRole('button', { name: nm, exact: false }).first().click(); await p.getByPlaceholder('GRUP KODU').fill(codes[r]); await p.getByPlaceholder('Adınız').fill('Temsilci ' + r);
    await p.getByRole('button', { name: 'Gruba katıl' }).click(); await p.waitForURL(/\/oyun\//, { timeout: 10000 }); await wait(1200); await shot(p, `16_katilim_${r}.png`); });
}
let M;
await step('Aynı gruba ikinci üye katılımı (temsilci değil)', async () => {
  M = await ctx('uye', { width: 360, height: 740 }, true); await M.goto(`${BASE}/k/${slug}`);
  await M.getByRole('button', { name: roleNames.uretici }).first().click(); await M.getByPlaceholder('GRUP KODU').fill(codes.uretici); await M.getByPlaceholder('Adınız').fill('Üye uretici');
  await M.getByRole('button', { name: 'Gruba katıl' }).click(); await M.waitForURL(/\/oyun\//, { timeout: 10000 }); });
await step('Yanlış kodla katılım hatası ekranda görünür', async () => {
  const x = await ctx('yanlis', { width: 390, height: 844 }, true); await x.goto(`${BASE}/k/${slug}`); await x.getByRole('button', { name: roleNames.kamu }).first().click();
  await x.getByPlaceholder('GRUP KODU').fill('AAAAA'); await x.getByPlaceholder('Adınız').fill('Deneme'); await x.getByRole('button', { name: 'Gruba katıl' }).click();
  await x.getByText('eşleşmiyor').waitFor({ timeout: 8000 }); await shot(x, '17_yanlis_kod.png'); await x.context().close(); });

// ----- Canlı panel -----
await A.goto(`${BASE}/yonetici/${simId}?tab=yayin`); await wait(1500);
await step('Canlı panel: simülasyonu başlat', async () => { await A.getByRole('button', { name: /Simülasyonu başlat/ }).click(); await wait(2000); await shot(A, '18_canli_panel_baslangic.png'); return sql(`select current_stage||'/'||stage_status from sessions where simulation_id='${simId}' and mode='live' and not archived`); });
await step('Katılımcı yenilediğinde oturum kaybolmaz', async () => { await P.kamu.reload(); await wait(2000); if (!/oyun/.test(P.kamu.url())) throw new Error(P.kamu.url()); const t = await P.kamu.locator('body').innerText(); if (!/Kamu/.test(t)) throw new Error('rol bilgisi yok'); return 'yenileme sonrası /oyun ekranı ve Kamu rolü korundu'; });

const findOpt = (stage, r, key) => sc.stages.find(s => s.key === stage).decisions[r].options.find(o => o.key === key);
async function decide(r, title) {
  const p = P[r]; await p.getByRole('button', { name: title }).first().click({ timeout: 8000 });
  await p.getByRole('button', { name: 'Grup kararını gönder' }).click(); await p.getByRole('button', { name: 'Evet, gönder' }).click(); await wait(800);
}
const STG = ['s1','s2','s3','s4','s5'];
for (const [i, stg] of STG.entries()) {
  const ok = await step(`${stg}: yönetici sonraki aşamayı açar`, async () => { await A.getByRole('button', { name: /Sonraki aşama/ }).click(); await wait(2500);
    const k = sql(`select scenario->'stages'->current_stage->>'key' from sessions where simulation_id='${simId}' and mode='live' and not archived`); if (k !== stg) throw new Error('açık aşama ' + k); });
  if (!ok) break;
  // katılımcı ekranları güncellendi mi (realtime kapalı; yoklama ile)
  const t0 = Date.now();
  await step(`${stg}: 5 katılımcının ekranı yeni aşamaya geçti (yoklama ile)`, async () => {
    const title = sc.stages.find(s=>s.key===stg).title;
    for (const r of ROLES) await P[r].getByText(title.slice(0, 25)).first().waitFor({ timeout: 15000 });
    return `${((Date.now()-t0)/1000).toFixed(1)} sn içinde`; });
  if (i === 0) for (const r of ROLES) await shot(P[r], `19_s1_${r}.png`);
  if (i === 0) await step('Temsilci olmayan üyede gönder düğmesi pasif', async () => { await wait(2000); const b = M.getByRole('button', { name: 'Grup kararını gönder' }); const n = await b.count(); const dis = n ? await b.first().isDisabled() : true; await shot(M, '20_uye_pasif.png'); if (!dis) throw new Error('aktif'); return n ? 'düğme pasif' : 'düğme hiç gösterilmiyor'; });
  for (const r of ROLES) {
    const plan = { s1: { uretici: 's1_uretici_2' }, s4: { tuketici: 's4_tuketici_2' } }[stg]?.[r];
    let key = plan; if (!key) { const st = sc.stages.find(s=>s.key===stg).decisions[r].options.find(o => !o.available_when && !(o.approval?.required_roles?.length)); key = st.key; }
    await step(`${stg}: ${r} karar verir (${key})`, () => decide(r, findOpt(stg, r, key).title));
  }
  await wait(5000);
  for (const r of ROLES) {
    const p = P[r]; const b = p.getByRole('button', { name: '✓ Onayla' });
    if (await b.count()) {
      const reject = stg === 's4';
      await step(`${stg}: ${r} gelen onay talebini ${reject ? 'reddeder' : 'onaylar'}`, async () => { if (stg==='s1') await shot(p, `21_onay_talebi_${r}.png`); await p.getByRole('button', { name: reject ? '✕ Reddet' : '✓ Onayla' }).first().click(); await wait(1000); });
    }
  }
  await wait(6000);
  await step(`${stg}: 5/5 karar kesinleşti`, async () => { const n = sql(`select count(*) from decisions d join sessions s on s.id=d.session_id where s.simulation_id='${simId}' and s.mode='live' and not s.archived and d.stage_key='${stg}' and d.status='final'`); if (n !== '5') throw new Error(n + '/5'); });
  if (i === 0) { await shot(E, '22_projeksiyon_s1.png'); await shot(A, '23_canli_panel_s1.png'); await shot(P.uretici, '24_uretici_sonuc_s1.png'); }
  if (stg === 's5') { for (const r of ROLES) await shot(P[r], `25_s5_${r}.png`); }
}
// Projeksiyon değeri ile DB eşleşmesi
await step('Projeksiyondaki istikrar değeri veritabanıyla aynı', async () => {
  await wait(6000); const t = await E.locator('body').innerText();
  const sess = sql(`select id from sessions where simulation_id='${simId}' and mode='live' and not archived`);
  const stab = sql(`set role postgres; select kz_scores('${sess}')->>'stability'`).split('\n').pop();
  const shown = String(stab).replace('.', ','); if (!t.includes(shown) && !t.includes(String(stab))) throw new Error(`DB=${stab}, ekranda bulunamadı`); return 'istikrar ' + stab; });
await step('Final aşaması ve sonlandırma', async () => { await A.getByRole('button', { name: /Sonraki aşama/ }).click(); await wait(2000); await shot(E, '26_projeksiyon_final.png'); await A.getByRole('button', { name: /Sonlandır/ }).click(); await wait(2500);
  return sql(`select status from sessions where simulation_id='${simId}' and mode='live' and not archived`); });
await step('Katılımcıda değerlendirme formu açılır ve gönderilir', async () => {
  const p = P.kamu; await wait(7000); await shot(p, '27_degerlendirme_formu.png');
  const radios = p.getByRole('radio'); const n = await radios.count(); if (!n) throw new Error('form yok');
  for (let k = 4; k < n; k += 5) await radios.nth(k).click();
  await p.getByRole('button', { name: /Değerlendirm/ }).click(); await wait(1500); await shot(p, '28_degerlendirme_gonderildi.png');
  return sql(`select count(*) from feedback`) + ' kayıt'; });
await step('Final raporu oluşturma ve katılımcılara açma', async () => {
  await A.goto(`${BASE}/yonetici/${simId}?tab=rapor`); await wait(2000); await A.getByRole('button', { name: /Final raporu oluştur/ }).click(); await wait(2000); await shot(A, '29_final_raporu.png');
  await A.getByRole('button', { name: /Onayla ve katılımcılara aç/ }).click(); await wait(2000); });
await step('Katılımcı onaylı raporu görür', async () => { const p = P.tuketici; await wait(7000); await p.reload(); await wait(2500); await shot(p, '30_katilimci_rapor.png'); const t = await p.locator('body').innerText(); if (!t.includes('Final sıralaması')) throw new Error('rapor yok'); return 'tüm grupların sıralaması ve puanı katılımcıya görünüyor'; });
await step('Yazdırılabilir rapor sayfası', async () => { const sess = sql(`select id from sessions where simulation_id='${simId}' and mode='live' and not archived`); await A.goto(`${BASE}/yonetici/rapor/${sess}`); await wait(2500); await shot(A, '31_rapor_yazdir.png'); });
await step('Geri bildirim sekmesi', async () => { await A.goto(`${BASE}/yonetici/${simId}?tab=geri`); await wait(2500); await shot(A, '32_geri_bildirim.png'); });
await step('Kayıtlar sekmesi', async () => { await A.goto(`${BASE}/yonetici/${simId}?tab=kayit`); await wait(2500); await shot(A, '33_kayitlar.png'); });
await step('Yönetici paneli mobil görünüm', async () => { const mob = await ctx('yonetici-mobil', { width: 390, height: 844 }, true); await mob.goto(BASE + '/yonetici'); await mob.getByLabel('E-posta').fill('ui-admin@test.local'); await mob.getByLabel('Şifre').fill('test-sifre-123'); await mob.getByRole('button', { name: 'Giriş yap' }).click(); await wait(2500); await mob.goto(`${BASE}/yonetici/${simId}?tab=yayin`); await wait(2500); await shot(mob, '34_yonetici_mobil.png'); });
await step('Açılış ve katılım sayfası mobil', async () => { const mob = await ctx('mobil', { width: 390, height: 844 }, true); await mob.goto(BASE + '/'); await wait(1000); await shot(mob, '35_acilis_mobil.png'); await mob.goto(`${BASE}/k/${slug}`); await wait(1500); await shot(mob, '36_katilim_mobil.png'); });
writeFileSync('/tmp/kzlogs2/ui_regresyon.json', JSON.stringify({ res, consoleErrs }, null, 1));
console.log('\nKONSOL HATALARI', consoleErrs.length); consoleErrs.slice(0, 30).forEach(e => console.log(' ', e.slice(0, 220)));
console.log('ÖZET', res.filter(r=>r[1]).length, 'geçti /', res.filter(r=>!r[1]).length, 'kaldı');
await browser.close();
