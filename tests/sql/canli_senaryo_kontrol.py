# Canlıdan SALT OKUNUR alınan dışa aktarımı (supabase/araclar/01_canli_senaryo_disa_aktarim.sql) yerelde denetler.
# Canlıya bağlanmaz, hiçbir şeyi düzeltmez. Yerel veritabanında 007 kurulu olmalı (tests/sql/veritabani_kur.sh kz_kontrol).
# kullanım: python3 tests/sql/canli_senaryo_kontrol.py <canli_senaryolar.json> <yerel_veritabani> [rapor.json]
import json, re, subprocess, sys
EXP, DBN = sys.argv[1], sys.argv[2]
d = json.load(open(EXP))
DB = ['psql','-h','/tmp','-p','5433','-U','postgres','-d',DBN,'-At','-q','-v','ON_ERROR_STOP=1']

# Hata mesajı -> (kural, canlıya olası etki, önerilen düzeltme). Kurallar lib/scenario.ts validateScenario() "hata" maddeleridir.
RULES = [
 (r'hiç aşama yok|Senaryoda aşama yok', 'K01 Aşama yok', 'Oturum açılsa bile ilerletilecek aşama yoktur.', 'Akış sekmesinde en az bir aşama ekleyin.'),
 (r'Aşama anahtarı tekrarlanıyor', 'K02 Aşama anahtarı tekrarı', 'Kararlar ve koşullar yanlış aşamaya bağlanabilir.', 'Aşamalardan birine benzersiz anahtar verin.'),
 (r'aşamanın başlığı yok', 'K03 Aşama başlığı boş', 'Katılımcı ve projeksiyon ekranında başlıksız aşama görünür.', 'Aşamaya başlık yazın.'),
 (r'en az 2 seçenek gerekli', 'K04 Seçenek sayısı 2\'den az', 'Grup gerçek bir seçim yapamaz.', 'Karara en az iki seçenek ekleyin.'),
 (r'koşulsuz en az 2 seçenek', 'K05 Koşulsuz seçenek 2\'den az', 'Önceki karara göre grup tek seçenekle kalabilir.', 'En az iki seçeneği koşulsuz yapın.'),
 (r'açılma koşulu', 'K06 Geçersiz açılma koşulu', 'Koşullu seçenek hiç açılmaz.', 'Koşulu önceki bir aşamadaki mevcut bir seçeneğe bağlayın.'),
 (r'seçenek anahtarı tekrarlanıyor', 'K07 Seçenek anahtarı tekrarı', 'Karar yanlış seçeneğe eşlenebilir, puan yanlış uygulanır.', 'Seçeneklerden birine benzersiz anahtar verin.'),
 (r'gelişme etkisinde tanımsız gösterge', 'K13 Gelişme etkisinde tanımsız gösterge', 'Gelişme metninin puan etkisi kaybolur.', 'Geçerli bir gösterge anahtarı kullanın.'),
 (r'tanımsız gösterge', 'K08 Tanımsız gösterge', 'Etki hiçbir göstergeye yansımaz; ülke puanı eksik hesaplanır.', 'Puanlama sekmesindeki bir gösterge anahtarını kullanın veya etkiyi kaldırın.'),
 (r'tanımsız ölçüt', 'K09 Tanımsız ölçüt', 'Grup puanı eksik hesaplanır.', 'Puanlama sekmesindeki bir ölçüt anahtarını kullanın veya puanı kaldırın.'),
 (r'onay istenen grup belirtilmemiş', 'K10 Onaylayan grup yok', 'Onay talebi kimseye gitmez; karar süre dolana kadar bekler.', 'Onay verecek grubu seçin veya onayı kaldırın.'),
 (r'kendi kararını onaylayamaz', 'K11 Grup kendi kararını onaylıyor', 'Onay mekanizması anlamını yitirir.', 'Onaylayan olarak başka bir grup seçin.'),
 (r'ret sonrası alternatif', 'K12 Geçersiz ret sonrası yedek seçenek', 'Ret durumunda uygulanacak seçenek bulunamaz.', 'Aynı karardaki başka bir seçeneği yedek olarak seçin.'),
 (r'gelişme metni bilinmeyen aşamaya', 'K14 Gelişme metni bilinmeyen aşamaya bağlı', 'Gelişme metni hiç gösterilmez.', 'Bağlantıyı mevcut, önceki bir aşamaya kurun.'),
 (r'gelişme metni sonraki bir aşamaya', 'K15 Gelişme metni sonraki aşamaya bağlı', 'Gelişme metni hiç gösterilmez.', 'Bağlantıyı daha önceki bir aşamaya kurun.'),
 (r'gelişme metni bilinmeyen seçeneğe', 'K16 Gelişme metni bilinmeyen seçeneğe bağlı', 'Gelişme metni hiç gösterilmez.', 'Bağlantıyı mevcut bir seçeneğe kurun.'),
 (r'ağırlıklarının toplamı sıfır', 'K17 Gösterge ağırlıkları toplamı sıfır', 'Ülke istikrar puanı hesaplanamaz.', 'Göstergelere sıfırdan büyük ağırlık verin.'),
]
def classify(msg):
    for pat, k, e, o in RULES:
        if re.search(pat, msg): return k, e, o
    return 'Diğer', 'İncelenmeli', 'Kontrol sekmesindeki açıklamaya göre düzeltin.'
def herr(m): k, e, o = classify(m); return {'kural': k, 'mesaj': m, 'etki': e, 'oneri': o}

def sqlv(sc):
    lit = "'" + json.dumps(sc, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    p = subprocess.run(DB, input='select kz_validate_scenario(%s)::text;' % lit, capture_output=True, text=True)
    if p.returncode: raise SystemExit(p.stderr)
    return json.loads(p.stdout.strip())
ts = json.loads(subprocess.run(['npx','tsx','tests/sql/senaryo_dogrula_ts.ts',EXP], capture_output=True, text=True, check=True).stdout)

ACTIVE = ('ready', 'running', 'paused')
sess_by_sim = {}
for s in d['live_sessions']: sess_by_sim.setdefault(s['simulation_id'], []).append(s)
CATS = ['1 Onaylı ve hatasız', '2 Onaylı fakat kritik hatalı', '3 Taslak / onaysız', '4 Aktif oturumla ilişkili', '5 Eski veya kullanılmayan']
rows = []
for s in d['simulations']:
    errs = sqlv(s['scenario']); t = ts['sim:' + s['id']]
    ss = sess_by_sim.get(s['id'], []); approved = s['approved_at'] is not None
    active = [x for x in ss if not x['archived'] and x['status'] in ACTIVE]
    cats = []
    if approved and not errs: cats.append(CATS[0])
    if approved and errs: cats.append(CATS[1])
    if not approved: cats.append(CATS[2])
    if active: cats.append(CATS[3])
    if s['status'] == 'archived' or (ss and all(x['archived'] for x in ss)) or (not ss and not approved): cats.append(CATS[4])
    rows.append({'id': s['id'], 'ad': s['name'], 'durum': s['status'], 'onayli': approved, 'kategoriler': cats,
                 'canli_oturumlar': [{'id': x['id'], 'durum': x['status'], 'arsiv': x['archived']} for x in ss],
                 'sql_hata_sayisi': len(errs), 'ts_hata_sayisi_ham': None if t['ham'] is None else len(t['ham']),
                 'ts_hata_sayisi_norm': None if t['norm'] is None else len(t['norm']), 'hatalar': [herr(m) for m in errs]})
names = {s['id']: s['name'] for s in d['simulations']}
ses_rows = []
for x in d['live_sessions']:
    errs = sqlv(x['scenario']); t = ts['ses:' + x['id']]
    ses_rows.append({'id': x['id'], 'simulasyon_id': x['simulation_id'], 'ad': names.get(x['simulation_id'], '?'), 'durum': x['status'],
                     'arsiv': x['archived'], 'aktif': (not x['archived'] and x['status'] in ACTIVE), 'sql_hata_sayisi': len(errs),
                     'ts_hata_sayisi_ham': None if t['ham'] is None else len(t['ham']), 'hatalar': [herr(m) for m in errs]})
esit = all(r['ts_hata_sayisi_ham'] in (None, r['sql_hata_sayisi']) for r in rows + ses_rows)
ozet = {'disa_aktarim_zamani': d.get('alindi'), 'simulasyon': len(rows), 'canli_oturum': len(ses_rows),
        'kategori_sayilari': {c: sum(c in r['kategoriler'] for r in rows) for c in CATS},
        'aktif_oturum_kopyasi_hatali': sum(1 for r in ses_rows if r['aktif'] and r['sql_hata_sayisi']),
        'sql_ts_esit': esit}
print(json.dumps(ozet, ensure_ascii=False, indent=1))
for r in rows:
    print('SIM %s %-34s %-9s onaylı=%-5s SQL=%d TS=%s | %s' % (r['id'][:8], r['ad'][:34], r['durum'], r['onayli'], r['sql_hata_sayisi'], r['ts_hata_sayisi_ham'], '; '.join(r['kategoriler'])))
    for h in r['hatalar'][:5]: print('     - [%s] %s' % (h['kural'], h['mesaj'][:100]))
for r in ses_rows:
    print('OTURUM %s (%s) %-9s arşiv=%-5s SQL=%d TS=%s' % (r['id'][:8], r['ad'][:30], r['durum'], r['arsiv'], r['sql_hata_sayisi'], r['ts_hata_sayisi_ham']))
if len(sys.argv) > 3: json.dump({'ozet': ozet, 'simulasyonlar': rows, 'canli_oturumlar': ses_rows}, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
