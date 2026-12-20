# Canlıdan SALT OKUNUR alınan dışa aktarımı (supabase/araclar/01_canli_senaryo_disa_aktarim.sql) yerelde denetler.
# Canlıya bağlanmaz. Yerel veritabanında 007 kurulu olmalı (tests/sql/veritabani_kur.sh kz_kontrol).
# kullanım: python3 tests/sql/canli_senaryo_kontrol.py <canli_senaryolar.json> <yerel_veritabani> [rapor.json]
import json, subprocess, sys
EXP, DBN = sys.argv[1], sys.argv[2]
d = json.load(open(EXP))
DB = ['psql','-h','/tmp','-p','5433','-U','postgres','-d',DBN,'-At','-q','-v','ON_ERROR_STOP=1']
def sqlv(sc):
    lit = "'" + json.dumps(sc, ensure_ascii=False).replace("'", "''") + "'::jsonb"
    p = subprocess.run(DB, input='select kz_validate_scenario(%s)::text;' % lit, capture_output=True, text=True)
    if p.returncode: raise SystemExit(p.stderr)
    return json.loads(p.stdout.strip())
ts = json.loads(subprocess.run(['npx','tsx','tests/sql/senaryo_dogrula_ts.ts',EXP], capture_output=True, text=True, check=True).stdout)
rows = []
def chk(kind, key, name, status, approved, sc):
    s = sqlv(sc); t = ts[key]
    rows.append({'tur': kind, 'id': key.split(':')[1], 'ad': name, 'durum': status, 'onayli': approved,
                 'sql_hata': len(s), 'ts_hata_ham': None if t['ham'] is None else len(t['ham']),
                 'ts_hata_norm': None if t['norm'] is None else len(t['norm']), 'ilk_hatalar': s[:3]})
for s in d['simulations']:
    chk('simulasyon', 'sim:' + s['id'], s['name'], s['status'], s['approved_at'] is not None, s['scenario'])
names = {s['id']: s['name'] for s in d['simulations']}
for s in d['live_sessions']:
    chk('canli_oturum', 'ses:' + s['id'], names.get(s['simulation_id'], '?'), s['status'] + (' arşiv' if s['archived'] else ''), None, s['scenario'])
print('Dışa aktarım zamanı:', d.get('alindi'))
for r in rows:
    print('%-12s %-8s %-45s %-16s onayli=%-5s SQL=%d TS(ham)=%s TS(norm)=%s %s' % (r['tur'], r['id'][:8], r['ad'][:45], r['durum'], r['onayli'], r['sql_hata'], r['ts_hata_ham'], r['ts_hata_norm'], ('| ' + r['ilk_hatalar'][0]) if r['ilk_hatalar'] else ''))
krit = [r for r in rows if r['tur'] == 'simulasyon' and r['onayli'] and r['sql_hata'] > 0]
print('\nKritik hatalı ONAYLI simülasyon sayısı: %d' % len(krit))
esit = all(r['ts_hata_ham'] in (None, r['sql_hata']) for r in rows)
print('SQL ve arayüz doğrulayıcısı aynı sayıyı buldu: %s' % ('evet' if esit else 'HAYIR'))
if len(sys.argv) > 3: json.dump(rows, open(sys.argv[3], 'w'), ensure_ascii=False, indent=1)
