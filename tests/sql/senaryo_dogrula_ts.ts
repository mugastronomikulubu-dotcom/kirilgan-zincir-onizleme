// Dışa aktarılan senaryoları arayüzdeki validateScenario() ile denetler (yalnızca okuma).
// kullanım: npx tsx tests/sql/senaryo_dogrula_ts.ts <canli_senaryolar.json>  -> stdout JSON
import { readFileSync } from 'fs';
import { normalizeScenario, validateScenario } from '../../lib/scenario';
const d = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const run = (sc: any) => {
  const hata = (s: any) => validateScenario(s).filter((i) => i.severity === 'hata').map((i) => i.message);
  let ham: string[] | null = null, norm: string[] | null = null;
  try { ham = hata(sc); } catch { ham = null; }
  try { norm = hata(normalizeScenario(JSON.parse(JSON.stringify(sc)))); } catch { norm = null; }
  return { ham, norm };
};
const out: any = {};
for (const s of d.simulations || []) out['sim:' + s.id] = run(s.scenario);
for (const s of d.live_sessions || []) out['ses:' + s.id] = run(s.scenario);
console.log(JSON.stringify(out));
