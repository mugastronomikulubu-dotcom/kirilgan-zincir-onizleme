# Yürüyen canlı oturum sırasında 006+007 uygulanırsa ne olur? (yerel, izole; canlıda çalıştırmayın)
# İki eş veritabanı (001–005): A'ya oturum ortasında tek işlemle 006+007 uygulanır, B'ye uygulanmaz; aynı adımlar izlenir.
# Ayrıca açık bir işlem audit_log'u tutarken uygulamanın kilit süresinde temiz biçimde geri alındığı denenir.
# kullanım: python3 tests/sql/oturum_ortasi_migration.py <sonuç.json>
import json, subprocess, sys, time, threading
ROOT = __file__.rsplit('/tests/', 1)[0]
APPLY = ROOT + '/supabase/araclar/uygulama_006_007_tek_islem.sql'
ADMIN = '11111111-1111-1111-1111-111111111111'
sc = json.load(open(ROOT + '/tests/fixtures/derin-kurgu.json'))
results = []
def rec(n, ok, d=''):
    results.append((n, bool(ok), str(d)[:300])); print(('PASS ' if ok else 'FAIL ') + n + (' | ' + str(d)[:200] if d else ''), flush=True)
def lit(v): return 'null' if v is None else "'" + str(v).replace("'", "''") + "'"
def mk(db):
    subprocess.run([ROOT + '/tests/sql/veritabani_kur.sh', db, '5'], check=True, capture_output=True)
class D:
    def __init__(s, db): s.db = db
    def q(s, sql, as_='postgres'):
        pre = ''
        if as_ == 'anon': pre = "set role anon; set request.jwt.claims to '{\"role\":\"anon\"}';"
        elif as_ == 'auth': pre = "set role authenticated; set request.jwt.claims to '{\"sub\":\"%s\",\"role\":\"authenticated\"}';" % ADMIN
        p = subprocess.run(['psql','-h','/tmp','-p','5433','-U','postgres','-d',s.db,'-At','-q','-v','ON_ERROR_STOP=1'], input=pre + sql + ';', capture_output=True, text=True)
        if p.returncode: raise RuntimeError(p.stderr.strip().splitlines()[0].replace('ERROR:  ', ''))
        return p.stdout.strip()
    def j(s, sql, **kw): o = s.q('select (' + sql + ')::text', **kw); return json.loads(o) if o else None
    def setup(s):
        s.q("insert into auth.users values (%s,'admin@test.local',now())" % lit(ADMIN))
        s.q("update app_settings set value='admin@test.local' where key='admin_email'"); s.q('select claim_admin()', 'auth')
        s.sim = s.q("insert into simulations(name, scenario) values ('TEST oturum ortası', %s::jsonb) returning id" % lit(json.dumps(sc)), 'auth').splitlines()[-1]
        s.q("select admin_approve_simulation(%s,'t')" % lit(s.sim), 'auth')
        s.sess = s.q("select admin_create_session(%s,'live')" % lit(s.sim), 'auth').splitlines()[-1]
        s.slug = s.q("select join_slug from simulations where id=%s" % lit(s.sim))
        codes = dict(l.split('|') for l in s.q("select role, code from groups where session_id=%s" % lit(s.sess)).splitlines())
        s.tok = {r: s.j("join_session(%s,%s,%s,%s)" % (lit(s.slug), lit(r), lit(codes[r]), lit('T ' + r)), as_='anon')['token'] for r in codes}
    def ctl(s, a): s.q("select admin_control(%s,%s,null)" % (lit(s.sess), lit(a)), 'auth')
    def st(s, r): return s.j("get_participant_state(%s)" % lit(s.tok[r]), as_='anon')
    def submit(s, r, k): return s.j("participant_submit(%s,%s)" % (lit(s.tok[r]), lit(k)), as_='anon')
    def respond(s, r, ok):
        req = s.st(r)['requests'][0]; s.j("participant_respond(%s,%s,%s)" % (lit(s.tok[r]), lit(req['id']), lit(ok)), as_='anon')
    def opts(s, r): return [o['key'] for o in (s.st(r).get('decision') or {}).get('options', [])]
    def s1(s):
        s.ctl('next'); s.ctl('next')  # s0, s1
        s.submit('uretici', 's1_uretici_2'); s.respond('kamu', False)   # ret -> yedek s1_uretici_3
        for r, k in [('tedarikci','s1_tedarikci_1'), ('isletme','s1_isletme_3'), ('kamu','s1_kamu_2'), ('tuketici','s1_tuketici_1')]: s.submit(r, k)
        s.ctl('close_stage')

A, B = D('kz_ortasi_a'), D('kz_ortasi_b')
for x in (A, B): mk(x.db); x.setup(); x.s1()
outA = A.q("select outcome from decisions where session_id=%s and stage_key='s1' and role='uretici' and status='final'" % lit(A.sess))
rec('Ön koşul: s1 üretici kararı reddedildi, yedek seçenek uygulandı', outA == 'fallback:s1_uretici_3', outA)

# Kilit testi: audit_log'u tutan açık bir işlem varken uygulama kilit süresi dolunca tümüyle geri alınmalı
blocker = subprocess.Popen(['psql','-h','/tmp','-p','5433','-U','postgres','-d',A.db,'-q'], stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, text=True, env={'PGAPPNAME':'kz_engel','PATH':'/usr/bin:/bin'})
blocker.stdin.write("begin; select count(*) from audit_log; select pg_sleep(30);\n"); blocker.stdin.flush(); time.sleep(1.5)
t0 = time.time()
p = subprocess.run(['psql','-h','/tmp','-p','5433','-U','postgres','-d',A.db,'-q','-v','ON_ERROR_STOP=1','-f',APPLY], capture_output=True, text=True, env={'PGOPTIONS':'-c client_min_messages=warning','PATH':'/usr/bin:/bin'})
dt = time.time() - t0
A.q("select pg_terminate_backend(pid) from pg_stat_activity where application_name='kz_engel'"); blocker.kill()
still005 = A.q("select count(*) from pg_proc where proname in ('kz_tick_approvals','kz_validate_scenario')")
rec('Açık işlem varken uygulama ~10 sn sonra kilit zaman aşımıyla durur ve hiçbir şey değişmez', p.returncode != 0 and 'lock timeout' in p.stderr and still005 == '0' and 9 <= dt <= 20, '%.1f sn, %s' % (dt, p.stderr.strip().splitlines()[-1] if p.stderr.strip() else ''))
time.sleep(1)
p = subprocess.run(['psql','-h','/tmp','-p','5433','-U','postgres','-d',A.db,'-q','-v','ON_ERROR_STOP=1','-f',APPLY], capture_output=True, text=True, env={'PGOPTIONS':'-c client_min_messages=warning','PATH':'/usr/bin:/bin'})
rec('Engel kalkınca 006+007 yürüyen oturum varken uygulanır', p.returncode == 0, p.stderr[:200])

# Eşzamanlı okuma: uygulama sırasında katılımcı ekranı sorgulanırken hata olmamalı
mk('kz_ortasi_c'); C = D('kz_ortasi_c'); C.setup(); C.s1()
errs = []; stop = False
def poll():
    while not stop:
        try: C.st('kamu'); C.j("get_public_state(%s)" % lit(C.slug), as_='anon')
        except RuntimeError as e: errs.append(str(e))
th = threading.Thread(target=poll); th.start(); time.sleep(1)
p = subprocess.run(['psql','-h','/tmp','-p','5433','-U','postgres','-d',C.db,'-q','-v','ON_ERROR_STOP=1','-f',APPLY], capture_output=True, text=True, env={'PGOPTIONS':'-c client_min_messages=warning','PATH':'/usr/bin:/bin'})
time.sleep(1); stop = True; th.join()
rec('Uygulama sırasında sürekli katılımcı/projeksiyon sorgusu hata vermez', p.returncode == 0 and not errs, errs[:2])

# Oturum devam eder: s2
for x in (A, B): x.ctl('next')
oa, ob = A.opts('uretici'), B.opts('uretici')
rec('Migration sonrası oturum s2 ile devam eder; tüm rollerin ekranı açılır', all(A.st(r)['decision'] for r in A.tok), oa)
rec('DAVRANIŞ FARKI: ret sonrası uygulanan yedek seçenek (s1_uretici_3) koşullu s2_uretici_4\'ü açar (006); 005 açmaz', 's2_uretici_4' in oa and 's2_uretici_4' not in ob, 'A(006+007)=%s B(005)=%s' % (oa, ob))
ka, kb = A.opts('kamu'), B.opts('kamu')
rec('Gerçekten uygulanan karara bağlı koşullu seçenek her iki sürümde de açık (s2_kamu_4)', 's2_kamu_4' in ka and 's2_kamu_4' in kb, (ka, kb))
for r, k in [('uretici','s2_uretici_3'), ('tedarikci','s2_tedarikci_1'), ('kamu','s2_kamu_1'), ('tuketici','s2_tuketici_3')]: A.submit(r, k)
A.submit('isletme', 's2_isletme_1'); A.ctl('close_stage')
rec('s2 kararları migration sonrası sorunsuz kaydedilir', A.q("select count(*) from decisions where session_id=%s and stage_key='s2' and status='final'" % lit(A.sess)) == '5')
e = None
try: A.q("update simulations set approved_at=now() where id=%s" % lit(A.sim), 'auth')
except RuntimeError as ex: e = str(ex)
rec('Yürüyen oturumun simülasyonu (temiz senaryo) yeniden onay alanı yazımında engellenmez', e is None, e)
json.dump(results, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
f = [r for r in results if not r[1]]; print('\nTOPLAM %d, BAŞARILI %d, BAŞARISIZ %d' % (len(results), len(results) - len(f), len(f))); sys.exit(1 if f else 0)
