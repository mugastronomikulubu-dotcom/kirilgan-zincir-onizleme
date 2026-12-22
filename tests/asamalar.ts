// Aşama sayısının serbest olması ve canlı oturuma aktarım testleri.
import { readFileSync, readdirSync, statSync } from 'fs';
import { asamaAktarimi, stageLabel, stageShort, yeniAsamaYeri } from '../lib/asamalar';
import { validateScenario } from '../lib/scenario';
import type { Scenario } from '../lib/types';

function dosyalar(d: string): string[] {
  return readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? dosyalar(p) : /\.(tsx?|md)$/.test(n) ? [p] : []; });
}

export function asamaTestleri(ok: (c: any, m: string) => void, sc: Scenario) {
  const ekle = (n: number) => { const k = structuredClone(sc); for (let i = 0; i < n; i++) { const y = structuredClone(sc.stages[1]); y.key = `ek${i}`; y.title = `Ek kriz ${i + 1}`; k.stages.splice(yeniAsamaYeri(k.stages), 0, y); } return k; };
  const N = sc.stages.length;
  for (const n of [1, 2, 3, 13]) {
    const r = asamaAktarimi(sc, ekle(n), 3);
    ok(!r.engel && r.senaryo!.stages.length === N + n && r.eklenen.length === n && r.senaryo!.stages[N + n - 1].type === 'final', `aşama: ${N} aşamalı canlı oturum ${N + n} aşamaya genişler, sonuç bölümü en sonda kalır`);
    ok(!validateScenario(r.senaryo!).some((i) => i.severity === 'hata'), `aşama: ${N + n} aşamalı senaryo doğrulamadan geçer`);
  }
  const deg = ekle(1); deg.stages[1].title = 'Değişti'; deg.stages[5].title = 'Yeni başlık';
  const r = asamaAktarimi(sc, deg, 2);
  ok(r.senaryo!.stages[1].title === sc.stages[1].title, 'aşama: açılmış aşama oturumdaki hâliyle korunur');
  ok(r.senaryo!.stages[5].title === 'Yeni başlık' && r.duzenlenen.length === 1, 'aşama: açılmamış aşamadaki düzenleme aktarılır');
  const ara = structuredClone(sc); ara.stages.splice(1, 0, { ...structuredClone(sc.stages[1]), key: 'ara' });
  ok(!!asamaAktarimi(sc, ara, 3).engel, 'aşama: açılmış aşamaların arasına ekleme engellenir');
  const sil = structuredClone(sc); sil.stages.splice(2, 1);
  ok(!!asamaAktarimi(sc, sil, 3).engel, 'aşama: açılmış aşama silinemez');
  ok(!asamaAktarimi(sc, structuredClone(sc), 3).degisti, 'aşama: değişiklik yoksa aktarım önerilmez');
  const ters = JSON.parse(JSON.stringify(sc)); ters.stages = ters.stages.map((s: any) => Object.fromEntries(Object.entries(s).reverse()));
  ok(!asamaAktarimi(sc, ters, 0).degisti, 'aşama: yalnızca alan sırası farklıysa değişiklik sayılmaz');
  const sonda = structuredClone(sc); sonda.stages.push({ ...structuredClone(sc.stages[1]), key: 'sonra' });
  ok(asamaAktarimi(sc, sonda, N - 1).senaryo?.stages.length === N + 1, 'aşama: son aşama açıkken de yeni aşama eklenebilir, oturum sürer');
  ok(yeniAsamaYeri([{ type: 'intro' }, { type: 'decision' }]) === 2, 'aşama: sonuç bölümü yoksa yeni aşama en sona eklenir');

  const tur = ['intro', 'decision', 'info', ...Array(9).fill('decision'), 'final'];
  ok(stageLabel(11, 13, tur) === 'Kriz aşaması 10' && stageShort(11, tur, 13) === 'Kriz 10', 'gösterge: çok aşamalı senaryoda kriz numarası doğru, gelişme aşaması kriz sayılmaz');
  ok(tur.every((_, i) => !/\/|\d+\s*aşama/.test(stageLabel(i, 13, tur))) && !/\//.test(stageLabel(2, 9, null)), 'gösterge: hiçbir etikette toplam aşama sayısı yazmaz');

  const kok = new URL('..', import.meta.url).pathname;
  const kalip = /yedi\s+(kriz\s+)?aşama|\b[5-9]\s+(kriz\s+)?aşama(?!\s*başlığı)|\b(beş|altı|yedi|sekiz|dokuz|[5-9])\s+kriz(?![a-zçğıöşü])/iu;
  const bulunan = ['app', 'components', 'lib'].flatMap((d) => dosyalar(kok + d)).concat(['README.md', 'docs/YONETICI_KILAVUZU.md', 'tests/fixtures/derin-kurgu.json', 'tests/fixtures/konferans-kurgu.json', 'tests/fixtures/ornek-kurgu.json'].map((f) => kok + f))
    .flatMap((f) => readFileSync(f, 'utf8').split('\n').flatMap((l, i) => (kalip.test(l) ? [`${f.replace(kok, '')}:${i + 1}`] : [])));
  ok(bulunan.length === 0, `metin: arayüzde sabit aşama ya da kriz sayısı yok${bulunan.length ? ' → ' + bulunan.join(', ') : ''}`);
}
