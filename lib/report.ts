import { ROLES, type Role, type Scenario, roleName } from './types';

export interface ReportInput {
  scenario: Scenario;
  decisions: any[];
  approvals: any[];
  events: any[];
  scores: { stability: number; indicators: { key: string; label: string; value: number; initial: number }[]; groups: Record<string, { total: number; criteria: Record<string, number> }> };
}

const weighted = (sc: Scenario, gs: Record<string, number> | undefined) =>
  Object.entries(gs || {}).reduce((a, [k, v]) => a + v * (sc.scoring.criteria.find((c) => c.key === k)?.weight ?? 1), 0);

const outcomeLabel = (o: string | null) =>
  !o ? '' : o === 'approved' ? 'onaylandı' : o === 'rejected' ? 'reddedildi' : o.startsWith('fallback') ? 'reddedildi, alternatif uygulandı'
  : o === 'revote' ? 'reddedildi, yeniden oylandı' : o === 'timeout_default' ? 'süre doldu, varsayılan uygulandı' : 'uygulandı';

export function buildReport(inp: ReportInput) {
  const { scenario: sc, decisions, approvals, scores } = inp;
  const crit = sc.scoring.criteria;
  const label = (k: string) => crit.find((c) => c.key === k)?.label || k;
  const final = decisions.filter((d) => d.status === 'final' || d.status === 'rejected_revote');
  const stageTitle = (k: string) => sc.stages.find((s) => s.key === k)?.title || k;
  const optOf = (d: any) => sc.stages.find((s) => s.key === d.stage_key)?.decisions?.[d.role as Role]?.options.find((o) => o.key === d.option_key);

  const groups: Record<string, any> = {};
  for (const r of ROLES) {
    const mine = final.filter((d) => d.role === r);
    const g = scores.groups[r] || { total: 0, criteria: {} };
    const entries = Object.entries(g.criteria).sort((a, b) => b[1] - a[1]);
    const requested = approvals.filter((a) => a.requester_role === r);
    const given = approvals.filter((a) => a.approver_role === r && ['approved', 'rejected', 'expired'].includes(a.status));
    const alternatives: string[] = [];
    for (const d of mine) {
      const st = sc.stages.find((s) => s.key === d.stage_key);
      const opts = st?.decisions?.[r]?.options || [];
      const chosen = opts.find((o) => o.key === d.option_key);
      const best = [...opts].sort((a, b) => weighted(sc, b.group_scores) - weighted(sc, a.group_scores))[0];
      if (best && chosen && best.key !== chosen.key && weighted(sc, best.group_scores) > weighted(sc, chosen.group_scores))
        alternatives.push(`${st!.title}: "${best.title}" seçeneği ortak çıkara daha fazla katkı sağlayabilirdi.`);
    }
    const missed = sc.stages.filter((s) => s.decisions?.[r] && !mine.some((d) => d.stage_key === s.key));
    groups[r] = {
      name: roleName(sc, r),
      score: g.total,
      decisions: mine.map((d) => ({ stage: stageTitle(d.stage_key), option: optOf(d)?.title || d.option_key, outcome: outcomeLabel(d.outcome) })),
      positives: entries.filter(([, v]) => v > 0).map(([k, v]) => `${label(k)}: +${v}`),
      negatives: entries.filter(([, v]) => v < 0).map(([k, v]) => `${label(k)}: ${v}`)
        .concat(missed.map((s) => `${s.title}: karar gönderilmedi`)),
      effects_on_others: mine.map((d) => optOf(d)?.effects_on_others).filter(Boolean),
      cooperation: `Diğer gruplardan ${requested.length} onay talebi (${requested.filter((a) => a.status === 'approved').length} onaylandı); ` +
        `kendisine gelen ${given.length} talebin ${given.filter((a) => a.status === 'approved').length} tanesini onayladı, ` +
        `${given.filter((a) => a.status === 'rejected').length} tanesini reddetti, ${given.filter((a) => a.status === 'expired').length} tanesi süre aşımına uğradı.`,
      improvements: entries.filter(([, v]) => v <= 0).slice(-3).reverse().map(([k]) => `${label(k)} ölçütünde daha güçlü kararlar alınabilir.`),
      alternatives,
      notes: '',
    };
  }

  const ranking = ROLES.map((r) => ({ role: r, name: roleName(sc, r), score: groups[r].score }))
    .sort((a, b) => b.score - a.score)
    .map((x, i) => ({ ...x, rank: i + 1, rationale: groups[x.role].positives.slice(0, 2).join(', ') || 'Belirgin olumlu katkı kaydedilmedi' }));

  const initialStab = (() => {
    const w = sc.scoring.indicators.reduce((a, b) => a + b.weight, 0) || 1;
    return Math.round((sc.scoring.indicators.reduce((a, b) => a + b.initial * b.weight, 0) / w) * 10) / 10;
  })();
  const indChanges = scores.indicators.map((i) => ({ ...i, change: Math.round((i.value - i.initial) * 10) / 10 }));
  const appr = { total: approvals.filter((a) => a.status !== 'cancelled').length,
    approved: approvals.filter((a) => a.status === 'approved').length,
    rejected: approvals.filter((a) => a.status === 'rejected').length,
    expired: approvals.filter((a) => a.status === 'expired').length };

  const stab = scores.stability ?? initialStab;
  const diff = Math.round((stab - initialStab) * 10) / 10;
  const lessons: string[] = [];
  if (appr.total) lessons.push(`Onay gerektiren ${appr.total} talebin ${appr.approved} tanesi kabul edildi; paydaşlar arası güven ve yetki paylaşımı sonucu doğrudan etkiledi.`);
  const worst = [...indChanges].sort((a, b) => a.change - b.change)[0];
  if (worst && worst.change < 0) lessons.push(`${worst.label} en çok zarar gören gösterge oldu (${worst.change}); bu alan için ortak önlemler önceliklendirilmeli.`);
  const best = [...indChanges].sort((a, b) => b.change - a.change)[0];
  if (best && best.change > 0) lessons.push(`${best.label} göstergesinde iyileşme sağlandı (+${best.change}).`);
  lessons.push('Kısa vadeli rol çıkarına dayalı kararlar, diğer grupların ve ülkenin göstergelerini zincirleme biçimde etkiledi.');

  return {
    generated_at: new Date().toISOString(),
    method: 'Kural tabanlı otomatik değerlendirme (karar ve puan kayıtlarından)',
    stages: sc.stages.map((s) => ({
      title: s.title,
      decisions: final.filter((d) => d.stage_key === s.key).map((d) => ({ role: roleName(sc, d.role), option: optOf(d)?.title || d.option_key, outcome: outcomeLabel(d.outcome) })),
    })),
    stability: { initial: initialStab, final: stab, change: diff },
    indicators: indChanges,
    approvals: appr,
    strengths: indChanges.filter((i) => i.change >= 0).map((i) => `${i.label}: ${i.value} (${i.change >= 0 ? '+' : ''}${i.change})`),
    weaknesses: indChanges.filter((i) => i.change < 0).map((i) => `${i.label}: ${i.value} (${i.change})`),
    overall: `Ülke gıda sistemi istikrar puanı ${initialStab} değerinden ${stab} değerine ${diff >= 0 ? 'yükseldi' : 'düştü'} (${diff >= 0 ? '+' : ''}${diff}). ` +
      `Toplam ${final.length} grup kararı alındı, ${appr.total} onay talebi işlendi.`,
    lessons,
    groups,
    ranking,
  };
}
