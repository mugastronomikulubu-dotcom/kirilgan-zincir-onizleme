// JSON kurgu içe aktarma: platformun tek senaryo şemasını (lib/types.ts → Scenario) kullanır.
// Görevleri:
//  1) Metni temizleyip JSON olarak okur; sözdizimi hatasında satır/sütun bildirir.
//  2) Şema dışı ama anlamı açık yazımları şemaya çevirir (ör. "Üretici" → "uretici",
//     kararların dizi olarak verilmesi). Bilinmeyen değerleri sessizce atmaz, hata olarak bildirir.
//  3) Oynanabilir bir senaryo için zorunlu alanlar (stages, seçenekler) eksikse
//     kullanıcının ne yapması gerektiğini söyleyen açık hata mesajları üretir.
//  4) Sonucu normalizeScenario ile platformun iç yapısına dönüştürür.
import { ROLES, ROLE_LABELS, type Role, type Scenario } from './types';
import { matchRole, normalizeScenario } from './scenario';

export type ImportResult = { scenario: Scenario | null; errors: string[]; notes: string[] };

// organization (alt sektörler), leadership (lider değerlendirmesi) ve economy (kaynak ekonomisi) platformda karşılığı olan alanlardır;
// senaryo kaydedilirken lib/scenario.ts bunları işler. Önceden yanlışlıkla "yok sayıldı" uyarısı veriliyordu.
const KNOWN_TOP = new Set(['title', 'purpose', 'intro', 'roles', 'scoring', 'settings', 'stages', 'issues', 'final_notes', 'organization', 'leadership', 'economy']);
const ROLE_LIST = ROLES.map((r) => `${r} (${ROLE_LABELS[r]})`).join(', ');
const isObj = (x: any) => x && typeof x === 'object' && !Array.isArray(x);

/** Metinden JSON'u ayıklar: kod bloğu işaretlerini ve JSON dışındaki açıklama satırlarını atar. */
export function extractJsonText(input: string): string {
  let t = input.trim().replace(/^\uFEFF/, '');
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a > 0 || (b >= 0 && b < t.length - 1)) { if (a >= 0 && b > a) t = t.slice(a, b + 1); }
  return t;
}

function parseWithPosition(t: string): { value?: any; error?: string } {
  try { return { value: JSON.parse(t) }; } catch (e: any) {
    const m = String(e?.message || '').match(/position (\d+)/);
    let where = '';
    if (m) {
      const pos = Number(m[1]);
      const before = t.slice(0, pos);
      const line = before.split('\n').length, col = pos - before.lastIndexOf('\n');
      where = ` (satır ${line}, sütun ${col} civarı: “${t.slice(Math.max(0, pos - 25), pos + 25).replace(/\s+/g, ' ')}”)`;
    }
    const hint = /[“”‘’]/.test(t) ? ' Metinde akıllı tırnak (“ ”) var; JSON yalnızca düz tırnak (") kabul eder.' : '';
    return { error: `JSON sözdizimi hatalı${where}. Eksik/fazla virgül, kapanmamış parantez veya tırnak olabilir.${hint}` };
  }
}

/** Rol anahtarını şemadaki sabit anahtara çevirir ("Üretici" → "uretici"). */
function roleKey(k: any): Role | null {
  if (typeof k !== 'string') return null;
  if ((ROLES as readonly string[]).includes(k)) return k as Role;
  return matchRole(k);
}

function mapRoleObject(obj: any, where: string, errors: string[], notes: string[]): Record<string, any> {
  const out: Record<string, any> = {};
  if (!isObj(obj)) return out;
  for (const [k, v] of Object.entries(obj)) {
    const r = roleKey(k);
    if (!r) { errors.push(`${where}: “${k}” tanınan bir rol değil. Geçerli roller: ${ROLE_LIST}.`); continue; }
    if (r !== k) notes.push(`${where}: “${k}” → ${r}`);
    out[r] = v;
  }
  return out;
}

/** Kaba JSON nesnesini doğrular ve şemaya hizalar; başarılıysa normalize edilmiş senaryoyu döndürür. */
export function importScenarioObject(input: any): ImportResult {
  const errors: string[] = [], notes: string[] = [];
  if (!isObj(input)) return { scenario: null, errors: ['JSON’un en dış katmanı bir nesne ({ … }) olmalı.'], notes };

  // Senaryo bir sarmalayıcı içinde gelmişse ({"scenario": {...}}) içini kullan
  let raw: any = input;
  if (!Array.isArray(raw.stages)) {
    for (const k of ['scenario', 'senaryo', 'kurgu', 'simulation', 'simulasyon']) {
      if (isObj(raw[k]) && Array.isArray(raw[k].stages)) { raw = raw[k]; notes.push(`Senaryo “${k}” alanının içinden okundu.`); break; }
    }
  }
  raw = structuredClone(raw);

  // Zorunlu: stages
  if (raw.stages === undefined) {
    const found = Object.keys(raw);
    const summary = ['setting', 'crisis', 'stakeholders', 'objective', 'core_principles', 'simulation_type'].some((k) => k in raw);
    errors.push(
      `JSON’da “stages” (aşamalar) alanı yok. Bulunan alanlar: ${found.join(', ') || '—'}.` +
      (summary ? ' Bu JSON bir kurgu özeti (ülke, kriz, paydaşlar) gibi görünüyor; oynanabilmesi için her aşamanın başlığını, ortak metnini ve grupların karar seçeneklerini içeren bir “stages” listesi gerekir.' : '') +
      ' Çözüm: “Claude ile” bölümündeki komutu kurgunuzla birlikte kullanın ya da “Örnek JSON’u indir” ile beklenen yapıyı görün.'
    );
    return { scenario: null, errors, notes };
  }
  if (!Array.isArray(raw.stages)) return { scenario: null, errors: ['“stages” bir liste ([ … ]) olmalı.'], notes };
  if (!raw.stages.length) return { scenario: null, errors: ['“stages” listesi boş; en az bir aşama gerekli.'], notes };

  // Roller: nesne ya da liste olabilir
  if (Array.isArray(raw.roles)) {
    const o: Record<string, any> = {};
    raw.roles.forEach((x: any, i: number) => {
      const name = typeof x === 'string' ? x : x?.key || x?.role || x?.name;
      const r = roleKey(name);
      if (!r) { errors.push(`roles[${i}]: “${name}” tanınan bir rol değil. Geçerli roller: ${ROLE_LIST}.`); return; }
      o[r] = typeof x === 'string' ? { name: x } : { name: x.name || ROLE_LABELS[r], responsibilities: x.responsibilities || '' };
    });
    raw.roles = o;
  } else if (raw.roles !== undefined) raw.roles = mapRoleObject(raw.roles, 'roles', errors, notes);

  const unknownTop = Object.keys(raw).filter((k) => !KNOWN_TOP.has(k));
  if (unknownTop.length) notes.push(`Platformda karşılığı olmayan alanlar yok sayıldı: ${unknownTop.join(', ')}.`);

  raw.stages.forEach((s: any, i: number) => {
    const where = `${i + 1}. aşama${s?.title ? ` (“${s.title}”)` : ''}`;
    if (!isObj(s)) { errors.push(`${where}: aşama bir nesne olmalı.`); return; }
    if (!s.title || !String(s.title).trim()) errors.push(`${where}: “title” (aşama başlığı) eksik.`);
    if (s.type !== undefined && !['intro', 'decision', 'info', 'final'].includes(s.type)) errors.push(`${where}: “type” değeri “${s.type}” geçersiz. Kullanılabilecekler: decision, info, intro, final.`);
    if (s.private_info !== undefined) s.private_info = mapRoleObject(s.private_info, `${where} / private_info`, errors, notes);

    // Kararlar: {rol: {...}} ya da [{role, prompt, options}]
    if (Array.isArray(s.decisions)) {
      const o: Record<string, any> = {};
      s.decisions.forEach((d: any, j: number) => {
        const r = roleKey(d?.role);
        if (!r) { errors.push(`${where} / decisions[${j}]: “role” alanı eksik veya tanınmıyor (“${d?.role ?? ''}”). Geçerli roller: ${ROLE_LIST}.`); return; }
        if (o[r]) { errors.push(`${where}: ${ROLE_LABELS[r]} için birden fazla karar tanımlanmış.`); return; }
        const { role, ...rest } = d; o[r] = rest;
      });
      s.decisions = o;
    } else if (s.decisions !== undefined && !isObj(s.decisions)) errors.push(`${where}: “decisions” bir nesne olmalı ({"uretici": {...}}).`);
    else if (s.decisions) s.decisions = mapRoleObject(s.decisions, `${where} / decisions`, errors, notes);

    for (const [r, d] of Object.entries<any>(s.decisions || {})) {
      const dw = `${where} / ${ROLE_LABELS[r as Role]}`;
      if (!isObj(d) || !Array.isArray(d.options)) { errors.push(`${dw}: “options” (seçenek listesi) eksik.`); continue; }
      if (d.options.length < 2) errors.push(`${dw}: en az 2 seçenek gerekli (bulunan ${d.options.length}).`);
      d.options.forEach((op: any, k: number) => {
        if (!isObj(op) || !op.title) errors.push(`${dw}: ${k + 1}. seçeneğin “title” alanı eksik.`);
        for (const f of ['country_effects', 'group_scores']) if (op?.[f] !== undefined && !isObj(op[f])) errors.push(`${dw} / ${k + 1}. seçenek: “${f}” bir nesne olmalı ({"arz": 2}).`);
        const ap = op?.approval;
        if (ap) {
          if (!Array.isArray(ap.required_roles) || !ap.required_roles.length) errors.push(`${dw} / ${k + 1}. seçenek: “approval.required_roles” listesi eksik.`);
          else ap.required_roles = ap.required_roles.map((x: any) => { const rr = roleKey(x); if (!rr) errors.push(`${dw} / ${k + 1}. seçenek: onay istenen rol “${x}” tanınmıyor.`); return rr || x; });
        }
      });
    }
    if (Array.isArray(s.conditional_texts)) s.conditional_texts.forEach((c: any, k: number) => {
      if (c?.when?.role) c.when.role = roleKey(c.when.role) || c.when.role;
      if (c?.audience !== undefined) {
        if (!Array.isArray(c.audience)) errors.push(`${where} / ${k + 1}. gelişme: “audience” bir rol listesi olmalı.`);
        else c.audience = c.audience.map((x: any) => { const rr = roleKey(x); if (!rr) errors.push(`${where} / ${k + 1}. gelişme: “${x}” tanınan bir rol değil.`); return rr || x; });
      }
      if (c?.effects !== undefined && !isObj(c.effects)) errors.push(`${where} / ${k + 1}. gelişme: “effects” bir nesne olmalı ({"arz": -2}).`);
    });
    for (const d of Object.values<any>(s.decisions || {})) for (const op of (isObj(d) && Array.isArray(d.options) ? d.options : []))
      if (op?.available_when?.role) op.available_when.role = roleKey(op.available_when.role) || op.available_when.role;
  });

  if (errors.length) return { scenario: null, errors, notes };
  const scenario = normalizeScenario(raw);
  const opts = (x: any) => Object.values<any>(x.decisions || {}).reduce((a, d) => a + d.options.length, 0);
  const inOpts = raw.stages.reduce((a: number, s: any) => a + opts(s), 0);
  const outOpts = scenario.stages.reduce((a, s) => a + opts(s), 0);
  if (scenario.stages.length !== raw.stages.length || inOpts !== outOpts)
    return { scenario: null, errors: [`İçe aktarma sırasında veri kaybı tespit edildi (aşama ${raw.stages.length}→${scenario.stages.length}, seçenek ${inOpts}→${outOpts}). Lütfen JSON’u kontrol edin.`], notes };
  return { scenario, errors, notes };
}

/** Yapıştırılan metni okuyup içe aktarır. */
export function importScenarioJson(text: string): ImportResult {
  if (!text.trim()) return { scenario: null, errors: ['JSON alanı boş.'], notes: [] };
  const p = parseWithPosition(extractJsonText(text));
  if (p.error) return { scenario: null, errors: [p.error], notes: [] };
  return importScenarioObject(p.value);
}
