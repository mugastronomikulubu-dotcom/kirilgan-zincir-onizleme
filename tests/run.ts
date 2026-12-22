// Ayrıştırıcı ve doğrulayıcı testleri: npm test
import { parseStructured, validateScenario, normalizeScenario, parseUnstructured } from '../lib/scenario';
import { TEMPLATE_TEXT, CLAUDE_PROMPT } from '../lib/defaults';
import { importScenarioJson, importScenarioObject } from '../lib/scenarioImport';
import { readFileSync } from 'fs';
import { ekonomiTestleri } from './ekonomi';
import { orgRaporTestleri } from './orgRapor';
import { asamaTestleri } from './asamalar';

let fail = 0;
const ok = (c: any, m: string) => { if (c) console.log('✓', m); else { console.log('✗', m); fail++; } };

const { scenario: sc, structured } = parseStructured(TEMPLATE_TEXT);
ok(structured, 'şablon yapılandırılmış olarak tanındı');
ok(sc.title?.includes('Kuraklık'), 'başlık okundu');
ok(sc.stages.length === 3, `3 aşama (bulunan ${sc.stages.length})`);
const s1 = sc.stages[0];
ok(s1.duration_sec === 300, 'süre 5 dk');
ok(s1.private_info?.kamu?.includes('Stratejik'), 'kamu gizli bilgisi');
ok(s1.decisions?.uretici?.options.length === 3, 'üreticinin 3 seçeneği');
ok(s1.decisions?.kamu?.options.length === 3, 'kamunun 3 seçeneği');
const o2 = s1.decisions!.uretici!.options[1];
ok(o2.approval?.required_roles?.[0] === 'kamu', 'onay kamudan isteniyor');
ok(o2.approval?.on_reject?.type === 'fallback' && o2.approval.on_reject.option_key === s1.decisions!.uretici!.options[2].key, 'ret → alternatif 3');
ok(o2.country_effects?.arz === 4 && o2.country_effects?.ekonomi === -1, 'ülke etkileri sayısal');
ok(o2.group_scores?.isbirligi === 3, 'grup puanı');
ok(s1.decisions!.uretici!.options[2].default === true, 'varsayılan seçenek');
ok(sc.stages[1].conditional_texts?.length === 1 && sc.stages[1].conditional_texts![0].when.option_key === s1.decisions!.uretici!.options[0].key, 'koşullu gelişme sonraki aşamaya bağlandı');
ok(sc.stages[2].type === 'final', 'final aşaması');
ok(sc.roles.isletme?.responsibilities?.includes('işlemek'), 'rol sorumlulukları');
console.log('Ayrıştırma uyarıları:', sc.issues);

const issues = validateScenario(sc);
ok(issues.some((i) => i.message.includes('Lojistik') && i.message.includes('karar veren grup yok')), 'kararsız aşama tespit edildi');
ok(issues.some((i) => i.message.includes('Tedarikçi grubunun')), 'eksik rol ekranı tespit edildi');

const bad = normalizeScenario({ stages: [{ key: 'a', title: 'A', public_text: 'x', decisions: { uretici: { options: [
  { key: 'o1', title: 'X', country_effects: { yok: 3 }, approval: { required_roles: ['kamu'], on_reject: { type: 'fallback', option_key: 'zzz' } } },
  { key: 'o2', title: 'Y' }] } }, conditional_texts: [{ when: { stage_key: 'b', role: 'uretici', option_key: 'o1' }, text: 't' }] }, { key: 'b', title: 'B' }] });
const bi = validateScenario(bad);
ok(bi.some((i) => i.message.includes('tanımsız gösterge')), 'tanımsız gösterge');
ok(bi.some((i) => i.message.includes('alternatif seçenek geçersiz')), 'geçersiz alternatif');
ok(bi.some((i) => i.message.includes('sonraki bir aşamaya')), 'bağlantı hatası');
ok(bi.some((i) => i.message.includes('puanlama belirsiz')), 'belirsiz puanlama');

const u = parseUnstructured('Giriş metni burada.\n\n1. Aşama: Kuraklık\nKamu ve Üretici sorun yaşıyor.\n\n2. Aşama: Ambargo\nTedarikçi zorlanıyor.');
ok(u.stages.length === 2 && u.stages[0].admin_notes?.includes('[Kamu]'), 'yapısız metinden iskelet');

const neg = parseStructured('## AŞAMA: X\nKRİZ: y\n### KARAR Üretici\n- SEÇENEK: a\n  ÜLKE: arz −3, erisim -2\n  ONAY: Kamu ve Tüketici\n- SEÇENEK: b');
const no = neg.scenario.stages[0].decisions!.uretici!.options[0];
ok(no.country_effects?.arz === -3, 'unicode eksi işareti');
ok(no.approval?.required_roles.length === 2, 'birden fazla onaylayan grup');

// ---- JSON içe aktarma ----
const ornekText = readFileSync(new URL('./fixtures/ornek-kurgu.json', import.meta.url), 'utf8');
const imp = importScenarioJson(ornekText);
ok(!!imp.scenario && imp.errors.length === 0, 'örnek kurgu JSON içe aktarıldı');
const isc = imp.scenario!;
ok(isc.stages.length === 4, `örnek: 4 aşama (bulunan ${isc.stages.length})`);
const nOpt = isc.stages.reduce((a, st) => a + Object.values(st.decisions || {}).reduce((b, d) => b + (d?.options.length || 0), 0), 0);
ok(nOpt === 45, `örnek: 45 seçenek (bulunan ${nOpt})`);
ok(isc.roles.isletme?.name === 'Gıda İşletmesi' && !!isc.intro && !!isc.purpose, 'örnek: roller, giriş ve amaç taşındı');
ok(isc.stages[0].decisions!.uretici!.options[1].approval?.on_reject?.option_key === 's1_uretici_3', 'örnek: onay ve ret alternatifi taşındı');
ok(isc.stages[1].conditional_texts!.length === 3, 'örnek: koşullu gelişmeler taşındı');
const ornekIssues = validateScenario(isc);
ok(!ornekIssues.some((i) => i.severity === 'hata' || i.severity === 'uyari'), `örnek: doğrulamada hata/uyarı yok (${ornekIssues.filter((i) => i.severity !== 'oneri').map((i) => i.message).join(' | ')})`);
ok(JSON.stringify(normalizeScenario(JSON.parse(JSON.stringify(isc)))) === JSON.stringify(isc), 'örnek: kaydet/yeniden yükle sonrası değişmiyor');

const ozet = importScenarioJson(JSON.stringify({ title: 'Kırılgan Zincir', setting: { country: 'Varsel' }, crisis: { description: 'x' }, stakeholders: ['Üretici'], objective: 'y' }));
ok(!ozet.scenario && ozet.errors[0].includes('“stages”') && ozet.errors[0].includes('kurgu özeti') && ozet.errors[0].includes('setting'), 'özet JSON: anlaşılır stages hatası');

const fenced = importScenarioJson('İşte JSON:\n```json\n' + ornekText + '\n```\nİyi çalışmalar');
ok(!!fenced.scenario, 'kod bloğu ve açıklama metni içindeki JSON okunur');

const syntax = importScenarioJson('{"stages": [ {"title": "A",, } ]}');
ok(!syntax.scenario && syntax.errors[0].includes('satır 1'), 'sözdizimi hatasında konum bildirilir');

const tr = importScenarioObject({ roles: ['Üretici', 'Kamu'], stages: [{ title: 'A', public_text: 'x', private_info: { 'Kamu': 'gizli' }, decisions: [
  { role: 'Üretici', prompt: 'p', options: [{ key: 'a1', title: 'A1', approval: { required_roles: ['Kamu'], on_reject: { type: 'revote' } } }, { key: 'a2', title: 'A2' }] }] }] });
ok(!!tr.scenario && tr.scenario.stages[0].decisions?.uretici?.options.length === 2, 'Türkçe rol adları ve dizi biçimli kararlar dönüştürülür');
ok(tr.scenario?.stages[0].private_info?.kamu === 'gizli' && tr.scenario?.stages[0].decisions?.uretici?.options[0].approval?.required_roles[0] === 'kamu', 'gizli bilgi ve onay rolleri dönüştürülür');

const badRole = importScenarioObject({ stages: [{ title: 'A', decisions: { ciftlik: { options: [{ title: 'x' }, { title: 'y' }] } } }] });
ok(!badRole.scenario && badRole.errors[0].includes('ciftlik') && badRole.errors[0].includes('uretici'), 'bilinmeyen rol sessizce atılmaz');
const noOpts = importScenarioObject({ stages: [{ title: 'A', decisions: { kamu: { prompt: 'p' } } }] });
ok(!noOpts.scenario && noOpts.errors[0].includes('options'), 'seçeneksiz karar bildirilir');
ok(!importScenarioObject({ stages: [] }).scenario, 'boş stages reddedilir');
ok(!!importScenarioObject({ scenario: JSON.parse(ornekText) }).scenario, 'sarmalanmış senaryo okunur');

const ex = CLAUDE_PROMPT.split('ŞEMA ÖRNEĞİ')[1].split('KURGU:')[0];
const exImp = importScenarioJson(ex);
ok(!!exImp.scenario && exImp.scenario.stages.length === 4 && !validateScenario(exImp.scenario).some((i) => i.severity === 'hata'), 'Claude komutundaki şema örneği geçerli ve içe aktarılabilir');
{ const x = exImp.scenario!; const o = x.stages[1].decisions?.uretici?.options[0];
  ok(!!x.organization?.enabled && x.organization.subsectors.kamu?.some((s) => s.represented_by === 'lisans') && !!x.leadership?.questions.length && !!x.economy?.activities.length
    && !!o?.econ?.length && !!o?.details?.cost && !!x.stages[1].decisions?.uretici?.governance && !!x.stages[1].econ_effects?.length,
    'Claude/Gemini şema örneği alt sektör, temsil, liderlik, ekonomi, seçenek ayrıntısı ve yönetişim alanlarını taşır ve içe aktarmada korunur');
  ok(/represented_by/.test(CLAUDE_PROMPT) && /assumption/.test(CLAUDE_PROMPT) && /new_activity/.test(CLAUDE_PROMPT), 'komut yeni alanların kurallarını anlatır'); }

// --- Derin kurgu: giriş + 5 kriz aşaması + final, koşullu seçenekler ve gelişmeler ---
const derin = importScenarioJson(readFileSync(new URL('./fixtures/derin-kurgu.json', import.meta.url), 'utf8'));
const dsc = derin.scenario!;
ok(!!dsc && derin.errors.length === 0, 'derin kurgu hatasız içe aktarılır');
ok(dsc.stages[0].type === 'intro' && !Object.keys(dsc.stages[0].decisions || {}).length, 'giriş aşaması kararsızdır');
ok(dsc.stages[dsc.stages.length - 1].type === 'final', 'son aşama finaldir');
const crises = dsc.stages.filter((s) => s.type === 'decision');
ok(crises.length >= 4, `en az 4 kriz aşaması (${crises.length})`);
ok(crises.every((s) => (['uretici','tedarikci','isletme','kamu','tuketici'] as const).every((r) => (s.decisions?.[r]?.options.filter((o) => !o.available_when).length || 0) >= 3)), 'her aşamada her rolün en az 3 koşulsuz seçeneği var');
const allOpts = crises.flatMap((s) => Object.values(s.decisions || {}).flatMap((d) => d?.options || []));
ok(allOpts.every((o) => o.rationale && o.implementation && o.advantages && o.risks && o.requirements && o.short_term && o.long_term && o.effects_on_others), 'tüm seçeneklerde ayrıntı alanları dolu');
ok(new Set(allOpts.map((o) => o.title)).size === allOpts.length, 'seçenek başlıkları tekrar etmiyor');
const cond = allOpts.filter((o) => o.available_when);
ok(cond.length >= 5 && cond.every((o) => dsc.stages.findIndex((s) => s.key === o.available_when!.stage_key) >= 0), `önceki karara bağlı seçenekler (${cond.length}) geçerli aşamaya işaret ediyor`);
const cts = dsc.stages.flatMap((s) => s.conditional_texts || []);
ok(cts.some((c) => c.effects && Object.keys(c.effects).length) && cts.some((c) => c.audience?.length), 'koşullu gelişmelerde gösterge etkisi ve gruba özel hedef kitle var');
ok(!validateScenario(dsc).some((i) => i.severity !== 'oneri') && validateScenario(dsc).length === 0, 'derin kurgu doğrulamadan uyarısız geçer');
const badWhen = normalizeScenario({ stages: [{ key: 'a', title: 'A', public_text: 'x', decisions: { kamu: { options: [{ key: 'k1', title: 'K1' }, { key: 'k2', title: 'K2', available_when: { stage_key: 'z', role: 'kamu', option_key: 'yok' } }, { key: 'k3', title: 'K3' }] } } }] });
ok(validateScenario(badWhen).some((i) => i.severity === 'hata'), 'geçersiz available_when hata verir');
const onlyCond = normalizeScenario({ stages: [{ key: 'a', title: 'A', public_text: 'x', decisions: { kamu: { options: [{ key: 'k1', title: 'K1' }] } } }, { key: 'b', title: 'B', public_text: 'y', decisions: { kamu: { options: [{ key: 'm1', title: 'M1' }, { key: 'm2', title: 'M2', available_when: { stage_key: 'a', role: 'kamu', option_key: 'k1' } }] } } }] });
ok(validateScenario(onlyCond).some((i) => i.severity === 'hata' && i.stage_key === 'b'), 'koşulsuz seçeneği 2den az olan karar hata verir');
const badEff = importScenarioObject({ stages: [{ title: 'A', public_text: 'x', conditional_texts: [{ when: { stage_key: 'A', role: 'kamu', option_key: 'x' }, text: 't', effects: [1] }] }] });
ok(!badEff.scenario || badEff.errors.length > 0, 'koşullu gelişmede hatalı effects bildirilir');

ekonomiTestleri(ok);
orgRaporTestleri(ok);
asamaTestleri(ok, dsc);

if (fail) { console.log(`\n${fail} test başarısız`); process.exit(1); } else console.log('\nTüm testler geçti');
