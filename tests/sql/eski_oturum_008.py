# 008, alt sektör/ekonomi içermeyen 7 aşamalı (eski tip) bir canlı oturum yürürken uygulanırsa ne olur? (yerel, izole; canlıda çalıştırmayın)
# 001–007 kurulu iki eş veritabanı: A'ya s1 sonrası 008 uygulanır, B'ye uygulanmaz; aynı adımlar ve aynı sonuçlar beklenir.
# kullanım: python3 tests/sql/eski_oturum_008.py <sonuç.json>
import json, subprocess, sys, importlib.util
ROOT = __file__.rsplit('/tests/', 1)[0]
spec = importlib.util.spec_from_file_location('om', ROOT + '/tests/sql/oturum_ortasi_migration.py')
src = open(ROOT + '/tests/sql/oturum_ortasi_migration.py').read().split("A, B = D('kz_ortasi_a')")[0]
ns = {'__file__': ROOT + '/tests/sql/oturum_ortasi_migration.py'}
exec(src.replace("veritabani_kur.sh', db, '5'", "veritabani_kur.sh', db, '7'"), ns)
D, rec, lit, results, mk = ns['D'], ns['rec'], ns['lit'], ns['results'], ns['mk']

A, B = D('kz_eski_a'), D('kz_eski_b')
for x in (A, B): mk(x.db); x.setup(); x.s1()
before = A.q("select count(*)||'|'||coalesce(sum(length(scenario::text)),0) from sessions") + '|' + A.q("select md5(string_agg(id::text||status||coalesce(outcome,''), ',' order by created_at)) from decisions")
p = subprocess.run(['psql', '-h', '/tmp', '-p', '5433', '-U', 'postgres', '-d', A.db, '-q', '-v', 'ON_ERROR_STOP=1', '-f', ROOT + '/supabase/008_alt_sektor_lider_ekonomi.sql'], capture_output=True, text=True)
rec('008 yürüyen eski tip oturum varken hatasız uygulanır', p.returncode == 0, p.stderr[-300:])
after = A.q("select count(*)||'|'||coalesce(sum(length(scenario::text)),0) from sessions") + '|' + A.q("select md5(string_agg(id::text||status||coalesce(outcome,''), ',' order by created_at)) from decisions")
rec('008 mevcut oturum, senaryo ve karar satırlarını değiştirmez', before == after, (before, after))
rec('Eski oturum için alt sektör veya lider kodu oluşturulmaz', A.q("select count(*) from subsectors") == '0' and A.q("select count(*) from groups where leader_code is not null") == '0')
rec('Mevcut katılımcılar grup türünde ve etkin kalır', A.q("select count(*) from participants where kind='grup' and active") == '5')
pa, pb = A.j("get_public_org(%s)" % lit(A.slug), as_='anon'), B.q("select count(*) from pg_proc where proname='get_public_org'")
rec('Seyirci özeti eski oturumda organizasyon kapalı ve ekonomi yok olarak döner', pa and pa['org_enabled'] is False and pa['economy'] is None and pb == '0', pa and {k: pa[k] for k in ('org_enabled', 'economy')})
for x in (A, B):
    x.ctl('next')
    for r in x.tok:
        o = x.opts(r)
        if o: x.submit(r, o[0])
    x.ctl('close_stage')
sa = A.q("select string_agg(role||':'||option_key||':'||status||':'||coalesce(outcome,''), ',' order by role) from decisions where session_id=%s and stage_key='s2'" % lit(A.sess))
sb = B.q("select string_agg(role||':'||option_key||':'||status||':'||coalesce(outcome,''), ',' order by role) from decisions where session_id=%s and stage_key='s2'" % lit(B.sess))
rec('008 sonrası eski akış (temsilci kararı, onay) 007 ile aynı sonucu verir', sa == sb and sa, (sa, sb))
sca = A.q("select string_agg(role||':'||metric||':'||delta, ',' order by seq) from score_events where session_id=%s" % lit(A.sess))
scb = B.q("select string_agg(role||':'||metric||':'||delta, ',' order by seq) from score_events where session_id=%s" % lit(B.sess))
rec('Puan olayları iki veritabanında aynı', sca == scb, (len(sca or ''), len(scb or '')))
rec('Eski oturumda ekonomi olayı yazılmaz', A.q("select count(*) from econ_events") == '0')
g = A.j("join_by_code(%s,%s,'Yeni üye')" % (lit(A.slug), lit(A.q("select code from groups where session_id=%s and role='kamu'" % lit(A.sess)))), as_='anon')
rec('Eski grup kodu yeni tek kod girişinde de grup ekranına yönlenir', g and g.get('kind') == 'grup', g and g.get('kind'))
v = A.j("kz_validate_scenario(%s::jsonb)" % lit(json.dumps(ns['sc'])), as_='auth')
rec('Eski senaryo 008 doğrulamasında hata almaz', not [x for x in (v or []) if x.get('level') == 'hata'], v[:2] if v else v)
out = dict(total=len(results), passed=sum(1 for r in results if r[1]), failed=[r for r in results if not r[1]], results=results)
json.dump(out, open(sys.argv[1], 'w'), ensure_ascii=False, indent=1)
print('\nTOPLAM %d, BAŞARILI %d, BAŞARISIZ %d' % (out['total'], out['passed'], len(out['failed'])))
