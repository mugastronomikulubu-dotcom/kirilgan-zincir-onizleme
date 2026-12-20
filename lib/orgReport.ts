// Final raporunun alt sektör / ortak karar / kaynak ekonomisi bölümü (saf fonksiyon; test edilebilir).
// Rapor katılımcılara açılabildiği için kişi adı içermez: liderler alt sektör adıyla anılır.
import { ROLES, roleName, type Role, type Scenario, type Option } from './types';
import { computeEconomy, fmt, type EconEvent } from './economy';

export interface OrgReportInput {
  scenario: Scenario;
  decisions: any[];        // decisions tablosu
  approvals: any[];        // approvals tablosu
  subsectors?: any[];      // subsectors (id, role, name)
  proposals?: any[];       // sub_proposals
  drafts?: any[];          // joint_drafts
  votes?: any[];           // joint_votes
  assignments?: any[];     // leader_assignments (+ subsector_name)
  econEvents?: EconEvent[]; // orgEvents(admin_public_org)
  finalPeriod?: number;    // son açılan aşamanın sırası
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const indWeight = (sc: Scenario, k: string) => sc.scoring.indicators.find((i) => i.key === k)?.weight ?? 1;
/** Ortak yarar katkısı: seçeneğin ülke göstergelerine ağırlıklı etkisi Σ etki × gösterge ağırlığı */
export const commonGood = (sc: Scenario, o?: Option | null) => Object.entries(o?.country_effects || {}).reduce((a, [k, v]) => a + v * indWeight(sc, k), 0);
/** Grup çıkarı: seçeneğin karar veren gruba kazandırdığı ağırlıklı katkı puanı Σ puan × ölçüt ağırlığı */
export const groupGain = (sc: Scenario, o?: Option | null) => Object.entries(o?.group_scores || {}).reduce((a, [k, v]) => a + v * (sc.scoring.criteria.find((c) => c.key === k)?.weight ?? 1), 0);

export const COMMON_GOOD_METHOD =
  'Ortak yarar endeksi (0–100) = (seçilen seçeneğin ortak yarar katkısı − o karardaki en düşük katkı) / (en yüksek − en düşük) × 100. ' +
  'Ortak yarar katkısı = Σ (seçeneğin ülke göstergesine etkisi × göstergenin istikrar ağırlığı). Tüm seçeneklerin katkısı eşitse endeks 50 sayılır. ' +
  'Grup çıkarı göstergesi: seçilen seçenek, gruba en yüksek katkı puanını veren seçenekse “grubun en kazançlı seçeneği” olarak işaretlenir. ' +
  'Sınıflama: ortalama endeks ≥ 67 ortak yarar odaklı, 34–66 dengeli, < 34 grup çıkarı odaklı. Onay talebi kabul oranı iş birliği göstergesi olarak ayrıca verilir. ' +
  'Ölçütler senaryoda önceden tanımlıdır; yapay zekâ veya kişisel yorum kullanılmaz.';

export function buildOrgReport(inp: OrgReportInput) {
  const { scenario: sc, decisions, approvals } = inp;
  const subs = inp.subsectors || [], props = inp.proposals || [], drafts = inp.drafts || [], votes = inp.votes || [], asg = inp.assignments || [];
  const sname = (id: string) => subs.find((s) => s.id === id)?.name || '—';
  const stageOf = (k: string) => sc.stages.find((s) => s.key === k);
  const optOf = (stage: string, role: string, k: string) => stageOf(stage)?.decisions?.[role as Role]?.options.find((o) => o.key === k) || null;
  const outcome = (d: any) => !d ? '' : d.status === 'pending_approval' ? 'onay bekliyor' : d.status === 'rejected_revote' ? 'reddedildi (yeniden oylama)'
    : d.outcome === 'approved' ? 'onaylandı' : d.outcome === 'rejected' ? 'reddedildi' : d.outcome?.startsWith('fallback') ? 'reddedildi, alternatif uygulandı'
    : d.outcome === 'timeout_default' ? 'süre doldu, varsayılan uygulandı' : 'uygulandı';
  const live = decisions.filter((d) => d.status !== 'void');

  // 1) Üç karar düzeyi: alt sektör önerileri → ortak karar → nihai (motor) kararı
  const levels = sc.stages.filter((s) => Object.keys(s.decisions || {}).length).map((s) => ({
    stage: s.title, stage_key: s.key,
    roles: ROLES.filter((r) => s.decisions?.[r]).map((r) => {
      const ps = props.filter((p) => p.stage_key === s.key && p.role === r && !p.withdrawn);
      const byOpt = new Map<string, string[]>();
      for (const p of ps) byOpt.set(p.option_key, [...(byOpt.get(p.option_key) || []), sname(p.subsector_id)]);
      const jd = drafts.filter((d) => d.stage_key === s.key && d.role === r && d.kind === 'karar');
      const sent = jd.find((d) => d.status === 'iletildi');
      const fin = live.filter((d) => d.stage_key === s.key && d.role === r).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
      const opts = s.decisions![r]!.options;
      const cg = opts.map((o) => commonGood(sc, o));
      const mn = Math.min(...cg), mx = Math.max(...cg);
      const chosen = fin ? optOf(s.key, r, fin.option_key) : null;
      const idx = chosen ? (mx === mn ? 50 : Math.round(((commonGood(sc, chosen) - mn) / (mx - mn)) * 100)) : null;
      const bestOwn = chosen ? Math.max(...opts.map((o) => groupGain(sc, o))) : 0;
      return {
        role: r, name: roleName(sc, r),
        proposals: [...byOpt.entries()].map(([k, l]) => ({ option: optOf(s.key, r, k)?.title || k, subsectors: l })),
        proposal_count: ps.length,
        joint: sent ? { option: optOf(s.key, r, sent.option_key)?.title || sent.option_key, support: sent.support_count, required: sent.required_count, eligible: sent.eligible_count,
          via: sent.sent_via === 'yonetici_ortak' ? 'yönetici iletti (destek eşiği aranmadan)' : 'lider iletti',
          votes: votes.filter((v) => v.draft_id === sent.id).map((v) => ({ subsector: sname(v.subsector_id), support: v.support, comment: v.comment || '' })) } : null,
        drafts_total: jd.length, drafts_withdrawn: jd.filter((d) => d.status === 'geri_cekildi').length,
        final: fin ? { option: chosen?.title || fin.option_key, outcome: outcome(fin), via: fin.via,
          approvals: approvals.filter((a) => a.decision_id === fin.id).map((a) => ({ role: roleName(sc, a.approver_role), status: a.status })) } : null,
        common_good_index: idx,
        chose_own_best: chosen ? groupGain(sc, chosen) >= bestOwn && opts.some((o) => groupGain(sc, o) < bestOwn) : false,
      };
    }),
  }));

  // 2) Kabul / ret
  const accepted = live.filter((d) => d.status === 'final' && d.outcome !== 'rejected').map((d) => `${stageOf(d.stage_key)?.title}: ${roleName(sc, d.role)} → ${optOf(d.stage_key, d.role, d.option_key)?.title || d.option_key} (${outcome(d)})`);
  const rejected = live.filter((d) => d.outcome === 'rejected' || d.status === 'rejected_revote' || d.outcome?.startsWith('fallback')).map((d) => `${stageOf(d.stage_key)?.title}: ${roleName(sc, d.role)} → ${optOf(d.stage_key, d.role, d.option_key)?.title || d.option_key} (${outcome(d)})`);

  // 3) Ortak yarar – grup çıkarı değerlendirmesi
  const behaviour = ROLES.map((r) => {
    const rows = levels.flatMap((l) => l.roles.filter((x) => x.role === r && x.common_good_index !== null));
    const avg = rows.length ? Math.round(rows.reduce((a, b) => a + (b.common_good_index as number), 0) / rows.length) : null;
    const given = approvals.filter((a) => a.approver_role === r && ['approved', 'rejected', 'expired'].includes(a.status));
    return {
      role: r, name: roleName(sc, r), decisions: rows.length, index: avg,
      own_best_count: rows.filter((x) => x.chose_own_best).length,
      class: avg === null ? 'karar yok' : avg >= 67 ? 'ortak yarar odaklı' : avg >= 34 ? 'dengeli' : 'grup çıkarı odaklı',
      approvals_given: given.length, approvals_accepted: given.filter((a) => a.status === 'approved').length,
    };
  });

  // 4) Lider kayıtları (ad yok)
  const leaders = asg.map((a) => ({ role: roleName(sc, a.role), subsector: a.subsector_name || '—', score: a.total, assigned_at: a.assigned_at, ended_at: a.ended_at, reason: a.reason || '', end_reason: a.end_reason || '' }));
  const leaderActivity = ROLES.map((r) => {
    const jd = drafts.filter((d) => d.role === r);
    return { role: roleName(sc, r), drafts: jd.length, sent: jd.filter((d) => d.status === 'iletildi' && d.sent_via !== 'yonetici_ortak').length,
      forced: jd.filter((d) => d.sent_via === 'yonetici_ortak').length, withdrawn: jd.filter((d) => d.status === 'geri_cekildi').length };
  });

  // 5) Kaynak ekonomisi: başlangıç ve son durum
  let economy: any = null;
  const eco = sc.economy;
  if (eco) {
    const P = Math.max(0, inp.finalPeriod ?? sc.stages.length - 1);
    const ev = inp.econEvents || [];
    const a = computeEconomy(eco, [], 0), b = computeEconomy(eco, ev, P);
    if (a && b) {
      const ind = (k: string) => { const x = a.indicators.find((i) => i.key === k), y = b.indicators.find((i) => i.key === k); return x && y ? { key: k, label: x.label, unit: x.unit, start: r1(x.value), end: r1(y.value), change: r1(y.value - x.value), assumption: !!x.assumption, source: x.source || '', computed: x.computed } : null; };
      const pick = (keys: string[]) => keys.map(ind).filter(Boolean);
      economy = {
        period: P,
        indicators: b.indicators.map((i) => ind(i.key)).filter(Boolean),
        resources: b.resources.map((r) => { const s0 = a.resources.find((x) => x.key === r.key)!; return { label: r.label, unit: r.unit, supply_start: r1(s0.supply), supply_end: r1(r.supply), demand_start: r1(s0.demand), demand_end: r1(r.demand), balance_start: r1(s0.balance), balance_end: r1(r.balance), imports_start: r1(s0.imports), imports_end: r1(r.imports) }; }),
        investments: b.investments.map((v) => ({ label: v.label, role: v.role ? roleName(sc, v.role) : '', decided: v.decided_period, ready: v.ready_period, done: v.ready, cost: v.cost ?? null })),
        investment_cost_total: r1(b.investments.reduce((s, v) => s + (v.cost || 0), 0)),
        environment: pick(['co2', 'hava_diger', 'su_kirliligi', 'kati_atik', 'organik_atik', 'geri_kazanim_orani', 'arazi']),
        security: {
          food: pick(['gida_arzi', 'gida_ihtiyaci', 'gida_erisilebilirlik', 'gida_fiyat_endeksi', 'gida_kaybi']),
          energy: pick(['elektrik_uretimi', 'elektrik_tuketimi', 'elektrik_dengesi', 'yenilenebilir_payi', 'dogalgaz_arzi']),
          water: pick(['su_arzi', 'su_talebi', 'su_acigi', 'su_cekimi', 'su_tuketimi']),
        },
        dependency: pick(['disa_bagimlilik', 'ithalat', 'ihracat', 'doviz_ihtiyaci', 'enerji_ithalati']),
        chains: b.chains.map((c) => c.note),
        note: 'Başlangıç değerleri senaryodaki referans yılı verileridir; “varsayım” işaretli değerler gerçek ölçüm değildir. Son değerler simülasyon modelinin hesaplamasıdır.',
      };
    }
  }

  const summary: string[] = [];
  if (economy) {
    const deficits = economy.resources.filter((r: any) => r.balance_end < -0.005 * Math.max(1, r.demand_end));
    summary.push(deficits.length ? `Simülasyon sonunda açık veren kaynaklar: ${deficits.map((r: any) => `${r.label} (${fmt(-r.balance_end)} ${r.unit})`).join(', ')}.` : 'Simülasyon sonunda hiçbir kaynakta açık kalmadı.');
    if (economy.investments.length) summary.push(`${economy.investments.length} yatırım kararlaştırıldı (toplam maliyet ${fmt(economy.investment_cost_total)}), ${economy.investments.filter((v: any) => v.done).length} tanesi devreye girdi.`);
  }
  const jointSent = drafts.filter((d) => d.status === 'iletildi');
  summary.push(`${props.filter((p) => !p.withdrawn).length} alt sektör önerisi, ${jointSent.length} ortak karar (${jointSent.filter((d) => d.sent_via === 'yonetici_ortak').length} tanesi yönetici tarafından iletildi) ve ${live.filter((d) => d.status === 'final').length} nihai karar kaydedildi.`);

  return { levels, accepted, rejected, behaviour, method: COMMON_GOOD_METHOD, leaders, leader_activity: leaderActivity, economy, summary };
}
