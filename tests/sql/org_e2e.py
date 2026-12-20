# 008 uçtan uca testi: alt sektör girişi, lider değerlendirme/atama/kodları, öneri ve müzakere, ortak karar,
# ekonomi olayları, seyirci verisinin gizliliği ve eski giriş mekanizması. YALNIZCA yerel, izole PostgreSQL.
# kullanım: tests/sql/veritabani_kur.sh kz_org 8 && python3 tests/sql/org_e2e.py tests/fixtures/konferans-kurgu.json kz_org /tmp/org.json
import json, subprocess, sys, math
DB = ['psql','-h','/tmp','-p','5433','-U','postgres','-d',sys.argv[2],'-At','-v','ON_ERROR_STOP=1','-q']
ADMIN = '11111111-1111-1111-1111-111111111111'
results = []
def rec(name, ok, detail=''):
    results.append((name, bool(ok), str(detail)[:300])); print(('PASS ' if ok else 'FAIL ') + name + (' | ' + str(detail)[:200] if detail not in ('', None) else ''), flush=True)
def lit(v):
    if v is None: return 'null'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return str(v)
    return "'" + str(v).replace("'", "''") + "'"
def q(sql, as_='postgres'):
    pre = ''
    if as_ == 'anon': pre = "set role anon; set request.jwt.claims to '{\"role\":\"anon\"}';"
    elif as_ == 'admin': pre = "set role authenticated; set request.jwt.claims to '{\"sub\":\"%s\",\"role\":\"authenticated\"}';" % ADMIN
    p = subprocess.run(DB, input=pre + sql + ';', capture_output=True, text=True)
    if p.returncode != 0:
        msg = p.stderr.strip().splitlines()[0] if p.stderr.strip() else 'error'
        raise RuntimeError(msg.replace('ERROR:  ', ''))
    return p.stdout.strip().splitlines()[-1] if p.stdout.strip() else ''
def j(sql, as_='anon'):
    out = q('select (' + sql + ')::text', as_)
    if not out: return None
    try: return json.loads(out)
    except ValueError: return out
def err(fn):
    try: fn(); return None
    except RuntimeError as e: return str(e)
def cerr(fn):
    # join_by_code geçersiz kodda istisna yerine {"error": ...} döndürür (deneme kaydı geri alınmasın diye)
    try: r = fn()
    except RuntimeError as e: return str(e)
    return r.get('error') if isinstance(r, dict) else None
A = lambda sql: q(sql, 'admin')
AJ = lambda sql: j(sql, 'admin')
N = lambda sql: j(sql, 'anon')
R = ['uretici', 'tedarikci', 'isletme', 'kamu', 'tuketici']

sc = json.load(open(sys.argv[1]))
q("insert into auth.users values (%s,'admin@test.local',now()) on conflict do nothing" % lit(ADMIN))
q("update app_settings set value='admin@test.local' where key='admin_email'")
A('select claim_admin()')
sim = A("insert into simulations(name, scenario) values ('TEST konferans', %s::jsonb) returning id" % lit(json.dumps(sc)))
A("select admin_approve_simulation(%s,'test')" % lit(sim))
sess = A("select admin_create_session(%s,'live')" % lit(sim))
slug = q("select join_slug from simulations where id=%s" % lit(sim))
ctl = lambda a, v=None: A("select admin_control(%s,%s,%s)" % (lit(sess), lit(a), lit(v)))

# ---------- Kurulum ----------
subs = {}
for line in q("select string_agg(role||'|'||key||'|'||code||'|'||id, ';') from subsectors where session_id=%s" % lit(sess)).split(';'):
    r, k, c, i = line.split('|'); subs.setdefault(r, {})[k] = dict(code=c, id=i)
exp = {r: len(sc['organization']['subsectors'][r]) for r in R}
rec('Senaryodaki bütün alt sektörler oturumda oluşturuldu', all(len(subs.get(r, {})) == exp[r] for r in R), {r: len(subs.get(r, {})) for r in R})
allcodes = [s['code'] for r in subs for s in subs[r].values()]
gcodes = dict(x.split('|') for x in q("select string_agg(role||'|'||code, ';') from groups where session_id=%s" % lit(sess)).split(';'))
lcodes = dict(x.split('|') for x in q("select string_agg(role||'|'||leader_code, ';') from groups where session_id=%s" % lit(sess)).split(';'))
every = allcodes + list(gcodes.values()) + list(lcodes.values())
rec('Grup, alt sektör ve lider kodlarının hepsi farklı', len(every) == len(set(every)), len(every))
rec('Alt sektör kodu 6, lider kodu 8 karakter (32 harfli alfabe)', all(len(c) == 6 for c in allcodes) and all(len(c) == 8 for c in lcodes.values()))
rec('Lider kodları başlangıçta pasif (lider atanmadan)', q("select count(*) from groups where session_id=%s and leader_code_active" % lit(sess)) == '0')
e = cerr(lambda: N("join_by_code(%s,%s,'X')" % (lit(slug), lit(lcodes['uretici']))))
rec('Atanmamış liderin kodu giriş sağlamaz', e and 'geçersiz' in e, e)

ctl('next'); ctl('next')  # s0, k1
stage_key = q("select scenario->'stages'->current_stage->>'key' from sessions where id=%s" % lit(sess))
rec('Birinci kriz aşaması açık', stage_key == 'k1', stage_key)

# ---------- 1. Alt sektör girişleri ----------
tok = {r: {} for r in R}; bad = []; full_err = []
for r in R:
    for k, s in subs[r].items():
        try: out = N("join_by_code(%s,%s,%s)" % (lit(slug), lit(s['code'].lower()), lit('K ' + r + ' ' + k)))
        except RuntimeError as ex:
            if 'dolu' in str(ex): full_err.append(str(ex)); continue
            raise
        st = N("get_org_state(%s)" % lit(out['token']))
        if out['kind'] != 'alt_sektor' or out['role'] != r or st['subsector']['key'] != k or st['role'] != r or st['is_leader']: bad.append((r, k))
        tok[r][k] = out['token']
rec('Her alt sektör kendi koduyla kendi ana aktörüne ve alt sektör ekranına ulaşıyor (%d kod, kapasite dışı 3)' % len(allcodes), not bad, bad[:3])
e = cerr(lambda: N("join_by_code(%s,'ZZZZZZ','X')" % lit(slug)))
rec('Geçersiz kod reddedilir', e and 'geçersiz' in e.lower(), e)

# kapasite: ana aktör başına en çok 10 aktif alt sektör katılımcısı (tedarikçinin 12 alt sektörü var)
tcount = int(q("select count(*) from participants where session_id=%s and kind='alt_sektor' and group_id=(select id from groups where session_id=%s and role='tedarikci')" % (lit(sess), lit(sess))))
rec('Ana aktör başına aktif katılımcı sınırı 10 (tedarikçi 12 ve kamu 11 alt sektörden fazlası giremedi)', tcount == 10 and len(full_err) == sum(max(0, exp[r] - 10) for r in R), (tcount, len(full_err)))
# girişi olmayan tedarikçi alt sektörleri sözlükten çıkar
for k in list(tok['tedarikci']):
    pass
tk_ok = q("select string_agg(ss.key, ',') from participants p join subsectors ss on ss.id=p.subsector_id where p.session_id=%s and ss.role='tedarikci'" % lit(sess)).split(',')

def j_or_err(sql):
    try: return N(sql), None
    except RuntimeError as e: return None, str(e)
tok = {r: {} for r in R}
for line in q("select string_agg(ss.role||'|'||ss.key||'|'||p.token, ';') from participants p join subsectors ss on ss.id=p.subsector_id where p.session_id=%s and p.kind='alt_sektor'" % lit(sess)).split(';'):
    r, k, t = line.split('|'); tok[r][k] = t
first = {r: list(tok[r].values())[0] for r in R}

# ---------- 2. Lider değerlendirmesi ve atama ----------
e = err(lambda: N("leader_answer_submit(%s,'{\"q1\":2}'::jsonb)" % lit(first['uretici'])))
rec('Değerlendirme kapalıyken yanıt alınmaz', e and 'açık değil' in e, e)
A("select admin_leader_assessment(%s,true)" % lit(sess))
st = N("get_org_state(%s)" % lit(first['uretici']))
rec('Açık değerlendirmede sorular katılımcıya puan bilgisi olmadan gelir', st.get('assessment') and len(st['assessment']['questions']) == 8 and 'points' not in json.dumps(st['assessment']))
ans = {'q1': 2, 'q2': 1, 'q3': 1, 'q4': 1, 'q5': 0, 'q6': 1, 'q7': 'Ortak yararı gözetirim; örnek...', 'q8': 'Sesi az çıkanlara söz veririm.'}
cand = {}
for r in R:
    ks = list(tok[r].keys())
    for i, k in enumerate(ks[:3]):
        a = dict(ans); a['q1'] = [2, 1, 0][i]
        N("leader_answer_submit(%s,%s::jsonb)" % (lit(tok[r][k]), lit(json.dumps(a))))
    cand[r] = tok[r][ks[0]]
row = q("select auto_scores::text||'|'||total from leader_answers la join participants p on p.id=la.participant_id where p.token=%s" % lit(cand['uretici']))
auto, total = row.split('|')
exp_total = 10*1 + 10*1.2 + 10*1.5 + 10*1.2 + 10*1 + 10*1
rec('Çoktan seçmeli yanıtlar otomatik puanlanır, toplam ölçüt ağırlıklı', abs(float(total) - exp_total) < 1e-6, row)
aid = q("select la.id from leader_answers la join participants p on p.id=la.participant_id where p.token=%s" % lit(cand['uretici']))
A("select admin_leader_score(%s,'q7',8)" % lit(aid))
total2 = float(q("select total from leader_answers where id=%s" % lit(aid)))
rec('Açık uçlu yanıtı yönetici puanlar; toplam güncellenir (8 × 1,5)', abs(total2 - (exp_total + 12)) < 1e-6, total2)
e = err(lambda: A("select admin_leader_score(%s,'q7',99)" % lit(aid)))
rec('Yönetici puanı soru üst sınırını aşamaz', e and 'arasında' in e, e)
e = err(lambda: N("admin_assign_leader(%s,'uretici',gen_random_uuid(),'x')" % lit(sess)))
rec('Anonim kullanıcı lider atayamaz', e and 'permission denied' in e, e)
pid = {r: q("select id from participants where token=%s" % lit(cand[r])) for r in R}
codes = {}
for r in R: codes[r] = A("select admin_assign_leader(%s,%s,%s,'Değerlendirme birincisi')" % (lit(sess), lit(r), lit(pid[r])))
rec('Beş lider kodu birbirinden farklı ve öncekilerden yeni', len(set(codes.values())) == 5 and all(codes[r] != lcodes[r] for r in R))
e = err(lambda: A("select admin_assign_leader(%s,'uretici',%s,'x')" % (lit(sess), lit(pid['kamu']))))
rec('Başka ana aktörün katılımcısı lider atanamaz', e and 'etkin bir alt sektör' in e, e)
lt = {}
for r in R:
    out = N("join_by_code(%s,%s,'kim olursa')" % (lit(slug), lit(codes[r])))
    lt[r] = out['token']
    st = N("get_org_state(%s)" % lit(lt[r]))
    if not (out['kind'] == 'lider' and out['role'] == r and st['role'] == r and st['is_leader']): rec('Lider girişi ' + r, False, out)
rec('Her lider kodu kendi ana aktörünün lider ekranını açıyor (5/5)', all(N("get_org_state(%s)" % lit(lt[r]))['role'] == r for r in R))
rec('Üretici lider kodu Üretici lider ekranını açıyor', N("get_org_state(%s)" % lit(lt['uretici']))['role'] == 'uretici')
rec('Lider girişinin adı atanan katılımcının adıdır (kodu giren kişinin yazdığı değil)', q("select display_name from participants where token=%s" % lit(lt['kamu'])).startswith('K kamu'))
nas = int(q("select count(*) from leader_assignments where session_id=%s and ended_at is null" % lit(sess)))
rec('Atama kaydı tutuldu (5 açık atama, puanla)', nas == 5 and q("select total from leader_assignments where role='uretici' and session_id=%s" % lit(sess)) != '', nas)

# ---------- 3. Yetki sınırları ----------
e = err(lambda: N("joint_draft_create(%s,'karar','k1_u3',null,null,'')" % lit(tok['uretici'][list(tok['uretici'])[1]])))
rec('Alt sektör kodu lider yetkisi vermez', e and 'Lider yetkiniz yok' in e, e)
gt = N("join_by_code(%s,%s,'Eski grup üyesi')" % (lit(slug), lit(gcodes['uretici'])))
rec('Eski grup kodu tek kod girişinde çalışır (kind=grup)', gt['kind'] == 'grup' and gt['role'] == 'uretici', gt)
gt2 = N("join_session(%s,'uretici',%s,'Eski yol')" % (lit(slug), lit(gcodes['uretici'])))
rec('Eski join_session yolu çalışır', bool(gt2.get('token')))
e = err(lambda: N("joint_draft_create(%s,'karar','k1_u3',null,null,'')" % lit(gt['token'])))
rec('Grup kodu lider yetkisi vermez', e and 'Lider yetkiniz yok' in e, e)
e = err(lambda: N("participant_submit(%s,'k1_u3')" % lit(gt['token'])))
rec('Alt sektörlü oturumda grup temsilcisi doğrudan karar gönderemez', e and 'ortak kararıyla' in e, e)
e = err(lambda: N("sub_propose(%s,'k1_u3','x')" % lit(gt['token'])))
rec('Grup kodu ile alt sektör önerisi verilemez', e and 'yalnızca alt sektör' in e, e)

# ---------- 4. Öneri ve müzakere ----------
u = list(tok['uretici'].items())
p1 = N("sub_propose(%s,'k1_u3','Yenilenebilir uzun vadede ithal yakıt bağımlılığını azaltır')" % lit(u[0][1]))
p2 = N("sub_propose(%s,'k1_u1','Kısa vadede açığı kapatmanın tek hızlı yolu')" % lit(u[1][1]))
p3 = N("sub_propose(%s,'k1_u5','Depolama yenilenebilirin değerini artırır')" % lit(u[1][1]))
e = err(lambda: N("sub_propose(%s,'k1_t1','x')" % lit(u[0][1])))
rec('Alt sektör başka aktörün seçeneğini öneremez', e and 'Geçersiz seçenek' in e, e)
e = err(lambda: N("sub_withdraw(%s,%s)" % (lit(u[0][1]), lit(p2))))
rec('Alt sektör başka alt sektörün önerisini geri çekemez', e and 'ait değil' in e, e)
N("org_message(%s,'itiraz','Kömür su ve emisyon yükü getirir',%s,null)" % (lit(u[2][1]), lit(p2)))
e = err(lambda: N("org_message(%s,'talep','x',null,'kamu')" % lit(u[2][1])))
rec('Diğer ana aktörlere yalnızca lider yazabilir', e and 'yalnızca lider' in e, e)
N("org_message(%s,'talep','Kamu, GES izinlerini hızlandırır mısınız?',null,'kamu')" % lit(lt['uretici']))
ls = N("get_org_state(%s)" % lit(lt['uretici']))
rec('Alt sektör önerileri lider ekranına aktarılıyor (3 öneri, alt sektör adlarıyla)', len(ls['proposals']) == 3 and all(p['subsector'] for p in ls['proposals']))
rec('İtiraz mesajı öneriye bağlı olarak görünüyor', any(m['kind'] == 'itiraz' and m['target_proposal_id'] == p2 for m in ls['messages']))
ks = N("get_org_state(%s)" % lit(lt['kamu']))
rec('Kamu lideri Üretici liderinin talebini görüyor', any(m['from_role'] == 'uretici' and m['target_role'] == 'kamu' for m in ks['messages']))
rec('Kamu başka aktörün alt sektör önerilerini görmüyor', len(ks['proposals']) == 0)
rec('Öneri ekranında katılımcı adı yok', 'K uretici' not in json.dumps(ls['proposals'], ensure_ascii=False))

# ---------- 5. Ortak karar ----------
need = ls['need']
rec('Uzlaşı eşiği: katılımcısı olan alt sektörlerin yarısı (yukarı yuvarlanır)', need['required'] == math.ceil(0.5 * need['eligible']), need)
d1 = N("joint_draft_create(%s,'karar','k1_u3',null,null,'Uzun vadeli çözüm')" % lit(lt['uretici']))
e = err(lambda: N("leader_send(%s,%s)" % (lit(lt['uretici']), lit(d1))))
rec('Destek yokken lider ortak kararı iletemez', e and 'yeterli destek yok' in e, e)
for k, t in u[:need['required'] - 1]: N("joint_vote(%s,%s,true,'')" % (lit(t), lit(d1)))
e = err(lambda: N("leader_send(%s,%s)" % (lit(lt['uretici']), lit(d1))))
rec('Eşiğin bir altındaki destekle iletilemez', e and 'yeterli destek yok' in e, e)
N("joint_vote(%s,%s,true,'ilk')" % (lit(u[0][1]), lit(d1))); N("joint_vote(%s,%s,true,'ikinci kez')" % (lit(u[0][1]), lit(d1)))
rec('Aynı alt sektörün oyu tekrar sayılmaz (alt sektör başına tek oy)', q("select count(*) from joint_votes where draft_id=%s and subsector_id=%s" % (lit(d1), lit(subs['uretici'][u[0][0]]['id']))) == '1')
e = err(lambda: N("joint_vote(%s,%s,true,'')" % (lit(first['kamu']), lit(d1))))
rec('Başka ana aktörün alt sektörü bu taslağa oy veremez', e and 'bulunamadı' in e, e)
# lider tek başına değiştiremez: yeni taslak eskisini geri çeker ve oylar taşınmaz
d2 = N("joint_draft_create(%s,'karar','k1_u2',null,null,'Lider fikrini değiştirdi')" % lit(lt['uretici']))
rec('Lider taslağı değiştirince eski taslak geri çekilir', q("select status from joint_drafts where id=%s" % lit(d1)) == 'geri_cekildi')
e = err(lambda: N("leader_send(%s,%s)" % (lit(lt['uretici']), lit(d2))))
rec('Lider kendi değiştirdiği taslağı alt sektör desteği olmadan iletemez', e and 'yeterli destek yok' in e, e)
e = err(lambda: N("leader_send(%s,%s)" % (lit(lt['uretici']), lit(d1))))
rec('Geri çekilen taslak iletilemez', e and 'geri çekildi' in e, e)
e = err(lambda: N("leader_send(%s,%s)" % (lit(lt['tedarikci']), lit(d2))))
rec('Bir grubun lideri başka grubun taslağını iletemez', e and 'bulunamadı' in e, e)
d3 = N("joint_draft_create(%s,'karar','k1_u2',null,null,'Uzlaşı: kömür santrali (kamu onayıyla)')" % lit(lt['uretici']))
for k, t in u[:need['required']]: N("joint_vote(%s,%s,true,'')" % (lit(t), lit(d3)))
N("joint_vote(%s,%s,false,'Su ve emisyon')" % (lit(u[need['required']][1]), lit(d3)))
res = N("leader_send(%s,%s)" % (lit(lt['uretici']), lit(d3)))
dec = q("select status||'|'||via||'|'||option_key from decisions where id=%s" % lit(res['decision_id']))
rec('Uzlaşılan ortak karar 5 aktörlü motora iletildi (onay bekliyor, via=lider)', dec == 'pending_approval|lider|k1_u2', dec)
rec('Ortak karar ayrı kaydedildi (destek/gereken sayısıyla)', q("select status||'|'||support_count||'|'||required_count from joint_drafts where id=%s" % lit(d3)) == 'iletildi|%d|%d' % (need['required'], need['required']))
e = err(lambda: N("leader_send(%s,%s)" % (lit(lt['uretici']), lit(d3))))
rec('Aynı ortak karar ikinci kez iletilemez', e and 'zaten iletildi' in e, e)
rec('Alt sektör önerileri ortak karardan sonra da kayıtlı', q("select count(*) from sub_proposals where session_id=%s and role='uretici'" % lit(sess)) == '3')

# Kamu ortak onay yanıtı: ret → yedek seçenek k1_u1
ks = N("get_org_state(%s)" % lit(lt['kamu']))
apr = [a for a in ks['approvals'] if a['requester_role'] == 'uretici']
rec('Onay talebi kamu lider ekranına geldi', len(apr) == 1, apr)
e = err(lambda: N("participant_respond(%s,%s,false)" % (lit(N("join_by_code(%s,%s,'eski kamu')" % (lit(slug), lit(gcodes['kamu'])))['token']), lit(apr[0]['id']))))
rec('Alt sektörlü oturumda grup kodu onay yanıtı veremez', e and 'ortak kararıyla' in e, e)
dk = N("joint_draft_create(%s,'onay',null,%s,false,'Su ve emisyon nedeniyle ret')" % (lit(lt['kamu']), lit(apr[0]['id'])))
kneed = ks['need']['required']
for k, t in list(tok['kamu'].items())[:kneed]: N("joint_vote(%s,%s,true,'')" % (lit(t), lit(dk)))
N("leader_send(%s,%s)" % (lit(lt['kamu']), lit(dk)))
dec = q("select status||'|'||outcome from decisions where id=%s" % lit(res['decision_id']))
rec('Kamu ortak reddi mevcut ret mekanizmasını işletti: yedek seçenek uygulandı', dec == 'final|fallback:k1_u1', dec)
ee = q("select option_key||'|'||jsonb_array_length(effects)||'|'||period from econ_events where decision_id=%s" % lit(res['decision_id']))
rec('Ekonomi olayı yedek seçeneğin etkisiyle kaydedildi', ee == 'k1_u1|2|1', ee)
nsc = q("select count(*) from score_events where decision_id=%s and coalesce(reason,'') not like 'Geri%%'" % lit(res['decision_id']))
q("update decisions set outcome=outcome, status=status where id=%s" % lit(res['decision_id']))
rec('Karar etkisi bir kez uygulanır (ekonomi olayı tek, yeniden güncellemede çoğalmaz)', q("select count(*) from econ_events where decision_id=%s" % lit(res['decision_id'])) == '1')
rec('Puan etkileri bir kez yazıldı', int(nsc) == len(next(o for o in sc['stages'][1]['decisions']['uretici']['options'] if o['key'] == 'k1_u1')['country_effects']) + len(next(o for o in sc['stages'][1]['decisions']['uretici']['options'] if o['key'] == 'k1_u1')['group_scores']) + 1, nsc)

# Üçten fazla seçenek: tüketici 4., tedarikçi 4. seçenek
for r, okey in [('tuketici', 'k1_c4'), ('tedarikci', 'k1_t4')]:
    dd = N("joint_draft_create(%s,'karar',%s,null,null,'')" % (lit(lt[r]), lit(okey)))
    nr = N("get_org_state(%s)" % lit(lt[r]))['need']['required']
    for k, t in list(tok[r].items())[:nr]: N("joint_vote(%s,%s,true,'')" % (lit(t), lit(dd)))
    N("leader_send(%s,%s)" % (lit(lt[r]), lit(dd)))
rec('Dördüncü seçenekler kaydedildi ve uygulandı (üçten fazla seçenek)', q("select count(*) from decisions where session_id=%s and option_key in ('k1_c4','k1_t4') and status='final' and outcome='applied'" % lit(sess)) == '2')
rec('Yeni faaliyet (çatı GES) ekonomi olayına yazıldı', q("select count(*) from econ_events where session_id=%s and option_key='k1_c4'" % lit(sess)) == '1')
# kamu kendi kararı: 5. seçenek (güney güzergâhı)
dd = N("joint_draft_create(%s,'karar','k1_k5',null,null,'')" % lit(lt['kamu']))
for k, t in list(tok['kamu'].items())[:kneed]: N("joint_vote(%s,%s,true,'')" % (lit(t), lit(dd)))
N("leader_send(%s,%s)" % (lit(lt['kamu']), lit(dd)))
rec('Beşinci seçenek (k1_k5) kesinleşti', q("select outcome from decisions where session_id=%s and option_key='k1_k5'" % lit(sess)) == 'applied')
# yönetici zorla iletme (uzlaşı yok) kayıtlı
di = N("joint_draft_create(%s,'karar','k1_i3',null,null,'')" % lit(lt['isletme']))
A("select admin_send_joint(%s,'Süre doldu, yönetici kararı')" % lit(di))
rec('Yönetici uzlaşısız taslağı gerekçeyle iletebilir ve bu kayda geçer', q("select sent_via from joint_drafts where id=%s" % lit(di)) == 'yonetici_ortak' and q("select count(*) from audit_log where session_id=%s and action='ortak_karar_yonetici_iletti'" % lit(sess)) == '1')

# ---------- 6. Lider değişikliği ve kod yönetimi ----------
old_tok = lt['uretici']; old_code = codes['uretici']
new_pid = q("select id from participants where token=%s" % lit(u[1][1]))
new_code = A("select admin_assign_leader(%s,'uretici',%s,'Lider değişikliği')" % (lit(sess), lit(new_pid)))
e = err(lambda: N("get_org_state(%s)" % lit(old_tok)))
rec('Lider değişince eski liderin girişi geçersiz', e and 'sona erdi' in e, e)
e = cerr(lambda: N("join_by_code(%s,%s,'x')" % (lit(slug), lit(old_code))))
rec('Lider değişince eski lider kodu geçersiz', e and 'geçersiz' in e.lower(), e)
lt['uretici'] = N("join_by_code(%s,%s,'x')" % (lit(slug), lit(new_code)))['token']
rec('Yeni lider yeni kodla girer', N("get_org_state(%s)" % lit(lt['uretici']))['is_leader'])
rec('Eski atama kapatıldı, tek aktif lider', q("select count(*) from leader_assignments where session_id=%s and role='uretici' and ended_at is null" % lit(sess)) == '1')
second = N("join_by_code(%s,%s,'ikinci cihaz')" % (lit(slug), lit(new_code)))['token']
e = err(lambda: N("get_org_state(%s)" % lit(lt['uretici'])))
rec('Aynı lider koduyla ikinci giriş öncekini kapatır (tek aktif lider oturumu)', e and 'sona erdi' in e, e)
lt['uretici'] = second
c2 = A("select admin_leader_code(%s,'uretici','yenile')" % lit(sess))
e1 = cerr(lambda: N("join_by_code(%s,%s,'x')" % (lit(slug), lit(new_code))))
e2 = err(lambda: N("get_org_state(%s)" % lit(second)))
rec('Lider kodu yenilenince eski kod ve eski giriş geçersiz', e1 and e2 and c2 != new_code, (e1, e2))
A("select admin_leader_code(%s,'uretici','kapat')" % lit(sess))
e = cerr(lambda: N("join_by_code(%s,%s,'x')" % (lit(slug), lit(c2))))
rec('Devre dışı lider kodu giriş sağlamaz', e is not None, e)
A("select admin_leader_code(%s,'uretici','ac')" % lit(sess))
lt['uretici'] = N("join_by_code(%s,%s,'x')" % (lit(slug), lit(c2)))['token']
rec('Yeniden etkinleştirilen kod çalışır', N("get_org_state(%s)" % lit(lt['uretici']))['kind'] == 'lider')
A("select admin_end_leader(%s,'isletme','Görev sonlandırıldı')" % lit(sess))
e = err(lambda: N("get_org_state(%s)" % lit(lt['isletme'])))
rec('Liderlik sonlandırılınca lider girişi kapanır', e and 'sona erdi' in e, e)

# alt sektör kodu yenileme / devre dışı
sk = list(subs['tuketici'].keys())[0]; old_sc = subs['tuketici'][sk]['code']
new_sc = A("select admin_subsector_regen_code(%s)" % lit(subs['tuketici'][sk]['id']))
e = cerr(lambda: N("join_by_code(%s,%s,'x')" % (lit(slug), lit(old_sc))))
rec('Alt sektör kodu yenilenince eski kod geçersiz', e and 'geçersiz' in e.lower(), e)
A("select admin_participant_set(p.id,false,null) from participants p join subsectors s on s.id=p.subsector_id where s.key='hane_halki' and p.session_id=%s" % lit(sess))
A("select admin_subsector_upsert(%s,'tuketici','yeni_alan','Yeni temsil alanı','',true,99)" % lit(sess))
ycode = q("select code from subsectors where session_id=%s and key='yeni_alan'" % lit(sess))
jj = N("join_by_code(%s,%s,'Katılımcı Yeniay')" % (lit(slug), lit(ycode)))
rec('Yönetici yeni alt sektör ekleyebilir ve kodu çalışır', jj['subsector'] == 'yeni_alan')
A("select admin_subsector_upsert(%s,'tuketici','yeni_alan','Yeni temsil alanı','',false,99)" % lit(sess))
e = err(lambda: N("sub_propose(%s,'k1_c1','x')" % lit(jj['token'])))
rec('Devre dışı alt sektör işlem yapamaz', e and 'kapalı' in e, e)
e = cerr(lambda: N("join_by_code(%s,%s,'Yeni2')" % (lit(slug), lit(ycode))))
rec('Devre dışı alt sektöre giriş yapılamaz', e and 'kapalı' in e, e)

# ---------- 7. Süre dolumu ve geri alma ----------
ctl('close_stage')
tm = q("select count(*) from decisions where session_id=%s and stage_key='k1' and outcome='timeout_default'" % lit(sess))
rec('Bütün aktörler ortak kararını ilettiği için k1de süre dolumu varsayılanı uygulanmadı', tm == '0', tm)
did = q("select id from decisions where session_id=%s and option_key='k1_c4'" % lit(sess))
A("select admin_void_decision(%s,'test')" % lit(did))
rec('Kilidi açılan kararın ekonomi olayı geçersiz sayılır', q("select voided from econ_events where decision_id=%s" % lit(did)) == 't')

# ---------- 8. Seyirci verisi ----------
pub = N("get_public_org(%s)" % lit(slug)); ps = N("get_public_state(%s)" % lit(slug))
blob = json.dumps(pub, ensure_ascii=False) + json.dumps(ps, ensure_ascii=False)
names = q("select string_agg(display_name, '§') from participants where session_id=%s" % lit(sess)).split('§')
tokens = q("select string_agg(token::text, ',') from participants where session_id=%s" % lit(sess)).split(',')
leaks = [n for n in names if n and n in blob] + [t for t in tokens if t in blob] + [c for c in every + [c2, new_sc] if c in blob]
rec('Seyirci verisinde katılımcı adı, token veya giriş kodu yok', not leaks, leaks[:5])
rec('Seyirci verisinde lider değerlendirme yanıtları yok', 'Ortak yararı gözetirim' not in blob and 'Sesi az' not in blob)
rec('Seyirci verisi ekonomi olaylarını ve ortak karar özetlerini içerir', len(pub['econ_events']) >= 3 and len(pub['joint']) >= 3, (len(pub['econ_events']), len(pub['joint'])))
rec('Gizli işaretli göstergeler seyirciye gitmez', all(i.get('public', True) is not False for i in pub['economy']['indicators']))
rec('Öneri metinleri yönetici açmadan seyirciye gitmez', 'tek hızlı yolu' not in blob)
A("select admin_proposal_public(%s,true)" % lit(p2))
rec('Yöneticinin açtığı öneri seyircide görünür (adsız)', any('tek hızlı yolu' in x['rationale'] for x in N("get_public_org(%s)" % lit(slug))['public_proposals']))
e = err(lambda: N("admin_proposal_public(%s,false)" % lit(p2)))
rec('Seyirci (anonim) yönetici işlemi yapamaz', e and 'permission denied' in e, e)
for t in ['subsectors', 'leader_answers', 'sub_proposals', 'joint_drafts', 'econ_events', 'org_messages']:
    v = err(lambda: q("select count(*) from %s" % t, 'anon'))
    if not (v is not None or q("select count(*) from %s" % t, 'anon') == '0'): rec('RLS ' + t, False)
rec('Yeni tablolar anonim okumaya kapalı (RLS)', all(err(lambda t=t: q("select count(*) from %s" % t, 'anon')) is not None or q("select count(*) from %s" % t, 'anon') == '0' for t in ['subsectors','leader_answers','sub_proposals','joint_drafts','econ_events','org_messages','joint_votes','leader_assignments']))

# ---------- 9. Sonraki aşama ve koşullu gelişme ----------
ctl('next')
pub = N("get_public_org(%s)" % lit(slug))
k2 = next(s for s in pub['stage_econ'] if s['key'] == 'k2')
rec('Kriz etkileri dönemine göre seyirciye aktarılır (k2: kuraklık)', len(k2['effects']) == 2 and k2['period'] == 2, k2['effects'])
ctl('close_stage')
tm = q("select count(*) from decisions where session_id=%s and stage_key='k2' and outcome='timeout_default'" % lit(sess))
ne = q("select count(*) from econ_events e join decisions d on d.id=e.decision_id where d.session_id=%s and d.stage_key='k2' and d.outcome='timeout_default'" % lit(sess))
rec('Ortak karar gelmezse süre dolunca 5 aktöre varsayılan seçenek uygulanır ve ekonomi olayı yazılır', tm == '5' and ne == '5', (tm, ne))
ls = N("get_org_state(%s)" % lit(lt['uretici']))
rec('Lider ekranında karar geçmişi (k1) görünüyor', any(h['stage_key'] == 'k1' and h['decision'] for h in ls['history']), ls['history'][:2])

# ---------- 10. Arayüz için eklenen alanlar ----------
st = N("get_org_state(%s)" % lit(first['uretici']))
rec('Alt sektör ekranı seçenekleri ayrıntı, ekonomi etkisi ve yönetişimle alır', len(st['options']) >= 4 and all('details' in o and 'econ' in o for o in st['options']), len(st['options']))
e = err(lambda: N("admin_public_org(%s)" % lit(sess)))
rec('admin_public_org anonim kullanıcıya kapalı', e and 'permission denied' in e, e)
ap = json.loads(q("select admin_public_org(%s)::text" % lit(sess), 'admin'))
rec('admin_public_org yönetici için seyirci özetini döndürür', ap and ap['org_enabled'] and len(ap['decisions']) >= 5, len(ap['decisions']) if ap else None)
pub = N("get_public_org(%s)" % lit(slug))
rec('Seyirci verisinde kararlar seçenek başlığı ve onay durumlarıyla yer alır (adsız)', pub['decisions'] and all('title' in d and 'approvals' in d and 'submitted_by' not in d for d in pub['decisions']), pub['decisions'][:1])
rec('Seyirci verisinde rol adları var', set(pub['role_names']) == set(R), pub['role_names'])
A("update sessions set scenario = jsonb_set(scenario, '{organization,public_decisions}', 'false') where id=%s" % lit(sess))
rec('Yönetici kararları seyirciden gizleyebilir (public_decisions=false)', N("get_public_org(%s)" % lit(slug))['decisions'] == [])
A("update sessions set scenario = scenario #- '{organization,public_decisions}' where id=%s" % lit(sess))

# ---------- 11. Alt sektör temsili (Kamu 11 alt sektör / 10 katılımcı) ----------
rep = q("select coalesce(string_agg(t.role||':'||t.key||'>'||h.key, ',' order by t.role, t.key), '') from subsectors t join subsectors h on h.id=t.represented_by where t.session_id=%s" % lit(sess))
rec('Senaryodaki temsil ilişkileri oturuma aktarıldı (kamu: denetim→lisans, tedarikçi: 2)', rep == 'kamu:denetim>lisans,tedarikci:sebeke_ekipman>enerji_yakit,tedarikci:su_altyapi>makine_bakim', rep)
kid = lambda k: subs['kamu'][k]['id']
# denetim'in kendi katılımcısı varsa pasifleştir; lisans'ta etkin bir katılımcı olsun
# (konferansta Denetim'in kodu dağıtılmaz; giriş sırası rastgele olduğundan Denetim'e girmiş biri boş kalan alt sektöre taşınır)
for pid in [x for x in q("select coalesce(string_agg(id::text, ','), '') from participants where subsector_id=%s and active" % lit(kid('denetim'))).split(',') if x]:
    empty = q("select ss.id from subsectors ss where ss.group_id=(select group_id from subsectors where id=%s) and ss.represented_by is null and ss.id<>%s and not exists (select 1 from participants x where x.subsector_id=ss.id and x.active and x.kind='alt_sektor') limit 1" % (lit(kid('denetim')), lit(kid('denetim'))))
    A("select admin_participant_set(%s,%s,%s)" % (lit(pid), 'true' if empty else 'false', lit(empty or None)))
lis = q("select token from participants where subsector_id=%s and active and kind='alt_sektor' limit 1" % lit(kid('lisans')))
if not lis:
    pid = q("select id from participants where group_id=(select group_id from subsectors where id=%s) and active and kind='alt_sektor' and subsector_id<>%s and id<>(select leader_participant_id from groups where id=(select group_id from subsectors where id=%s)) limit 1" % (lit(kid('lisans')), lit(kid('denetim')), lit(kid('lisans'))))
    A("select admin_participant_set(%s,true,%s)" % (lit(pid), lit(kid('lisans'))))
    lis = q("select token from participants where id=%s" % lit(pid))
ctl('next')
ks = N("get_org_state(%s)" % lit(lt['kamu']))
den = next(x for x in ks['subsectors'] if x['key'] == 'denetim')
rec('Katılımcısı olmayan Denetim, Lisans ve izinler temsiliyle oy hakkını korur', den['members'] == 0 and den['eligible'] is True and den['represented_by'] == 'Lisans ve izinler', den)
own = sum(1 for x in ks['subsectors'] if x['enabled'] and x['members'] > 0)
rec('Kamu: 10 katılımcıyla 11 alt sektörün hepsi ortak karar eşiğinde sayılır', ks['need']['eligible'] == own + 1 and ks['need']['eligible'] == 11, (ks['need'], own))
ls_st = N("get_org_state(%s)" % lit(lis))
rec('Temsil eden alt sektör ekranında temsil ettiği alt sektör yazar', ls_st['subsector']['represents'] == ['Denetim'], ls_st['subsector'].get('represents'))
opt = ks['options'][0]['key']
dk = N("joint_draft_create(%s,'karar',%s,null,null,'Temsil testi')" % (lit(lt['kamu']), lit(opt)))
N("joint_vote(%s,%s,true,'Lisans görüşü')" % (lit(lis), lit(dk)))
vv = q("select string_agg(ss.key||':'||v.support::text||':'||left(v.comment,9), ',' order by ss.key) from joint_votes v join subsectors ss on ss.id=v.subsector_id where v.draft_id=%s" % lit(dk))
rec('Lisans ve izinlerin oyu Denetim için de "Temsilen" kaydedildi', vv == 'denetim:true:Temsilen:,lisans:true:Lisans gö', vv)
# Denetim'e kendi katılımcısı gelirse kendi oyu geçerli olur
dt = N("join_by_code(%s,%s,'Denetim temsilcisi')" % (lit(slug), lit(subs['kamu']['denetim']['code']))) if int(q("select count(*) from participants where group_id=(select group_id from subsectors where id=%s) and kind='alt_sektor' and active" % lit(kid('denetim')))) < 10 else None
if dt is None:
    other = q("select id from participants where group_id=(select group_id from subsectors where id=%s) and active and kind='alt_sektor' and subsector_id not in (%s,%s) and id<>(select leader_participant_id from groups where id=(select group_id from subsectors where id=%s)) limit 1" % (lit(kid('denetim')), lit(kid('denetim')), lit(kid('lisans')), lit(kid('denetim'))))
    A("select admin_participant_set(%s,true,%s)" % (lit(other), lit(kid('denetim'))))
    dtok = q("select token from participants where id=%s" % lit(other))
else: dtok = dt['token']
N("joint_vote(%s,%s,false,'Denetim kapasitesi yok')" % (lit(dtok), lit(dk)))
N("joint_vote(%s,%s,true,'Lisans tekrar')" % (lit(lis), lit(dk)))
vv = q("select v.support::text from joint_votes v where v.draft_id=%s and v.subsector_id=%s" % (lit(dk), lit(kid('denetim'))))
rec('Kendi katılımcısı olan alt sektörün oyunu temsilci ezemez', vv == 'false', vv)
e1 = err(lambda: A("select admin_subsector_represent(%s,%s)" % (lit(kid('lisans')), lit(kid('lisans')))))
e2 = err(lambda: A("select admin_subsector_represent(%s,%s)" % (lit(kid('lisans')), lit(kid('denetim')))))
e3 = err(lambda: A("select admin_subsector_represent(%s,%s)" % (lit(kid('lisans')), lit(subs['uretici'][list(subs['uretici'])[0]]['id']))))
e4 = err(lambda: N("admin_subsector_represent(%s,null)" % lit(kid('denetim'))))
rec('Temsil kuralları: kendini, zincirleme ve başka aktörü temsil reddedilir; anonime kapalı', e1 and 'kendini' in e1 and e2 and 'temsil' in e2 and e3 and 'aynı ana aktöre' in e3 and e4 and 'permission denied' in e4, (e1, e2, e3, e4))
A("select admin_subsector_represent(%s,null)" % lit(kid('denetim')))
rec('Yönetici temsili kaldırabilir', q("select represented_by is null from subsectors where id=%s" % lit(kid('denetim'))) == 't')

# ---------- 12. Ekonomi veri bütünlüğü denetimi (supabase/araclar/03_ekonomi_butunlugu.sql) ----------
def integrity():
    pr = subprocess.run(DB[:-1] + ['-f', 'supabase/araclar/03_ekonomi_butunlugu.sql'], capture_output=True, text=True)
    return {l.split('|')[0]: int(l.split('|')[1]) for l in pr.stdout.split() if '|' in l}
ig = integrity()
rec('Ekonomi bütünlük denetimi: 7 kontrolün hepsi 0 (olay eksik/farklı/dönem/rol/oy tutarsızlığı yok)', len(ig) == 7 and all(v == 0 for v in ig.values()), ig)
ev = q("select id from econ_events where session_id=%s limit 1" % lit(sess))
orig = q("select effects::text from econ_events where id=%s" % lit(ev))
q("update econ_events set effects='[{\"op\":\"import\",\"resource\":\"elektrik\",\"amount\":999}]' where id=%s" % lit(ev))
ig2 = integrity()
q("update econ_events set effects=%s::jsonb where id=%s" % (lit(orig), lit(ev)))
rec('Elle değiştirilmiş ekonomi olayı denetimde yakalanır', ig2.get('olay_etkisi_senaryodan_farkli') == 1 and integrity().get('olay_etkisi_senaryodan_farkli') == 0, ig2)
e = err(lambda: N("(select count(*) from econ_events)"))
rec('Ekonomi olayları anonim kullanıcıya doğrudan kapalı (yalnızca özet RPC)', (e and 'permission denied' in e) or N("(select count(*) from econ_events)") == 0, e)

# ---------- 13. Kod denemesi sınırı (kaba kuvvete karşı) ----------
def NH(sql, ip):
    pre = "set role anon; set request.jwt.claims to '{\"role\":\"anon\"}'; set request.headers to '{\"x-forwarded-for\":\"%s, 10.0.0.1\"}';" % ip
    p = subprocess.run(DB, input=pre + 'select (' + sql + ')::text;', capture_output=True, text=True)
    if p.returncode != 0: return {'error': p.stderr.strip().splitlines()[0].replace('ERROR:  ', '')}
    return json.loads(p.stdout.strip().splitlines()[-1])
bad = [NH("join_by_code(%s,'QQQQQQ%d','x')" % (lit(slug), i), '203.0.113.7').get('error', '') for i in range(20)]
rec('Hatalı kodlar reddedilir ve kayda geçer (20 deneme)', all('geçersiz' in b.lower() for b in bad) and q("select count(*) from code_attempts where session_id=%s" % lit(sess)) >= '20', bad[:1])
blk = NH("join_by_code(%s,%s,'Yeni grup üyesi')" % (lit(slug), lit(gcodes['tuketici'])), '203.0.113.7')
rec('Aynı istemciden 10 dakikada 20 hatalı denemeden sonra doğru kod da geçici olarak engellenir', 'Çok fazla' in blk.get('error', ''), blk)
okb = NH("join_by_code(%s,%s,'Başka cihaz')" % (lit(slug), lit(gcodes['tuketici'])), '198.51.100.9')
rec('Başka istemci etkilenmez (doğru kodla girer)', okb.get('kind') == 'grup' and okb.get('token'), okb.get('error') or okb.get('kind'))
rec('Deneme kaydında istemci adresi açık yazılmaz (yalnızca özet)', q("select count(*) from code_attempts where client like '%%203.0.113%%'") == '0')
e = err(lambda: N("(select count(*) from code_attempts)"))
rec('Deneme kayıtları anonim kullanıcıya kapalı', (e and 'permission denied' in e) or N("(select count(*) from code_attempts)") == 0, e)

out = dict(total=len(results), passed=sum(1 for r in results if r[1]), failed=[r for r in results if not r[1]], results=results)
json.dump(out, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
print('\nTOPLAM %d, BAŞARILI %d, BAŞARISIZ %d' % (out['total'], out['passed'], len(out['failed'])))
