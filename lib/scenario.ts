import { ROLES, ROLE_LABELS, type Role, type Scenario, type Stage, type Option, type Issue, type NumMap } from './types';
import { emptyScenario } from './defaults';

const trLower = (s: string) => s.toLocaleLowerCase('tr-TR').trim();
const fold = (s: string) =>
  trLower(s).replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/î/g, 'i');

export function matchRole(name: string): Role | null {
  const f = fold(name).replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!f) return null;
  if (f.startsWith('uretici') || f.includes('ciftci') || f === 'uretim') return 'uretici';
  if (f.startsWith('tedarik')) return 'tedarikci';
  if (f.includes('isletme') || f.includes('gida sanayi') || f.includes('sanayici')) return 'isletme';
  if (f.startsWith('kamu') || f.includes('devlet') || f.includes('bakanlik') || f.includes('hukumet')) return 'kamu';
  if (f.startsWith('tuketici')) return 'tuketici';
  return null;
}

function parseNumMap(text: string, known: { key: string; label: string }[], issues: Issue[], ctx: string): NumMap {
  const out: NumMap = {};
  for (const part of text.split(/[,;]/)) {
    const m = part.trim().match(/^(.+?)\s*([+-−]?\s*\d+(?:[.,]\d+)?)$/);
    if (!m) { if (part.trim()) issues.push({ severity: 'uyari', message: `${ctx}: "${part.trim()}" okunamadı`, suggestion: 'Biçim: anahtar +3' }); continue; }
    const name = fold(m[1]).replace(/[^a-z0-9_ ]/g, '').trim();
    const val = Number(m[2].replace('−', '-').replace(/\s/g, '').replace(',', '.'));
    const hit = known.find((k) => fold(k.key) === name || fold(k.label) === name || fold(k.label).startsWith(name) || name.startsWith(fold(k.key)));
    if (!hit) { issues.push({ severity: 'hata', message: `${ctx}: "${m[1].trim()}" tanımlı bir gösterge/ölçüt değil`, suggestion: 'Puanlama sekmesindeki anahtarlardan birini kullanın' }); continue; }
    out[hit.key] = (out[hit.key] || 0) + val;
  }
  return out;
}

type Field = keyof Option | 'ulke' | 'puan' | 'onay' | 'onay_metni' | 'ret' | 'onay_suresi' | 'onaylayan_puan';
const OPTION_FIELDS: [RegExp, Field][] = [
  [/^açıklama\s*:/i, 'description'],
  [/^kısa vade(li)?( sonuç)?\s*:/i, 'short_term'],
  [/^uzun vade(li)?( sonuç)?\s*:/i, 'long_term'],
  [/^diğer gruplara etki(si)?\s*:/i, 'effects_on_others'],
  [/^(ülke )?istikrar(a etkisi)?\s*:/i, 'stability_note'],
  [/^ülke\s*:/i, 'ulke'],
  [/^puan\s*:/i, 'puan'],
  [/^onay metni\s*:/i, 'onay_metni'],
  [/^onay süresi\s*:/i, 'onay_suresi'],
  [/^onaylayan puan\s*:/i, 'onaylayan_puan'],
  [/^onay\s*:/i, 'onay'],
  [/^ret\s*:/i, 'ret'],
  [/^yaklaşım\s*:/i, 'approach'],
];

export function parseStructured(text: string): { scenario: Scenario; structured: boolean } {
  const sc = emptyScenario();
  const issues: Issue[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let stage: Stage | null = null;
  let role: Role | null = null;
  let opt: Option | null = null;
  let lastField: { obj: any; key: string } | null = null;
  let inRoles = false;
  let pendingCond: { role: Role; idx: number; text: string; fromStage: string }[] = [];
  let inDev = false;
  let structured = false;
  const rejectRefs: { opt: Option; stage: Stage; role: Role; ref: string }[] = [];

  const pushStage = (title: string, type: Stage['type']) => {
    stage = { key: `s${sc.stages.length + 1}`, title, type, public_text: '', private_info: {}, decisions: {}, conditional_texts: [] };
    for (const c of pendingCond) {
      const prev = sc.stages.find((s) => s.key === c.fromStage);
      const o = prev?.decisions?.[c.role]?.options[c.idx - 1];
      if (o) stage.conditional_texts!.push({ when: { stage_key: c.fromStage, role: c.role, option_key: o.key }, text: c.text });
      else issues.push({ severity: 'hata', message: `Gelişme: ${ROLE_LABELS[c.role]} için ${c.idx}. seçenek bulunamadı`, stage_key: c.fromStage });
    }
    pendingCond = [];
    sc.stages.push(stage);
    role = null; opt = null; inRoles = false; inDev = false; lastField = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { lastField = null; continue; }
    let m: RegExpMatchArray | null;

    if ((m = line.match(/^#\s*SİMÜLASYON\s*:?\s*(.*)$/i))) { sc.title = m[1].trim(); structured = true; continue; }
    if ((m = line.match(/^AMAÇ\s*:\s*(.*)$/i)) && !stage) { sc.purpose = m[1]; lastField = { obj: sc, key: 'purpose' }; continue; }
    if ((m = line.match(/^GİRİŞ\s*:\s*(.*)$/i)) && !stage) { sc.intro = m[1]; lastField = { obj: sc, key: 'intro' }; continue; }
    if (/^##\s*ROLLER/i.test(line)) { inRoles = true; structured = true; continue; }
    if ((m = line.match(/^##\s*AŞAMA\s*\d*\s*:?\s*(.*)$/i))) { pushStage(m[1].trim() || `Aşama ${sc.stages.length + 1}`, 'decision'); structured = true; continue; }
    if ((m = line.match(/^##\s*(FİNAL|SON)\b\s*:?\s*(.*)$/i))) { pushStage(m[2].trim() || 'Final değerlendirmesi', 'final'); continue; }
    if (inRoles && (m = line.match(/^[-*•]\s*([^:]+):\s*(.*)$/))) {
      const r = matchRole(m[1]);
      if (r) sc.roles[r] = { name: m[1].trim(), responsibilities: m[2].trim() };
      else issues.push({ severity: 'uyari', message: `Rol tanınmadı: "${m[1].trim()}"`, suggestion: 'Roller: Üretici, Tedarikçi, Gıda İşletmesi, Kamu, Tüketici' });
      continue;
    }
    if (!stage) { if (lastField) lastField.obj[lastField.key] += '\n' + line; continue; }
    const st: Stage = stage;

    if ((m = line.match(/^SÜRE\s*:\s*(\d+)/i))) { st.duration_sec = Number(m[1]) * 60; continue; }
    if ((m = line.match(/^(KRİZ|AÇIKLAMA|METİN)\s*:\s*(.*)$/i)) && !opt) { st.public_text = (st.public_text ? st.public_text + '\n' : '') + m[2]; lastField = { obj: st, key: 'public_text' }; continue; }
    if ((m = line.match(/^GİZLİ\s+([^:]+):\s*(.*)$/i))) {
      const r = matchRole(m[1]);
      if (r) { st.private_info![r] = m[2]; lastField = { obj: st.private_info, key: r }; }
      else issues.push({ severity: 'uyari', message: `Gizli bilgi rolü tanınmadı: ${m[1]}`, stage_key: st.key });
      continue;
    }
    if ((m = line.match(/^###\s*KARAR\s+(.+)$/i))) {
      const r = matchRole(m[1]);
      inDev = false; opt = null;
      if (!r) { issues.push({ severity: 'hata', message: `Karar rolü tanınmadı: ${m[1]}`, stage_key: st.key }); role = null; continue; }
      role = r; st.decisions![r] = { prompt: '', options: [] };
      continue;
    }
    if (/^###\s*GELİŞME/i.test(line)) { inDev = true; role = null; opt = null; continue; }
    if (inDev && (m = line.match(/^EĞER\s+(.+?)\s+(\d+)\.?\s*(?:SEÇENEĞİ\s*)?SEÇTİYSE[^:]*:\s*(.*)$/i))) {
      const r = matchRole(m[1]);
      if (r) pendingCond.push({ role: r, idx: Number(m[2]), text: m[3], fromStage: st.key });
      continue;
    }
    if (role && (m = line.match(/^SORU\s*:\s*(.*)$/i))) { st.decisions![role]!.prompt = m[1]; lastField = { obj: st.decisions![role], key: 'prompt' }; continue; }
    if (role && (m = line.match(/^[-*•]?\s*SEÇENEK\s*\d*\s*:\s*(.*)$/i))) {
      const list = st.decisions![role]!.options;
      opt = { key: `${st.key}_${role}_${list.length + 1}`, title: m[1].trim(), description: '', country_effects: {}, group_scores: {}, approval: null };
      list.push(opt);
      lastField = null;
      continue;
    }
    if (opt && role) {
      const o: Option = opt;
      const ctx = `${st.title} / ${ROLE_LABELS[role]} / ${o.title}`;
      if (/^VARSAYILAN\b/i.test(line)) { o.default = true; continue; }
      const hit = OPTION_FIELDS.find(([re]) => re.test(line));
      if (hit) {
        const val = line.replace(hit[0], '').trim();
        const f = hit[1];
        if (f === 'ulke') o.country_effects = parseNumMap(val, sc.scoring.indicators, issues, ctx);
        else if (f === 'puan') o.group_scores = parseNumMap(val, sc.scoring.criteria, issues, ctx);
        else if (f === 'onay') {
          const roles = val.split(/,|\s+ve\s+|\s*&\s*/i).map((x) => matchRole(x)).filter(Boolean) as Role[];
          if (!roles.length) issues.push({ severity: 'hata', message: `${ctx}: onay verecek grup tanınmadı ("${val}")` });
          o.approval = { ...(o.approval || {}), required_roles: Array.from(new Set(roles)), on_reject: o.approval?.on_reject || { type: 'no_effect' } };
        } else if (f === 'onay_metni') { o.approval = { required_roles: [], ...(o.approval || {}), request_text: val }; }
        else if (f === 'onay_suresi') { o.approval = { required_roles: [], ...(o.approval || {}), duration_sec: Number(val.replace(/\D/g, '')) * 60 }; }
        else if (f === 'onaylayan_puan') { o.approval = { required_roles: [], ...(o.approval || {}), approver_scores: { approve: parseNumMap(val, sc.scoring.criteria, issues, ctx) } }; }
        else if (f === 'ret') {
          const v = fold(val);
          o.approval = { required_roles: [], ...(o.approval || {}) };
          if (v.startsWith('yeniden')) o.approval.on_reject = { type: 'revote' };
          else if (v.startsWith('alternatif')) { o.approval.on_reject = { type: 'fallback' }; rejectRefs.push({ opt: o, stage: st, role, ref: v.replace(/\D/g, '') }); }
          else o.approval.on_reject = { type: 'no_effect', note: val };
        } else { (o as any)[f] = val; lastField = { obj: o, key: f as string }; }
        continue;
      }
      if (lastField) { lastField.obj[lastField.key] += ' ' + line; continue; }
      o.description = (o.description ? o.description + ' ' : '') + line;
      continue;
    }
    if (lastField) { lastField.obj[lastField.key] += '\n' + line; continue; }
    st.public_text = (st.public_text ? st.public_text + '\n' : '') + line;
  }
  for (const r of rejectRefs) {
    const target = r.stage.decisions?.[r.role]?.options[Number(r.ref) - 1];
    if (target) r.opt.approval!.on_reject!.option_key = target.key;
    else issues.push({ severity: 'hata', message: `${r.stage.title}: ret durumunda uygulanacak alternatif seçenek (${r.ref}) bulunamadı`, stage_key: r.stage.key });
  }
  if (pendingCond.length) issues.push({ severity: 'uyari', message: 'Son aşamadan sonra gösterilecek gelişmeler için aşama yok', suggestion: 'Bir sonraki aşama ekleyin' });
  sc.issues = issues;
  return { scenario: sc, structured: structured && sc.stages.length > 0 };
}

export function parseUnstructured(text: string): Scenario {
  const sc = emptyScenario();
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim());
  const isHead = (l: string) =>
    /^(\d+[.)]\s*)?(aşama|bölüm|kriz|gelişme|senaryo|olay|faz|adım)\b/i.test(l) ||
    (/^#{1,4}\s+/.test(l)) ||
    (l.length > 3 && l.length < 80 && l === l.toLocaleUpperCase('tr-TR') && /[A-ZÇĞİÖŞÜ]/.test(l));
  let cur: Stage | null = null;
  const intro: string[] = [];
  for (const l of lines) {
    if (!l) continue;
    if (isHead(l)) {
      cur = { key: `s${sc.stages.length + 1}`, title: l.replace(/^#+\s*/, ''), type: 'decision', public_text: '', private_info: {}, decisions: {}, conditional_texts: [] };
      sc.stages.push(cur);
      continue;
    }
    if (!cur) { intro.push(l); continue; }
    cur.public_text = (cur.public_text ? cur.public_text + '\n' : '') + l;
    for (const r of ROLES) {
      const re = new RegExp(`\\b${ROLE_LABELS[r]}`, 'i');
      if (re.test(l)) cur.admin_notes = (cur.admin_notes ? cur.admin_notes + '\n' : '') + `[${ROLE_LABELS[r]}] ${l}`;
    }
  }
  sc.intro = intro.join('\n').slice(0, 4000);
  if (!sc.stages.length && text.trim()) {
    sc.stages.push({ key: 's1', title: 'Aşama 1', type: 'decision', public_text: text.slice(0, 4000), private_info: {}, decisions: {}, conditional_texts: [] });
  }
  sc.issues = [
    { severity: 'uyari', message: 'Belge şablon biçiminde değil; yalnızca aşama iskeleti çıkarıldı.', suggestion: 'Karar seçeneklerini düzenleyicide ekleyin, ya da "Claude ile JSON" veya şablon yöntemini kullanın.' },
  ];
  return sc;
}

const numMap = (x: any): NumMap => {
  const o: NumMap = {};
  if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { const n = Number(v); if (Number.isFinite(n) && n !== 0) o[k] = n; }
  return o;
};

const cond = (c: any) => (c && typeof c === 'object' && c.stage_key && c.role && c.option_key)
  ? { stage_key: String(c.stage_key), role: c.role, option_key: String(c.option_key) } : null;

export function normalizeScenario(raw: any): Scenario {
  const base = emptyScenario();
  const sc: Scenario = {
    ...base,
    title: String(raw?.title || ''),
    purpose: raw?.purpose ? String(raw.purpose) : '',
    intro: String(raw?.intro || ''),
    roles: { ...base.roles },
    scoring: {
      indicators: Array.isArray(raw?.scoring?.indicators) && raw.scoring.indicators.length ? raw.scoring.indicators.map((i: any) => ({ key: String(i.key), label: String(i.label || i.key), initial: Number(i.initial ?? 70), weight: Number(i.weight ?? 1) })) : base.scoring.indicators,
      criteria: Array.isArray(raw?.scoring?.criteria) && raw.scoring.criteria.length ? raw.scoring.criteria.map((c: any) => ({ key: String(c.key), label: String(c.label || c.key), weight: Number(c.weight ?? 1) })) : base.scoring.criteria,
    },
    settings: { ...base.settings, ...(raw?.settings || {}) },
    stages: [],
    issues: Array.isArray(raw?.issues) ? raw.issues.map((i: any) => ({ severity: ['hata', 'uyari', 'oneri'].includes(i.severity) ? i.severity : 'uyari', message: String(i.message || ''), suggestion: i.suggestion ? String(i.suggestion) : undefined, stage_key: i.stage_key, resolved: !!i.resolved })) : [],
    final_notes: raw?.final_notes,
  };
  for (const r of ROLES) if (raw?.roles?.[r]) sc.roles[r] = { name: String(raw.roles[r].name || ROLE_LABELS[r]), responsibilities: String(raw.roles[r].responsibilities || '') };
  const stages: any[] = Array.isArray(raw?.stages) ? raw.stages : [];
  const usedKeys = new Set<string>();
  stages.forEach((s, i) => {
    let key = String(s.key || `s${i + 1}`);
    while (usedKeys.has(key)) key = key + '_' + i;
    usedKeys.add(key);
    const st: Stage = {
      key, title: String(s.title || `Aşama ${i + 1}`),
      type: ['intro', 'decision', 'info', 'final'].includes(s.type) ? s.type : 'decision',
      public_text: String(s.public_text || ''),
      private_info: {}, decisions: {},
      duration_sec: s.duration_sec ? Number(s.duration_sec) : undefined,
      conditional_texts: Array.isArray(s.conditional_texts) ? s.conditional_texts.filter((c: any) => c?.when && c.text).map((c: any) => {
        const ct: any = { when: { stage_key: String(c.when.stage_key || ''), role: c.when.role, option_key: String(c.when.option_key || '') }, text: String(c.text) };
        const aud = Array.isArray(c.audience) ? c.audience.filter((x: any) => (ROLES as readonly string[]).includes(x)) : [];
        if (aud.length) ct.audience = aud;
        const eff = numMap(c.effects); if (Object.keys(eff).length) ct.effects = eff;
        return ct;
      }) : [],
      admin_notes: s.admin_notes ? String(s.admin_notes) : undefined,
    };
    for (const r of ROLES) {
      if (s.private_info?.[r]) st.private_info![r] = String(s.private_info[r]);
      const d = s.decisions?.[r];
      if (d && Array.isArray(d.options)) {
        st.decisions![r] = {
          prompt: String(d.prompt || ''),
          options: d.options.map((o: any, j: number) => ({
            key: String(o.key || `${key}_${r}_${j + 1}`), title: String(o.title || `Seçenek ${j + 1}`),
            description: o.description || '', short_term: o.short_term || '', long_term: o.long_term || '',
            effects_on_others: o.effects_on_others || '', stability_note: o.stability_note || '', scoring_note: o.scoring_note || '',
            rationale: o.rationale || '', implementation: o.implementation || '', advantages: o.advantages || '',
            risks: o.risks || '', requirements: o.requirements || '',
            approach: o.approach || '', default: !!o.default,
            available_when: cond(o.available_when),
            country_effects: numMap(o.country_effects), group_scores: numMap(o.group_scores),
            approval: o.approval && Array.isArray(o.approval.required_roles)
              ? {
                  required_roles: o.approval.required_roles.filter((x: any) => (ROLES as readonly string[]).includes(x) && x !== r),
                  request_text: o.approval.request_text || '',
                  duration_sec: o.approval.duration_sec ? Number(o.approval.duration_sec) : undefined,
                  on_reject: o.approval.on_reject && ['fallback', 'revote', 'no_effect'].includes(o.approval.on_reject.type)
                    ? { ...o.approval.on_reject, country_effects: numMap(o.approval.on_reject.country_effects), group_scores: numMap(o.approval.on_reject.group_scores) }
                    : { type: 'no_effect' },
                  approver_scores: o.approval.approver_scores ? { approve: numMap(o.approval.approver_scores.approve), reject: numMap(o.approval.approver_scores.reject) } : undefined,
                }
              : null,
          })),
        };
      }
    }
    sc.stages.push(st);
  });
  return sc;
}

export function validateScenario(sc: Scenario): Issue[] {
  const out: Issue[] = [];
  const ind = new Set(sc.scoring.indicators.map((i) => i.key));
  const crit = new Set(sc.scoring.criteria.map((c) => c.key));
  if (!sc.stages.length) out.push({ severity: 'hata', message: 'Senaryoda hiç aşama yok' });
  if (!sc.intro?.trim()) out.push({ severity: 'oneri', message: 'Başlangıç ekranı için giriş metni yok' });
  const stageKeys = new Set<string>();
  const decidingRoles = new Set<string>();
  sc.stages.forEach((st, si) => {
    if (stageKeys.has(st.key)) out.push({ severity: 'hata', message: `Aşama anahtarı tekrarlanıyor: ${st.key}`, stage_key: st.key });
    stageKeys.add(st.key);
    if (!st.title?.trim()) out.push({ severity: 'hata', message: `${si + 1}. aşamanın başlığı yok`, stage_key: st.key });
    if (!st.public_text?.trim()) out.push({ severity: 'uyari', message: `"${st.title}" için kriz açıklaması yok`, stage_key: st.key, suggestion: 'Tüm katılımcıların göreceği ortak metni ekleyin' });
    const decs = Object.entries(st.decisions || {});
    if (st.type !== 'final' && st.type !== 'info' && st.type !== 'intro' && !decs.length)
      out.push({ severity: 'uyari', message: `"${st.title}" aşamasında karar veren grup yok`, stage_key: st.key, suggestion: 'Karar ekleyin ya da aşama türünü "Bilgi" yapın' });
    for (const [r, d] of decs) {
      if (!d) continue;
      decidingRoles.add(r);
      const ctx = `${st.title} / ${ROLE_LABELS[r as Role] || r}`;
      if (d.options.length < 2) out.push({ severity: 'hata', message: `${ctx}: en az 2 seçenek gerekli`, stage_key: st.key, role: r });
      else {
        const base = d.options.filter(o => !o.available_when).length;
        if (base < 3) out.push({ severity: 'oneri', message: `${ctx}: ${base} koşulsuz seçenek var (önerilen en az 3)`, stage_key: st.key, role: r });
      }
      if (!d.prompt?.trim()) out.push({ severity: 'oneri', message: `${ctx}: karar sorusu yok`, stage_key: st.key, role: r });
      const okeys = new Set<string>();
      const always = d.options.filter((o) => !o.available_when);
      if (d.options.length >= 2 && always.length < 2) out.push({ severity: 'hata', message: `${ctx}: koşulsuz en az 2 seçenek olmalı (koşullu seçenekler yalnızca önceki karara göre açılır)`, stage_key: st.key, role: r });
      for (const o of d.options) {
        if (o.available_when) {
          const w = o.available_when; const ref = sc.stages.findIndex((x) => x.key === w.stage_key);
          if (ref < 0 || ref >= si || !sc.stages[ref].decisions?.[w.role]?.options.some((x) => x.key === w.option_key))
            out.push({ severity: 'hata', message: `${ctx} / "${o.title}": açılma koşulu önceki bir aşamadaki geçerli bir seçeneğe bağlı değil`, stage_key: st.key, role: r });
          if (o.default) out.push({ severity: 'uyari', message: `${ctx} / "${o.title}": koşullu seçenek varsayılan olarak işaretlenmiş`, stage_key: st.key, role: r });
        }
        const octx = `${ctx} / "${o.title}"`;
        if (okeys.has(o.key)) out.push({ severity: 'hata', message: `${octx}: seçenek anahtarı tekrarlanıyor`, stage_key: st.key });
        okeys.add(o.key);
        if (!o.description?.trim()) out.push({ severity: 'oneri', message: `${octx}: açıklama yok`, stage_key: st.key, role: r });
        if (!o.short_term?.trim() && !o.long_term?.trim()) out.push({ severity: 'oneri', message: `${octx}: kısa/uzun vadeli sonuç tanımlanmamış`, stage_key: st.key, role: r });
        const ce = Object.keys(o.country_effects || {}), gs = Object.keys(o.group_scores || {});
        if (!ce.length && !gs.length) out.push({ severity: 'uyari', message: `${octx}: puanlama belirsiz (hiç etki tanımlı değil)`, stage_key: st.key, role: r, suggestion: 'Puan etkilerini girin' });
        for (const k of ce) if (!ind.has(k)) out.push({ severity: 'hata', message: `${octx}: tanımsız gösterge "${k}"`, stage_key: st.key });
        for (const k of gs) if (!crit.has(k)) out.push({ severity: 'hata', message: `${octx}: tanımsız ölçüt "${k}"`, stage_key: st.key });
        if (o.approval) {
          if (!o.approval.required_roles?.length) out.push({ severity: 'hata', message: `${octx}: onay istenen grup belirtilmemiş`, stage_key: st.key });
          if (o.approval.required_roles?.includes(r as Role)) out.push({ severity: 'hata', message: `${octx}: grup kendi kararını onaylayamaz`, stage_key: st.key });
          const rej = o.approval.on_reject;
          if (!rej) out.push({ severity: 'uyari', message: `${octx}: ret durumunda ne olacağı tanımlı değil`, stage_key: st.key });
          else if (rej.type === 'fallback' && !d.options.some((x) => x.key === rej.option_key && x.key !== o.key))
            out.push({ severity: 'hata', message: `${octx}: ret sonrası alternatif seçenek geçersiz`, stage_key: st.key });
        }
      }
    }
    for (const c of st.conditional_texts || []) {
      for (const k of Object.keys(c.effects || {})) if (!ind.has(k)) out.push({ severity: 'hata', message: `"${st.title}": gelişme etkisinde tanımsız gösterge "${k}"`, stage_key: st.key });
      const ref = sc.stages.findIndex((x) => x.key === c.when.stage_key);
      if (ref < 0) out.push({ severity: 'hata', message: `"${st.title}": gelişme metni bilinmeyen aşamaya bağlı`, stage_key: st.key });
      else if (ref >= si) out.push({ severity: 'hata', message: `"${st.title}": gelişme metni sonraki bir aşamaya bağlı (bağlantı hatası)`, stage_key: st.key });
      else if (!sc.stages[ref].decisions?.[c.when.role]?.options.some((o) => o.key === c.when.option_key))
        out.push({ severity: 'hata', message: `"${st.title}": gelişme metni bilinmeyen seçeneğe bağlı`, stage_key: st.key });
    }
  });
  for (const r of ROLES) if (sc.stages.length && !decidingRoles.has(r)) out.push({ severity: 'uyari', message: `${ROLE_LABELS[r]} grubunun hiçbir aşamada karar ekranı yok`, role: r });
  const wsum = sc.scoring.indicators.reduce((a, b) => a + (b.weight || 0), 0);
  if (wsum <= 0) out.push({ severity: 'hata', message: 'Gösterge ağırlıklarının toplamı sıfır' });
  return out;
}

export function newOption(stageKey: string, role: string, n: number): Option {
  return { key: `${stageKey}_${role}_${n}_${Math.random().toString(36).slice(2, 6)}`, title: 'Yeni seçenek', description: '', country_effects: {}, group_scores: {}, approval: null };
}
