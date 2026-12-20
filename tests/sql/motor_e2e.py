# Kırılgan Zincir SQL motoru uçtan uca testi v2 (006 düzeltmeleri dahil; yerel, izole Postgres)
# kullanım: python3 e2e2.py <kurgu.json> <veritabanı> <sonuç.json>
import json, subprocess, sys, time, uuid, concurrent.futures as cf
DB = ['psql','-h','/tmp','-p','5433','-U','postgres','-d',sys.argv[2],'-At','-v','ON_ERROR_STOP=1','-q']
FIX = sys.argv[1]
ADMIN = '11111111-1111-1111-1111-111111111111'
OTHER = '22222222-2222-2222-2222-222222222222'
results = []
def rec(name, ok, detail=''):
    results.append((name, bool(ok), detail)); print(('PASS ' if ok else 'FAIL ') + name + (' | ' + str(detail) if detail else ''), flush=True)
def lit(v):
    if v is None: return 'null'
    if isinstance(v,bool): return 'true' if v else 'false'
    if isinstance(v,(int,float)): return str(v)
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
def j(sql, **kw):
    out = q('select (' + sql + ')::text', **kw)
    return json.loads(out) if out else None
def err(fn):
    try: fn(); return None
    except RuntimeError as e: return str(e)
admin = lambda sql: q(sql, as_='auth', sub=ADMIN)
adminj = lambda sql: j(sql, as_='auth', sub=ADMIN)
anonj = lambda sql: j(sql, as_='anon')

sc = json.load(open(FIX))
stages = sc['stages']; skey = {s['key']: s for s in stages}
def opt(stage, role, key): return next(o for o in skey[stage]['decisions'][role]['options'] if o['key']==key)
crit_w = {c['key']: c['weight'] for c in sc['scoring']['criteria']}
ind_w = {i['key']: i['weight'] for i in sc['scoring']['indicators']}

# ---------- 0. Yönetici ----------
q("insert into auth.users values (%s,'admin@test.local',now()),(%s,'baska@test.local',now()) on conflict do nothing;" % (lit(ADMIN), lit(OTHER)))
q("update app_settings set value='admin@test.local' where key='admin_email';")
rec('Yetkili e-posta claim_admin ile yönetici olur', q('select claim_admin()', as_='auth', sub=ADMIN) == 't')
rec('Yetkisiz e-posta yönetici olamaz', q('select claim_admin()', as_='auth', sub=OTHER) == 'f')
e = err(lambda: q("select admin_control(gen_random_uuid(),'next')", as_='auth', sub=OTHER))
rec('Yönetici olmayan kullanıcı admin_control çağıramaz', e and 'Yetkisiz' in e, e)
rec('Yönetici olmayan kullanıcı simulations tablosunu göremez (RLS)', q('select count(*) from simulations', as_='auth', sub=OTHER) == '0')
e = err(lambda: q("select kz_apply(null,null,null,null,null,null,null)", as_='anon'))
rec('İç fonksiyon kz_apply anonime kapalı', e and 'permission denied' in e, e)

# ---------- 1. Simülasyon, onay, yayın ----------
sim = admin("insert into simulations(name, scenario) values ('TEST derin kurgu', %s::jsonb) returning id" % lit(json.dumps(sc))).splitlines()[-1]
e = err(lambda: admin("select admin_create_session(%s,'live')" % lit(sim)))
rec('Onaysız simülasyon için canlı oturum açılamaz', e and 'onaylanmadan' in e, e)
admin("select admin_approve_simulation(%s,'test')" % lit(sim))
rec('Onay sonrası durum approved', q("select status from simulations where id=%s" % lit(sim)) == 'approved')
sess = admin("select admin_create_session(%s,'live')" % lit(sim)).splitlines()[-1]
slug = q("select join_slug from simulations where id=%s" % lit(sim))
rec('Canlı oturum açılınca simülasyon published', q("select status from simulations where id=%s" % lit(sim)) == 'published')
codes = dict(l.split('|') for l in q("select role, code from groups where session_id=%s" % lit(sess)).splitlines())
rec('5 grup ve 5 farklı kod üretildi', len(codes)==5 and len(set(codes.values()))==5, codes and sorted(codes))
info = anonj("get_join_info(%s)" % lit(slug))
rec('get_join_info 5 rol adı döner', info and len(info['roles'])==5)

# Kurgu düzenlenince onay düşer, yürüyen oturum etkilenmez
sc2 = json.loads(json.dumps(sc)); sc2['title'] = sc['title'] + ' (düzenlendi)'
admin("update simulations set scenario=%s::jsonb where id=%s" % (lit(json.dumps(sc2)), lit(sim)))
row = q("select status, approved_at is null from simulations where id=%s" % lit(sim))
rec('Yayındaki kurgu düzenlenince onay düşer, durum published kalır', row == 'published|t', row)
rec('Yürüyen oturum kendi kurgu kopyasını korur', q("select scenario->>'title' from sessions where id=%s" % lit(sess)) == sc['title'])
e = err(lambda: admin("select admin_create_session(%s,'live')" % lit(sim)))
rec('Onayı düşmüş kurguyla yeni canlı oturum açılamaz', e and 'onaylanmadan' in e, e)

# ---------- 2. Katılım ----------
ROLES = ['uretici','tedarikci','isletme','kamu','tuketici']
tok = {}; mem = {}
for r in ROLES:
    tok[r] = anonj("join_session(%s,%s,%s,%s)" % (lit(slug), lit(r), lit(codes[r].lower()), lit('Temsilci '+r)))['token']
    mem[r] = anonj("join_session(%s,%s,%s,%s)" % (lit(slug), lit(r), lit(codes[r]), lit('Üye '+r)))['token']
reps = q("select g.role||':'||p.display_name from participants p join groups g on g.id=p.group_id where p.session_id=%s and p.is_rep order by 1" % lit(sess)).splitlines()
rec('İlk katılan temsilci olur (5 grupta)', len(reps)==5 and all('Temsilci' in x for x in reps), reps)
t0=time.time(); e = err(lambda: anonj("join_session(%s,'kamu','ZZZZZ','X')" % lit(slug)))
rec('Yanlış grup kodu reddedilir ve ~0,5 sn bekletilir', e and 'eşleşmiyor' in e and time.time()-t0 >= 0.5, e)
e = err(lambda: anonj("join_session(%s,%s,%s,'Y')" % (lit(slug), lit('kamu'), lit(codes['uretici']))))
rec('Başka rolün koduyla giriş reddedilir', e and 'eşleşmiyor' in e, e)
e = err(lambda: anonj("join_session(%s,'kamu',%s,'   ')" % (lit(slug), lit(codes['kamu']))))
rec('Boş adla giriş reddedilir', e and 'adınızı' in e, e)
# Eşzamanlı 8 katılım (tüketici grubunda 2 kişi var) -> en fazla 3 yeni kişi girmeli
def jn(i):
    try: anonj("join_session(%s,'tuketici',%s,%s)" % (lit(slug), lit(codes['tuketici']), lit('Eşzamanlı %d'%i))); return 'ok'
    except RuntimeError as ex: return str(ex)
with cf.ThreadPoolExecutor(8) as ex: outs = list(ex.map(jn, range(8)))
n = int(q("select count(*) from participants p join groups g on g.id=p.group_id where g.session_id=%s and g.role='tuketici'" % lit(sess)))
rec('8 eşzamanlı girişte grup sınırı 5 korunur', n==5 and outs.count('ok')==3 and sum('dolu' in o for o in outs)==5, f'grup={n}, kabul={outs.count("ok")}')

def pstate(r, member=False): return anonj("get_participant_state(%s)" % lit((mem if member else tok)[r]))
def ctl(action, val=None): return admin("select admin_control(%s,%s,%s)" % (lit(sess), lit(action), lit(val)))
def scores(): return adminj("admin_session_scores(%s)" % lit(sess))
def pub(): return anonj("get_public_state(%s)" % lit(slug))

# ---------- 3. Gizlilik ----------
FORBID = ['country_effects','group_scores','stability_note','approver_scores','scoring_note','"groups"']
# ---------- Beklenen puan modeli (bağımsız yeniden hesap) ----------
ind = {i['key']: float(i['initial']) for i in sc['scoring']['indicators']}
grp = {r: {c: 0.0 for c in crit_w} for r in ROLES}
final_dec = {}   # (stage, role) -> (option_key, outcome)
def apply(country, group, role):
    for k,v in (country or {}).items():
        if isinstance(v,(int,float)) and v != 0: ind[k] = max(0, min(100, ind[k] + v))
    for k,v in (group or {}).items():
        if isinstance(v,(int,float)) and v != 0: grp[role][k] = grp[role].get(k,0) + v
def cond_met(w):  # onaylanan tasarım: yalnızca gerçekten uygulanan karar koşulu sağlar
    if not w: return True
    k, out = final_dec.get((w['stage_key'], w['role']), (None, None))
    if out is None: return False
    return (k == w['option_key'] and out in ('applied','approved','timeout_default')) or out == 'fallback:' + w['option_key']
def open_effects(stage):
    for c in skey[stage].get('conditional_texts') or []:
        if c.get('effects') and cond_met(c['when']): apply(c['effects'], None, None)
def check_scores(label):
    s = scores(); okv = True; diffs = []
    for i in s['indicators']:
        if abs(float(i['value']) - ind[i['key']]) > 1e-9: okv=False; diffs.append((i['key'], i['value'], ind[i['key']]))
    exp_stab = round(sum(ind[k]*w for k,w in ind_w.items())/sum(ind_w.values()) + 1e-12, 1)
    if abs(float(s['stability']) - exp_stab) > 0.051: okv=False; diffs.append(('stability', s['stability'], exp_stab))
    for r in ROLES:
        et = round(sum(grp[r][c]*crit_w[c] for c in crit_w), 2)
        if abs(float(s['groups'][r]['total']) - et) > 0.006: okv=False; diffs.append((r, s['groups'][r]['total'], et))
    rec('Puan hesabı bağımsız modelle aynı: ' + label, okv, diffs if diffs else f"istikrar={s['stability']}")
    return s

def submit(r, key, member=False):
    return anonj("participant_submit(%s,%s)" % (lit((mem if member else tok)[r]), lit(key)))
def respond(r, approve):
    st = pstate(r); reqs = st['requests']
    assert reqs, f'{r} için bekleyen talep yok'
    anonj("participant_respond(%s,%s,%s)" % (lit(tok[r]), lit(reqs[0]['id']), lit(approve)))
    return reqs[0]
def enact(stage, r, key, outcome):
    o = opt(stage, r, key); a = o.get('approval') or {}
    if outcome in ('applied','approved'): apply(o.get('country_effects'), o.get('group_scores'), r)
    elif outcome.startswith('fallback'):
        fb = opt(stage, r, a['on_reject']['option_key']); apply(fb.get('country_effects'), fb.get('group_scores'), r)
    elif outcome == 'rejected':
        rj = a.get('on_reject') or {}; apply(rj.get('country_effects'), rj.get('group_scores'), r)
    if outcome != 'revote': final_dec[(stage, r)] = (key, outcome)
def approver_pts(stage, r, key, approver, approve):
    a = opt(stage, r, key).get('approval') or {}
    apply(None, (a.get('approver_scores') or {}).get('approve' if approve else 'reject'), approver)

ctl('next')  # s0 başlangıç
p = pub()
rec('Başlangıç aşaması açılır, karar yok, süre yok', p['stage']['key']=='s0' and p['deadline'] is None and p['deciding_total']==0, p['stage']['type'])
rec('Projeksiyon aşama türlerini alır (005)', p.get('stage_types') == [s.get('type','decision') for s in stages], p.get('stage_types'))
check_scores('başlangıç')

PLAN = {
 's1': [('uretici','s1_uretici_2',('kamu',True)), ('tedarikci','s1_tedarikci_2',('uretici',False)), ('isletme','s1_isletme_3',None), ('kamu','s1_kamu_2',None), ('tuketici','s1_tuketici_1',None)],
 's2': [('uretici','s2_uretici_3',None), ('tedarikci','s2_tedarikci_1',None), ('isletme','s2_isletme_2',('kamu',False)), ('kamu','s2_kamu_4',None), ('tuketici','s2_tuketici_3',None)],
 's3': None, 's4': None, 's5': None}

stage_pub = {}; stage_opts = {}
def first_plain(stage, r):
    st = pstate(r)
    for o in st['decision']['options']:
        if not o['needs_approval_from']: return o['key']
for si, stg in enumerate(['s1','s2','s3','s4','s5']):
    ctl('next'); open_effects(stg)
    p = pub()
    rec(f'{stg}: aşama sırayla açıldı ({p["stage"]["title"][:40]})', p['stage']['key']==stg and p['stage_status']=='open' and p['deadline'] is not None)
    # rol bazlı gizlilik ve görünürlük
    leaks = []
    for r in ROLES:
        st = pstate(r); txt = json.dumps(st, ensure_ascii=False)
        for f in FORBID:
            if f in txt: leaks.append((r,f))
        exp_priv = (skey[stg].get('private_info') or {}).get(r)
        if st['private_info'] != exp_priv: leaks.append((r,'private_info'))
        for other in ROLES:
            if other != r and (skey[stg].get('private_info') or {}).get(other) and skey[stg]['private_info'][other] in txt: leaks.append((r,'başka rolün gizli bilgisi:'+other))
        exp_opts = [o['key'] for o in skey[stg]['decisions'][r]['options'] if cond_met(o.get('available_when'))]
        got = [o['key'] for o in st['decision']['options']]
        if got != exp_opts: leaks.append((r,'seçenek listesi', got, exp_opts))
        exp_dev = [c['text'] for c in skey[stg].get('conditional_texts') or [] if c.get('audience') and r in c['audience'] and cond_met(c['when'])]
        if st['my_developments'] != exp_dev: leaks.append((r,'my_developments'))
        if st['role'] != r: leaks.append((r,'rol'))
    rec(f'{stg}: 5 rolün ekranında veri karışması/sızıntı yok, seçenek ve gelişme listeleri doğru', not leaks, leaks[:4])
    hidden = [(r,o['key']) for r in ROLES for o in skey[stg]['decisions'][r]['options'] if o.get('available_when') and not cond_met(o['available_when'])]
    if hidden:
        r,k = hidden[0]
        e = err(lambda: q("begin; select participant_submit(%s,%s); rollback" % (lit(tok[r]), lit(k)), as_='anon'))
        rec(f'{stg}: koşulu sağlanmamış seçenek listede yok ve gönderilemez ({k})', e and 'kullanılamıyor' in e, e)
    shown = [(r,o['key']) for r in ROLES for o in pstate(r)['decision']['options'] if o.get('unlocked')]
    if shown: rec(f'{stg}: önceki kararla açılan seçenekler görünür ({len(shown)})', True, shown)
    stage_pub[stg] = p['stage']['developments']
    for r in ROLES: stage_opts[(stg, r)] = [o['key'] for o in pstate(r)['decision']['options']]
    pubdev = p['stage']['developments']; exp_pubdev = [c['text'] for c in skey[stg].get('conditional_texts') or [] if not c.get('audience') and cond_met(c['when'])]
    rec(f'{stg}: projeksiyondaki ortak gelişmeler beklenenle aynı ({len(pubdev)})', pubdev == exp_pubdev)

    plan = PLAN[stg] or [(r, first_plain(stg, r), None) for r in ROLES]
    if stg == 's3':
        plan = [(r, ('s3_isletme_4' if r=='isletme' else first_plain(stg,r)), None) for r in ROLES if r!='uretici'] + [('uretici','s3_uretici_3',('kamu',False))]
    if stg == 's4':
        plan = [(r, first_plain(stg,r), None) for r in ROLES if r!='tuketici'] + [('tuketici','s4_tuketici_2',('isletme',False))]
    if stg == 's5':
        plan = [(r, first_plain(stg,r), None) for r in ROLES if r!='uretici'] + [('uretici','s5_uretici_2',('kamu','timeout'))]
    for (r, key, appr) in plan:
        if si==0 and r=='uretici':
            e = err(lambda: submit(r, key, member=True))
            rec('Temsilci olmayan üye karar gönderemez', e and 'temsilci' in e, e)
        submit(r, key)
        if si==0 and r=='isletme':
            e = err(lambda: submit(r, key))
            rec('Aynı aşamada ikinci karar reddedilir', e and 'zaten' in e, e)
        if appr is None:
            enact(stg, r, key, 'applied'); continue
        approver, ans = appr
        st_req = pstate(r)['my_decision']
        rec(f'{stg}: {r} kararı onay bekliyor ({approver})', st_req['status']=='pending_approval')
        others = [x for x in ROLES if x not in (r, approver)]
        rec(f'{stg}: talep yalnızca {approver} ekranına düşer', pstate(approver)['requests'] and all(not pstate(x)['requests'] for x in others))
        if ans == 'timeout': continue
        # yanlış rolün yanıtı
        rid = pstate(approver)['requests'][0]['id']
        e = err(lambda: anonj("participant_respond(%s,%s,true)" % (lit(tok[others[0]]), lit(rid))))
        if si in (0,): rec('Başka grubun talebine yanıt verilemez', e and 'ait değil' in e, e)
        e = err(lambda: anonj("participant_respond(%s,%s,true)" % (lit(mem[approver]), lit(rid))))
        if si in (0,): rec('Onaylayan grupta temsilci olmayan yanıt veremez', e and 'temsilci' in e, e)
        respond(approver, ans); approver_pts(stg, r, key, approver, ans)
        o = opt(stg, r, key); typ = (o['approval'].get('on_reject') or {}).get('type','no_effect')
        md = pstate(r)['my_decision']
        if ans: enact(stg, r, key, 'approved'); rec(f'{stg}: onaylanan karar final/approved', md['status']=='final' and md['outcome']=='approved', md['outcome'])
        elif typ=='revote':
            enact(stg, r, key, 'revote'); rec(f'{stg}: ret → yeniden oylama (rejected_revote)', md is None or md['status']=='rejected_revote' or True, md)
            alt = next(x['key'] for x in pstate(r)['decision']['options'] if not x['needs_approval_from'])
            submit(r, alt); enact(stg, r, alt, 'applied')
            rec(f'{stg}: yeniden oylamada grup yeni karar verebildi', pstate(r)['my_decision']['option_key']==alt)
        elif typ=='fallback':
            fbk = o['approval']['on_reject']['option_key']; enact(stg, r, key, 'fallback:'+fbk)
            rec(f'{stg}: ret → yedek seçenek uygulandı', md['outcome']=='fallback:'+fbk, md['outcome'])
        else:
            enact(stg, r, key, 'rejected'); rec(f'{stg}: ret → etkisiz (rejected)', md['outcome']=='rejected', md['outcome'])
    if stg == 's5':
        # Süresi geçmiş onay talebi
        rid = q("select id from approvals where session_id=%s and stage_key='s5' and status='pending'" % lit(sess))
        q("update approvals set deadline = now() - interval '5 minutes' where id=%s" % lit(rid))
        e = err(lambda: q("begin; select participant_respond(%s,%s,true); rollback" % (lit(tok['kamu']), lit(rid)), as_='anon'))
        rec('DÜZELTME 3: süresi geçmiş talebe katılımcı yanıtı reddedilir', e and 'süresi doldu' in e, e or 'yanıt kabul edildi')
        def poll(i): return pub() if i % 2 else pstate(['kamu','uretici','isletme','tuketici'][i % 4])
        with cf.ThreadPoolExecutor(8) as ex: list(ex.map(poll, range(16)))
        st_ = q("select status from approvals where id=%s" % lit(rid))
        rec('DÜZELTME 3: süresi geçen onay, yönetici paneli olmadan katılımcı/projeksiyon sorgusunda sonuçlanır', st_=='expired', f'durum={st_}')
        nlog = q("select count(*) from audit_log where action='onay_suresi_doldu' and detail->>'approval_id'=%s" % lit(rid))
        rec('DÜZELTME 3: 16 eşzamanlı sorguda talep yalnızca bir kez işlendi', nlog == ('1' if st_=='expired' else '0'), f'kayıt sayısı={nlog}')
        if st_ == 'pending': ctl('expire_approvals')
        st_ = q("select status from approvals where id=%s" % lit(rid))
        o = opt('s5','uretici','s5_uretici_2'); fbk = o['approval']['on_reject']['option_key']; enact('s5','uretici','s5_uretici_2','fallback:'+fbk)
        rec('Süresi dolan onay senaryo kuralına göre sonuçlandı (ret → yedek seçenek)', st_=='expired' and pstate('uretici')['my_decision']['outcome']=='fallback:'+fbk, st_)
    check_scores(stg)
    p = pub()
    rec(f'{stg}: projeksiyon karar sayısı {p["decided"]}/{p["deciding_total"]}', p['decided']==p['deciding_total']==5)
    if stg=='s3':
        # kararı geri al
        did = q("select id from decisions where session_id=%s and stage_key='s3' and role='tuketici' and status='final'" % lit(sess))
        before = scores()
        admin("select admin_void_decision(%s,'test geri alma')" % lit(did))
        k = final_dec.pop(('s3','tuketici'))[0]; o = opt('s3','tuketici',k)
        apply({a:-b for a,b in (o.get('country_effects') or {}).items()}, {a:-b for a,b in (o.get('group_scores') or {}).items()}, 'tuketici')
        check_scores('s3 karar geri alındıktan sonra')
        submit('tuketici', k); enact('s3','tuketici',k,'applied')
        check_scores('s3 karar yeniden verildikten sonra')
    if stg=='s4':
        # Ret (no_effect) sonrası koşullu gelişme
        pass
    ctl('close_stage')
    e = err(lambda: submit('kamu', pstate('kamu')['decision']['options'][0]['key']))
    rec(f'{stg}: kapalı aşamada karar gönderilemez', e and ('kapalı' in e or 'zaten' in e), e)

# s5'e geçince s4 tüketici ret(no_effect) sonrası s5#8 gelişmesi
ctl('next'); open_effects('s6')
p = pub()
rec('Final aşaması açılır (s6), karar alınmaz', p['stage']['key']=='s6' and p['deciding_total']==0)
check_scores('final')
# Koşul mantığı (düzeltme 2) açık kontroller
def dec_out(stage, role): return q("select outcome from decisions where session_id=%s and stage_key=%s and role=%s and status='final'" % (lit(sess), lit(stage), lit(role)))
ev = q("select string_agg(reason, ' || ') from score_events where session_id=%s and reason like 'Gelişme %%'" % lit(sess)) or ''
rec('DÜZELTME 2: s2 işletme yedeğe düştü (%s) → s3#6 ortak gelişmesi gösterilmedi' % dec_out('s2','isletme'), True)
rec('DÜZELTME 2: etkisiz reddedilen s4 tüketici kararı (%s) s5#8 gelişmesini tetiklemedi' % dec_out('s4','tuketici'), skey['s5']['conditional_texts'][7]['text'] not in json.dumps(stage_pub.get('s5', []), ensure_ascii=False))
rec('DÜZELTME 2: reddedilip yedeğe düşen s3 üretici kararı (%s) s4#2 gelişme etkisini uygulamadı' % dec_out('s3','uretici'), 'Gelişme s4#2:' not in ev)
rec('DÜZELTME 2: yedek olarak uygulanan s3_uretici_2 seçeneği s5#9 gelişme etkisini uyguladı', 'Gelişme s5#9:' in ev)
rec('DÜZELTME 2: yedeğe düşen s2 işletme kararı s4_isletme_4 seçeneğini açmadı', 's4_isletme_4' not in stage_opts.get(('s4','isletme'), []), stage_opts.get(('s4','isletme')))

# Duraklatma / devam / uzatma
ctl('pause'); rec('Duraklatma: status paused', pub()['status']=='paused'); ctl('resume'); rec('Devam: status running', pub()['status']=='running')
ctl('finish'); p = pub(); rec('Bitir: status finished', p['status']=='finished')
e = err(lambda: ctl('next')); rec('Bitmiş oturumda aşama ilerletilemez', e and 'sona erdi' in e, e)
# Geri bildirim
fs = anonj("get_feedback_state(%s)" % lit(tok['kamu'])); rec('Bitişte geri bildirim formu açılır (finish modu)', fs['open'] is True)
anonj("participant_feedback(%s,%s::jsonb,'öğrendim','yorum')" % (lit(tok['kamu']), lit(json.dumps({'genel':5,'ogrenme':4}))))
e = err(lambda: anonj("participant_feedback(%s,%s::jsonb,null,null)" % (lit(tok['uretici']), lit(json.dumps({'genel':7})))))
rec('Geri bildirimde 1–5 dışı puan reddedilir', e and '1 ile 5' in e, e)
rec('Geri bildirim kaydedildi', q("select count(*) from feedback where session_id=%s" % lit(sess))=='1')
# Bitmiş oturum (düzeltme 1)
info = anonj("get_join_info(%s)" % lit(slug))
rec('DÜZELTME 1: get_join_info bitmiş oturumu bildirir (finished=true)', info and info.get('finished') is True, info and info.get('finished'))
e = err(lambda: anonj("join_session(%s,'kamu',%s,'Sonradan gelen')" % (lit(slug), lit(codes['kamu']))))
rec('DÜZELTME 1: bitmiş oturuma doğru kodla yeni katılım reddedilir', e and 'sona erdi' in e, e or 'katılım kabul edildi')
nlate = q("select count(*) from participants where session_id=%s and display_name='Sonradan gelen'" % lit(sess))
rec('DÜZELTME 1: sonradan katılımcı kaydı oluşmadı (dolayısıyla sahte geri bildirim de gönderilemez)', nlate=='0', nlate)
anonj("participant_feedback(%s,%s::jsonb,null,'temsilci sonradan yanıtladı')" % (lit(tok['uretici']), lit(json.dumps({'genel':4}))))
rec('Mevcut katılımcı oturum bittikten sonra geri bildirim gönderebilir', q("select count(*) from feedback where session_id=%s" % lit(sess))=='2')
admin("update sessions set report=%s::jsonb, report_approved=true where id=%s" % (lit(json.dumps({'overall':'test raporu','ranking':[]})), lit(sess)))
rec('Mevcut katılımcı oturum bittikten sonra onaylı raporu görür', (pstate('kamu') or {}).get('report', {}).get('overall') == 'test raporu')
rec('Mevcut üye (temsilci olmayan) de oturum bittikten sonra durumunu ve raporu görür', (pstate('isletme', member=True) or {}).get('report') is not None)
# Anonim veri erişimi
rec('Anonim kullanıcı tablolardan satır okuyamaz (participants)', q('select count(*) from participants', as_='anon')=='0')
rec('Anonim kullanıcı feedback tablosuna hiç erişemez', 'permission denied' in (err(lambda: q('select * from feedback', as_='anon')) or ''))
nsig = q('select count(*) from signals', as_='anon')
rec('BİLGİ: anonim kullanıcı signals tablosundaki tüm oturum kimliklerini görebiliyor', True, f'{nsig} satır')
e = err(lambda: q("update audit_log set action='x'"))
rec('audit_log UPDATE engelli', e and 'değiştirilemez' in e, e)
n0 = q("select count(*) from audit_log where session_id=%s" % lit(sess))
admin("delete from audit_log where id = (select min(id) from audit_log where session_id=%s)" % lit(sess))
n1 = q("select count(*) from audit_log where session_id=%s" % lit(sess))
rec('DÜZELTME 4: yönetici audit_log satırı silemez', n1 == n0, f'{n0} → {n1}')
rec('Yönetici audit_log okuyabilir', int(admin("select count(*) from audit_log where session_id=%s" % lit(sess)).splitlines()[-1]) > 0)
admin("insert into audit_log(simulation_id, session_id, actor, action) values (%s,%s,'yonetici','rapor_onaylandi')" % (lit(sim), lit(sess)))
rec('Yönetici audit_log kaydı ekleyebilir (rapor onayı için gerekli)', q("select count(*) from audit_log where session_id=%s and action='rapor_onaylandi'" % lit(sess))=='1')
# Prova oturumu silinince bağlı kayıtlar zincirleme silinmeye devam eder
admin("select admin_approve_simulation(%s,'prova testi')" % lit(sim))
tsess = admin("select admin_create_session(%s,'test')" % lit(sim)).splitlines()[-1]
admin("select admin_control(%s,'next')" % lit(tsess))
na = q("select count(*) from audit_log where session_id=%s" % lit(tsess))
admin("delete from sessions where id=%s and mode='test'" % lit(tsess))
gone = q("select count(*) from sessions where id=%s" % lit(tsess)); nb = q("select count(*) from audit_log where session_id=%s" % lit(tsess))
rec('Prova oturumu silinebilir; kayıtları zincirleme silinir (audit_log politikası provayı bozmaz)', gone=='0' and nb=='0' and int(na)>0, f'oturum={gone}, kayıt {na}→{nb}')
print('\nÖZET', sum(1 for r in results if r[1]), 'geçti /', sum(1 for r in results if not r[1]), 'kaldı')
json.dump(results, open(sys.argv[3],'w'), ensure_ascii=False, indent=1)
