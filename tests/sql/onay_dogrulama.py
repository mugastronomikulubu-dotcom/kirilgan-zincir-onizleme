# 007 sunucu tarafı senaryo doğrulaması testi (yerel, izole Postgres; canlıda çalıştırmayın)
# kullanım: python3 tests/sql/onay_dogrulama.py <veritabanı> <esitlik_vakalari.json> <sonuç.json>
# Vakalar: npx tsx tests/sql/dogrulama_esitlik.ts <esitlik_vakalari.json>
import json, subprocess, sys
DB = ['psql','-h','/tmp','-p','5433','-U','postgres','-d',sys.argv[1],'-At','-v','ON_ERROR_STOP=1','-q']
CASES = json.load(open(sys.argv[2]))
ADMIN = '11111111-1111-1111-1111-111111111111'
OTHER = '22222222-2222-2222-2222-222222222222'
results = []
def rec(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (' | ' + str(detail) if detail else ''), flush=True)
def lit(v):
    if v is None: return 'null'
    return "'" + str(v).replace("'", "''") + "'"
def q(sql, as_='postgres', sub=None):
    pre = ''
    if as_ == 'anon': pre = "set role anon; set request.jwt.claims to '{\"role\":\"anon\"}';"
    elif as_ == 'auth': pre = "set role authenticated; set request.jwt.claims to '{\"sub\":\"%s\",\"role\":\"authenticated\"}';" % sub
    p = subprocess.run(DB, input=pre + sql + ';', capture_output=True, text=True)
    if p.returncode != 0:
        msg = p.stderr.strip().splitlines()[0] if p.stderr.strip() else 'error'
        raise RuntimeError(msg.replace('ERROR:  ',''))
    return p.stdout.strip()
def err(fn):
    try: fn(); return None
    except RuntimeError as e: return str(e)
admin = lambda sql: q(sql, as_='auth', sub=ADMIN)
case = {c['name']: c for c in CASES}
jl = lambda o: lit(json.dumps(o, ensure_ascii=False)) + '::jsonb'

q("insert into auth.users values (%s,'admin@test.local',now()),(%s,'baska@test.local',now()) on conflict do nothing" % (lit(ADMIN), lit(OTHER)))
q("update app_settings set value='admin@test.local' where key='admin_email'")
admin('select claim_admin()')

# ---- 1. TS / SQL eşitliği ----
mism = []
for c in CASES:
    for kind in ('raw', 'norm'):
        ts = c['ts_' + kind]; sc = c[kind]
        if ts is None or sc is None: continue
        sql = json.loads(q('select kz_validate_scenario(%s)::text' % jl(sc)))
        if len(ts) != len(sql): mism.append((c['name'], kind, len(ts), len(sql), ts[:2], sql[:2]))
n = sum(1 for c in CASES for k in ('raw','norm') if c['ts_'+k] is not None)
rec('TS ve SQL doğrulayıcı aynı sayıda kritik hata buluyor (%d karşılaştırma)' % n, not mism, mism[:5])
bad = [c['name'] for c in CASES if c['ts_norm'] is not None and len(c['ts_norm']) > 0]
good = [c['name'] for c in CASES if c['ts_norm'] is not None and len(c['ts_norm']) == 0]
rec('Bozulma vakalarının hatalı/temiz dağılımı', len(bad) >= 30 and len(good) >= 4, '%d hatalı, %d temiz: %s' % (len(bad), len(good), good))

# ---- 2. RPC: admin_approve_simulation ----
def mk(sc, name='TEST'):
    return admin("insert into simulations(name, scenario) values (%s, %s) returning id" % (lit(name), jl(sc))).splitlines()[-1]
rej = 0; rej_fail = []
for nm in bad:
    sid = mk(case[nm]['norm'], nm)
    e = err(lambda: admin("select admin_approve_simulation(%s,'test')" % lit(sid)))
    st = q("select coalesce(approved_at::text,'-')||'|'||status from simulations where id=%s" % lit(sid))
    if e and ('kritik hata' in e or 'aşama yok' in e) and st == '-|draft': rej += 1
    else: rej_fail.append((nm, e, st))
rec('Doğrudan RPC: kritik hatalı her senaryonun onayı reddedilir ve kayıt değişmez (%d vaka)' % len(bad), not rej_fail, rej_fail[:3])
vers = q("select count(*) from scenario_versions sv join simulations s on s.id=sv.simulation_id where s.name in (%s)" % ','.join(lit(b) for b in bad))
aud = q("select count(*) from audit_log a join simulations s on s.id=a.simulation_id where s.name in (%s) and a.action='simulasyon_onaylandi'" % ','.join(lit(b) for b in bad))
rec('Reddedilen onaylar sürüm ve denetim kaydı bırakmaz', vers == '0' and aud == '0', 'sürüm=%s denetim=%s' % (vers, aud))
e = err(lambda: admin("select admin_approve_simulation(%s,'x')" % lit(mk(case['derin/agirlik_sifir']['norm']))))
rec('Hata mesajı Türkçe ve ilk hatayı gösteriyor', e and 'Kontrol sekmesindeki hatalar giderilmeden onaylanamaz' in e and 'ağırlık' in e, e)
e = err(lambda: admin("select admin_approve_simulation(gen_random_uuid(),'x')"))
rec('Olmayan simülasyon için anlamlı hata', e and 'bulunamadı' in e, e)
ok_ids = {}
okf = []
for nm in good:
    sid = mk(case[nm]['norm'], nm); ok_ids[nm] = sid
    e = err(lambda: admin("select admin_approve_simulation(%s,'test')" % lit(sid)))
    st = q("select status from simulations where id=%s and approved_at is not null" % lit(sid))
    if e or st != 'approved': okf.append((nm, e, st))
rec('Temiz senaryolar (uyarı/öneri olsa da) onaylanır (%d vaka)' % len(good), not okf, okf[:3])
e = err(lambda: q("select admin_approve_simulation(%s,'x')" % lit(ok_ids['derin/degisiklik_yok']), as_='auth', sub=OTHER))
rec('Yönetici olmayan kullanıcı onay RPC çağıramaz', e and 'Yetkisiz' in e, e)
e = err(lambda: q("select admin_approve_simulation(%s,'x')" % lit(ok_ids['derin/degisiklik_yok']), as_='anon'))
rec('Anonim kullanıcı onay RPC çağıramaz', e and 'permission denied' in e, e)
e = err(lambda: q("select kz_validate_scenario('{}'::jsonb)", as_='anon'))
rec('kz_validate_scenario anonime kapalı', e and 'permission denied' in e, e)

# ---- 3. Doğrudan tablo yazımıyla atlatma ----
sid = mk(case['derin/tanimsiz_gosterge']['norm'], 'atlatma')
e = err(lambda: admin("update simulations set approved_at=now(), status='approved' where id=%s" % lit(sid)))
rec('Doğrudan tablo güncellemesiyle hatalı senaryo onaylanamaz', e and 'kritik hata' in e, e)
e = err(lambda: admin("update simulations set approved_at=now(), approved_by=%s where id=%s" % (lit(ADMIN), lit(sid))))
rec('Yalnız approved_at yazılarak da atlatılamaz', e and 'kritik hata' in e, e)
e = err(lambda: admin("insert into simulations(name, scenario, status, approved_at) values ('atlatma2', %s, 'approved', now())" % jl(case['derin/agirlik_sifir']['norm'])))
rec('approved_at dolu INSERT ile hatalı senaryo eklenemez', e and 'kritik hata' in e, e)
e = err(lambda: admin("select admin_create_session(%s,'live')" % lit(sid)))
rec('Atlatma denemesinden sonra canlı oturum açılamaz', e and 'onaylanmadan' in e, e)
# status='approved' yazmak tek başına canlı oturum açtırmaz (approved_at yok)
admin("update simulations set status='approved' where id=%s" % lit(sid))
e = err(lambda: admin("select admin_create_session(%s,'live')" % lit(sid)))
rec("Yalnız status='approved' yazmak canlı oturum açtırmaz", e and 'onaylanmadan' in e, e)
e = err(lambda: admin("insert into simulations(name, scenario, approved_at) values ('temiz-ekleme', %s, now())" % jl(case['derin/degisiklik_yok']['norm'])))
rec('Temiz senaryo approved_at ile eklenebilir (geri uyum)', e is None, e)

# ---- 4. 003 davranışı korunuyor ----
gid = ok_ids['derin/degisiklik_yok']
sc2 = json.loads(json.dumps(case['derin/degisiklik_yok']['norm'])); sc2['stages'][0]['title'] += ' (düzenlendi)'
admin("update simulations set scenario=%s where id=%s" % (jl(sc2), lit(gid)))
rec('Senaryo değişince onay düşer ve durum taslağa döner (003)', q("select coalesce(approved_at::text,'-')||'|'||status from simulations where id=%s" % lit(gid)) == '-|draft')
admin("select admin_approve_simulation(%s,'yeniden')" % lit(gid))
sess = admin("select admin_create_session(%s,'live')" % lit(gid)).splitlines()[-1]
rec('Yeniden onay sonrası canlı oturum açılır ve published olur', q("select status from simulations where id=%s" % lit(gid)) == 'published' and len(sess) == 36)
admin("select admin_approve_simulation(%s,'yayında onay')" % lit(gid))
rec('Yayındaki simülasyon yeniden onaylanınca published kalır (003)', q("select status from simulations where id=%s" % lit(gid)) == 'published')
sc3 = json.loads(json.dumps(sc2)); sc3['stages'][0]['title'] = ''
admin("update simulations set scenario=%s where id=%s" % (jl(sc3), lit(gid)))
rec('Yayındayken hatalı düzenleme kaydedilebilir, onay düşer, durum published kalır', q("select coalesce(approved_at::text,'-')||'|'||status from simulations where id=%s" % lit(gid)) == '-|published')
e = err(lambda: admin("select admin_approve_simulation(%s,'x')" % lit(gid)))
rec('Yayındaki simülasyonun hatalı düzenlemesi onaylanamaz', e and 'kritik hata' in e, e)
rec('Yürüyen canlı oturum etkilenmez', q("select count(*) from sessions where id=%s and not archived" % lit(sess)) == '1')
admin("update simulations set name='ad değişti', description='x' where id=%s" % lit(ok_ids['ornek/degisiklik_yok']))
rec('Ad/açıklama düzenlemesi onayı düşürmez', q("select approved_at is not null from simulations where id=%s" % lit(ok_ids['ornek/degisiklik_yok'])) == 't')
pid = mk(case['ornek/tanimsiz_olcut']['norm'], 'prova')
e = err(lambda: admin("select admin_create_session(%s,'test')" % lit(pid)))
rec('Prova oturumu onaysız/hatalı senaryoda da açılabilir (mevcut davranış)', e is None, e)
# Kopya oluşturma (arayüzdeki insert approved_at göndermez)
e = err(lambda: admin("insert into simulations(name, scenario) values ('kopya', %s)" % jl(case['derin/tanimsiz_gosterge']['norm'])))
rec('Hatalı senaryonun kopyası taslak olarak oluşturulabilir', e is None, e)

fails = [r for r in results if not r[1]]
print('\nTOPLAM %d, BAŞARILI %d, BAŞARISIZ %d' % (len(results), len(results) - len(fails), len(fails)))
json.dump(results, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if fails else 0)
