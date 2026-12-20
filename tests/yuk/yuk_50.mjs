// 50 katılımcılı eşzamanlı yük ve 5 karar aşamalı uçtan uca test.
// YALNIZCA YEREL, İZOLE ORTAM: localhost PostgreSQL + PostgREST + (sahte) kimlik vekili + next start. Canlı sistemle ilgisi yoktur.
// Ortam: PGDB (varsayılan kzui), REST (http://localhost:54321), WEB (http://localhost:3123), ANON (anon anahtarı), ADMIN_SUB (yönetici kullanıcı kimliği).
// kullanım: ANON=$(cat anon_key) node tests/yuk/yuk_50.mjs tests/fixtures/konferans-kurgu.json sonuc.json
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const PGDB = process.env.PGDB || 'kzui';
const REST = process.env.REST || 'http://localhost:54321';
const WEB = process.env.WEB || 'http://localhost:3123';
const ANON = process.env.ANON;
const ADMIN_SUB = process.env.ADMIN_SUB || '33333333-3333-3333-3333-333333333333';
const AUDIENCE = Number(process.env.AUDIENCE || 300);
if (!ANON) throw new Error('ANON anahtarı gerekli');
if (!/^(http:\/\/)(localhost|127\.0\.0\.1)/.test(REST) || !/^(http:\/\/)(localhost|127\.0\.0\.1)/.test(WEB)) throw new Error('Güvenlik: yalnızca localhost');

const sc = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const R = ['uretici', 'tedarikci', 'isletme', 'kamu', 'tuketici'];
const results = [];
const rec = (n, ok, d = '') => { results.push([n, !!ok, String(d).slice(0, 400)]); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d !== '' ? ' | ' + String(d).slice(0, 250) : '')); };
const psql = (q) => execFileSync('psql', ['-h', '/tmp', '-p', '5433', '-U', 'postgres', '-d', PGDB, '-At', '-q', '-v', 'ON_ERROR_STOP=1', '-c', q]).toString().trim();
const admin = (q) => psql(`set role authenticated; set request.jwt.claims to '{"sub":"${ADMIN_SUB}","role":"authenticated"}'; ${q}`).split('\n').pop();
const lit = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);

// ---- ölçüm ----
const lat = {}; const errs = {}; const unexpected = [];
async function rpc(fn, args, { expectError = false, ip } = {}) {
  const t0 = performance.now();
  const headers = { apikey: ANON, authorization: `Bearer ${ANON}`, 'content-type': 'application/json' };
  if (ip) headers['x-forwarded-for'] = ip;
  let r, body;
  try { r = await fetch(`${REST}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) }); body = await r.json().catch(() => null); }
  catch (e) { r = { ok: false, status: 0 }; body = { message: e.message }; }
  (lat[fn] ||= []).push(performance.now() - t0);
  if (!r.ok) { (errs[fn] ||= []).push(body?.message || r.status); if (!expectError) unexpected.push(`${fn}: ${body?.message || r.status}`); return { error: body?.message || String(r.status) }; }
  return { data: body };
}
async function web(path) {
  const t0 = performance.now(); let ok = false;
  try { const r = await fetch(WEB + path, { cache: 'no-store' }); ok = r.ok; await r.text(); } catch { ok = false; }
  (lat['GET ' + path.split('/').slice(0, 3).join('/')] ||= []).push(performance.now() - t0);
  if (!ok) unexpected.push('GET ' + path);
  return ok;
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const all = (arr) => Promise.all(arr);
const pick = (a, i) => a[i % a.length];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- kurulum (yönetici) ----
const sim = admin(`insert into simulations(name, scenario) values ('YÜK TESTİ 50 katılımcı', ${lit(JSON.stringify(sc))}::jsonb) returning id`);
admin(`select admin_approve_simulation(${lit(sim)},'yük testi')`);
const sess = admin(`select admin_create_session(${lit(sim)},'live')`);
const slug = psql(`select join_slug from simulations where id=${lit(sim)}`);
const ctl = (a) => admin(`select admin_control(${lit(sess)},${lit(a)},null)`);
const subs = psql(`select string_agg(role||'|'||key||'|'||code||'|'||coalesce(represented_by::text,''), ';' order by role, sort) from subsectors where session_id=${lit(sess)}`)
  .split(';').map((l) => { const [role, key, code, rep] = l.split('|'); return { role, key, code, rep }; });
rec('Kurulum: oturum ve 48 alt sektör (3 temsil ilişkisiyle)', subs.length === 48 && subs.filter((s) => s.rep).length === 3, `${subs.length} alt sektör`);

// ---- 1. 50 katılımcı aynı anda katılır (temsil edilmeyen her alt sektöre bir kişi; işletme 7 ve tüketici 8 alt sektörde ikinci kişiler) ----
const seats = [];
for (const r of R) {
  const own = subs.filter((s) => s.role === r && !s.rep);
  for (let i = 0; i < 10; i++) seats.push({ role: r, ...own[i % own.length], name: `Katılımcı ${r} ${i + 1}` });
}
const t1 = performance.now();
const joined = await all(seats.map((s, i) => rpc('join_by_code', { p_slug: slug, p_code: s.code, p_name: s.name }, { ip: `10.1.${Math.floor(i / 250)}.${i % 250}` })));
const joinMs = performance.now() - t1;
const P = seats.map((s, i) => ({ ...s, token: joined[i].data?.token, err: joined[i].error || joined[i].data?.error }));
rec('50 katılımcı aynı anda alt sektör koduyla katıldı', P.every((p) => p.token), `${P.filter((p) => p.token).length}/50, toplam ${Math.round(joinMs)} ms; hata: ${P.filter((p) => p.err).map((p) => p.err).slice(0, 2)}`);
const counts = psql(`select string_agg(g.role||':'||(select count(*) from participants p where p.group_id=g.id and p.kind='alt_sektor' and p.active), ',' order by g.role) from groups g where g.session_id=${lit(sess)}`);
rec('Her ana aktörde tam 10 etkin katılımcı (sınır yarış koşulunda aşılmadı)', counts.split(',').every((x) => x.endsWith(':10')), counts);
const extra = await rpc('join_by_code', { p_slug: slug, p_code: subs.find((s) => s.role === 'kamu' && s.rep).code, p_name: 'Fazla kişi' }, { expectError: true });
rec('11. kamu katılımcısı sınır nedeniyle reddedilir', extra.error && /dolu/.test(extra.error), extra.error);

// ---- 2. Lider değerlendirmesi: 50 kişi aynı anda yanıtlar, yönetici en yüksek puanlıyı atar ----
ctl('next');
admin(`select admin_leader_assessment(${lit(sess)},true)`);
const qs = sc.leadership.questions;
const answers = (i) => Object.fromEntries(qs.map((q) => [q.key, q.type === 'coktan' ? (i + q.key.length) % q.choices.length : `Yanıt ${i}: ortak yararı gözetir, alt sektörleri dinlerim.`]));
const ans = await all(P.map((p, i) => rpc('leader_answer_submit', { p_token: p.token, p_answers: answers(i) })));
rec('50 değerlendirme yanıtı aynı anda kaydedildi', ans.every((a) => !a.error) && psql(`select count(*) from leader_answers where session_id=${lit(sess)}`) === '50', ans.filter((a) => a.error).map((a) => a.error)[0] || '');
admin(`select admin_leader_assessment(${lit(sess)},false)`);
const leaders = {};
for (const r of R) {
  const pid = psql(`select la.participant_id from leader_answers la where la.session_id=${lit(sess)} and la.role='${r}' order by la.total desc, la.submitted_at limit 1`);
  const code = admin(`select admin_assign_leader(${lit(sess)},'${r}',${lit(pid)},'Değerlendirme birincisi (yük testi)')`);
  leaders[r] = (await rpc('join_by_code', { p_slug: slug, p_code: code, p_name: 'lider' })).data?.token;
}
rec('Beş lider atandı ve lider koduyla giriş yaptı', R.every((r) => leaders[r]), Object.keys(leaders).length);

// ---- 3. Beş karar aşaması ----
const crisis = sc.stages.filter((s) => s.type === 'decision').map((s) => s.key);
const ideals = {};
let audienceOk = 0, audienceTotal = 0;
for (const sk of crisis) {
  ctl('next');
  const cur = psql(`select scenario->'stages'->current_stage->>'key' from sessions where id=${lit(sess)}`);
  // Seyirci: AUDIENCE kişi ekranı açar (eşzamanlı) — önbellekli uç nokta
  const aud = all(Array.from({ length: AUDIENCE }, () => web(`/api/seyirci/${slug}`)));
  // 50 katılımcı ekranı yükler (get_org_state + get_participant_state)
  const st = await all(P.map((p) => rpc('get_org_state', { p_token: p.token })));
  await all(P.map((p) => rpc('get_participant_state', { p_token: p.token })));
  const opts = {}; for (const r of R) opts[r] = st[P.findIndex((p) => p.role === r)].data?.options?.map((o) => o.key) || [];
  // her katılımcı 1–2 öneri ve bir müzakere mesajı
  await all(P.map((p, i) => rpc('sub_propose', { p_token: p.token, p_option: pick(opts[p.role], i % 3 === 0 ? 0 : 1), p_rationale: `Gerekçe ${i}` })));
  await all(P.filter((_, i) => i % 2 === 0).map((p, i) => rpc('sub_propose', { p_token: p.token, p_option: pick(opts[p.role], 2 + i), p_rationale: 'İkinci öneri' })));
  await all(P.map((p, i) => rpc('org_message', { p_token: p.token, p_kind: i % 4 === 0 ? 'itiraz' : 'gorus', p_body: `Mesaj ${i}`, p_target_proposal: null, p_target_role: null })));
  // liderler: en çok önerilen seçenekle taslak
  const drafts = {};
  await all(R.map(async (r) => {
    const ls = (await rpc('get_org_state', { p_token: leaders[r] })).data;
    const tally = {}; for (const pr of ls.proposals) if (!pr.withdrawn) tally[pr.option_key] = (tally[pr.option_key] || 0) + 1;
    const best = Object.entries(tally).sort((a, b) => b[1] - a[1])[0]?.[0] || opts[r][0];
    drafts[r] = (await rpc('joint_draft_create', { p_token: leaders[r], p_kind: 'karar', p_option: best, p_approval: null, p_approve: null, p_note: 'Ortak karar' })).data;
  }));
  // 50 kişi aynı anda oy verir (%80 destek)
  await all(P.map((p, i) => rpc('joint_vote', { p_token: p.token, p_draft: drafts[p.role], p_support: i % 5 !== 4, p_comment: '' })));
  const sent = await all(R.map((r) => rpc('leader_send', { p_token: leaders[r], p_draft: drafts[r] })));
  rec(`${sk}: beş ortak karar alt sektör desteğiyle motora iletildi`, sent.every((s) => s.data?.decision_id), sent.map((s) => s.error).filter(Boolean)[0] || '');
  // onay talepleri: onaylayan aktörün lideri ortak yanıt taslağı açar, alt sektörleri oylar
  for (let round = 0; round < 3; round++) {
    const pend = await all(R.map(async (r) => ({ r, ls: (await rpc('get_org_state', { p_token: leaders[r] })).data })));
    const todo = pend.flatMap(({ r, ls }) => (ls.approvals || []).map((a) => ({ r, a })));
    if (!todo.length) break;
    for (const { r, a } of todo) {
      const d = (await rpc('joint_draft_create', { p_token: leaders[r], p_kind: 'onay', p_option: null, p_approval: a.id, p_approve: (a.id.charCodeAt(0) % 3) !== 0, p_note: 'Ortak yanıt' })).data;
      await all(P.filter((p) => p.role === r).map((p) => rpc('joint_vote', { p_token: p.token, p_draft: d, p_support: true, p_comment: '' })));
      await rpc('leader_send', { p_token: leaders[r], p_draft: d });
    }
  }
  const okAud = (await aud).filter(Boolean).length; audienceOk += okAud; audienceTotal += AUDIENCE;
  ctl('close_stage');
  const dec = psql(`select count(*) filter (where status='final')||'/'||count(*) from decisions where session_id=${lit(sess)} and stage_key='${sk}' and status<>'void'`);
  const ev = psql(`select count(*) from econ_events where session_id=${lit(sess)} and stage_key='${sk}'`);
  rec(`${sk}: aşama açıldı (${cur}), 5 aktörün kararı kesinleşti, ekonomi olayları yazıldı`, cur === sk && dec === '5/5' && Number(ev) >= 1, `karar ${dec}, ekonomi olayı ${ev}`);
  ideals[sk] = psql(`select string_agg(role||'='||option_key||'('||outcome||')', ', ' order by role) from decisions where session_id=${lit(sess)} and stage_key='${sk}' and status='final'`);
}
rec(`Seyirci uç noktası ${audienceTotal} istekte hatasız yanıt verdi (${AUDIENCE} eşzamanlı seyirci × ${crisis.length} aşama)`, audienceOk === audienceTotal, `${audienceOk}/${audienceTotal}`);

// ---- 4. Sonuç, bütünlük, final ----
ctl('next');
const integ = execFileSync('psql', ['-h', '/tmp', '-p', '5433', '-U', 'postgres', '-d', PGDB, '-At', '-f', new URL('../../supabase/araclar/03_ekonomi_butunlugu.sql', import.meta.url).pathname]).toString()
  .split('\n').filter((l) => l.includes('|')).map((l) => l.split('|'));
rec('Ekonomi bütünlük denetimi: bütün kontroller 0', integ.length === 7 && integ.every(([, n]) => n === '0'), integ.map((x) => x.join('=')).join(' '));
const jd = psql(`select count(*) filter (where status='iletildi')||'/'||count(*) from joint_drafts where session_id=${lit(sess)} and kind='karar'`);
rec('Ortak karar kayıtları: 25 karar taslağı iletildi', jd.startsWith('25/'), jd);
await sleep(3500); // seyirci uç noktası 3 sn önbellek kullanır
const pub = await (await fetch(`${WEB}/api/seyirci/${slug}`)).json();
rec('Sunucuda hesaplanan ekonomi seyirci yanıtında var ve son döneme ait', pub.econ_source === 'sunucu' && pub.econ?.period >= 5, `dönem ${pub.econ?.period}`);
const text = JSON.stringify(pub);
rec('Seyirci yanıtında katılımcı adı ve kod yok', !P.some((p) => text.includes(p.name) || text.includes(p.code)), '');
rec('Beklenmeyen hata yok', unexpected.length === 0, unexpected.slice(0, 5).join(' ; '));

const stats = Object.fromEntries(Object.entries(lat).map(([k, a]) => [k, { n: a.length, p50: Math.round(pct(a, 0.5)), p95: Math.round(pct(a, 0.95)), max: Math.round(Math.max(...a)) }]));
console.log('\nGECİKME (ms):'); for (const [k, v] of Object.entries(stats)) console.log(`  ${k.padEnd(34)} n=${String(v.n).padStart(5)} p50=${String(v.p50).padStart(5)} p95=${String(v.p95).padStart(5)} max=${String(v.max).padStart(5)}`);
console.log('\nKARARLAR:'); for (const [k, v] of Object.entries(ideals)) console.log(`  ${k}: ${v}`);
const out = { ortam: 'YEREL İZOLE: PostgreSQL 16 + PostgREST + next start, tek makine', total: results.length, passed: results.filter((r) => r[1]).length, results, latency_ms: stats, decisions: ideals, session: sess };
writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
console.log(`\nTOPLAM ${out.total}, BAŞARILI ${out.passed}, BAŞARISIZ ${out.total - out.passed}`);
// Test kayıtları yerel veritabanında kalır; temizlemek için: delete from simulations where id = '<sim>' (yalnızca yerel).
console.log('simülasyon', sim);
