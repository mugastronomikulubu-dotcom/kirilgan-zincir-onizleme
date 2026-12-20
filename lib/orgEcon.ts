// Alt sektör, lider ve seyirci ekranları için ortak ekonomi yardımcıları.
// Sunucudaki get_public_org / admin_public_org özetinden olay listesini kurar ve lib/economy.ts motorunu çalıştırır.
import { computeEconomy, nextRisks, withDeltas, type EconEvent, type EconState } from './economy';
import type { Economy } from './types';

export function orgEvents(pub: any): EconEvent[] {
  const out: EconEvent[] = [];
  for (const st of pub?.stage_econ || []) {
    if (Array.isArray(st.effects) && st.effects.length) out.push({ period: st.period, effects: st.effects, stage_key: st.key, source: 'kriz', label: st.title });
    for (const c of st.cond || []) if (Array.isArray(c) && c.length) out.push({ period: st.period, effects: c, stage_key: st.key, source: 'gelisme', label: st.title });
  }
  for (const e of pub?.econ_events || []) if (Array.isArray(e.effects) && e.effects.length)
    out.push({ period: e.period, effects: e.effects, stage_key: e.stage_key, role: e.role, option_key: e.option_key, source: 'karar' });
  return out;
}

export interface OrgEcon { eco: Economy; events: EconEvent[]; period: number; now: EconState; prev: EconState | null; base: EconState; risks: string[] }

/** Güncel dönem (açık aşamanın sırası), bir önceki dönem ve başlangıç durumu. Ekonomi tanımlı değilse null. */
export function orgEcon(pub: any): OrgEcon | null {
  const eco = pub?.economy as Economy | undefined;
  if (!eco || !Array.isArray(eco.resources) || !Array.isArray(eco.activities)) return null;
  const events = orgEvents(pub);
  const period = Math.max(0, Number(pub.current_stage ?? 0));
  const base = computeEconomy(eco, [], 0);
  const cur = computeEconomy(eco, events, period);
  const prev = period > 0 ? computeEconomy(eco, events, period - 1) : base;
  if (!base || !cur) return null;
  return { eco, events, period, now: withDeltas(cur, prev)!, prev, base, risks: nextRisks(eco, events, period) };
}

export const GROUP_LABELS: Record<string, string> = { nufus: 'Nüfus', ekonomi: 'Ekonomi', enerji: 'Enerji', su: 'Su', gida: 'Gıda ve tarım', cevre: 'Çevre' };
