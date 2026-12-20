// Simülasyon sonu değerlendirme formu: sorular tek yerde tanımlanır (katılımcı formu ve yönetici raporu).
import { ROLES, type Role } from './types';

export type FeedbackQuestion = { key: string; label: string; low: string; high: string; note?: string };

export const FEEDBACK_QUESTIONS: FeedbackQuestion[] = [
  { key: 'anlasilirlik', label: 'Simülasyonun kurgusu ve işleyişi anlaşılır mıydı?', low: 'Hiç anlaşılır değildi', high: 'Çok anlaşılırdı' },
  { key: 'karar_zorlugu', label: 'Karar almak ne kadar zorlayıcıydı?', low: 'Çok kolaydı', high: 'Çok zorlayıcıydı', note: 'Yüksek puan “daha iyi” anlamına gelmez; kararların ne kadar düşündürdüğünü gösterir.' },
  { key: 'isbirligi', label: 'Diğer paydaşlarla iş birliği ve müzakere deneyimi nasıldı?', low: 'Çok zayıftı', high: 'Çok güçlüydü' },
  { key: 'ogrenme', label: 'Kriz yönetimi ve gıda sistemi hakkında ne kadar şey öğrendiniz?', low: 'Hiçbir şey', high: 'Çok şey' },
  { key: 'gercekcilik', label: 'Senaryo ve karar seçenekleri gerçekçi miydi?', low: 'Hiç gerçekçi değildi', high: 'Çok gerçekçiydi' },
  { key: 'genel', label: 'Simülasyonu genel olarak nasıl değerlendirirsiniz?', low: 'Çok kötü', high: 'Çok iyi' },
];

export const FEEDBACK_TEXTS = {
  learned: 'Bu simülasyondan edindiğiniz en önemli öğrenim neydi?',
  comment: 'Görüş ve önerileriniz (neyi beğendiniz, neyi geliştirelim?)',
};

export type FeedbackRow = { id: string; role: Role; ratings: Record<string, number>; learned?: string | null; comment?: string | null; created_at: string; participant_name?: string };

export function summarizeFeedback(rows: FeedbackRow[]) {
  const q = FEEDBACK_QUESTIONS.map((qq) => {
    const vals = rows.map((r) => r.ratings?.[qq.key]).filter((v): v is number => typeof v === 'number');
    const dist = [1, 2, 3, 4, 5].map((n) => vals.filter((v) => v === n).length);
    const avg = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100 : null;
    const byRole = Object.fromEntries(ROLES.map((role) => {
      const rv = rows.filter((r) => r.role === role).map((r) => r.ratings?.[qq.key]).filter((v): v is number => typeof v === 'number');
      return [role, rv.length ? Math.round((rv.reduce((a, b) => a + b, 0) / rv.length) * 100) / 100 : null];
    })) as Record<Role, number | null>;
    return { ...qq, n: vals.length, avg, dist, byRole };
  });
  const perRole = Object.fromEntries(ROLES.map((role) => [role, rows.filter((r) => r.role === role).length])) as Record<Role, number>;
  return { total: rows.length, questions: q, perRole };
}

export function feedbackCsv(rows: FeedbackRow[], roleName: (r: string) => string) {
  const esc = (v: any) => { const s = v == null ? '' : String(v); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ['Katılımcı', 'Grup', ...FEEDBACK_QUESTIONS.map((q) => q.label), FEEDBACK_TEXTS.learned, FEEDBACK_TEXTS.comment, 'Tarih'];
  const lines = rows.map((r) => [r.participant_name || '', roleName(r.role), ...FEEDBACK_QUESTIONS.map((q) => r.ratings?.[q.key] ?? ''), r.learned || '', r.comment || '', new Date(r.created_at).toLocaleString('tr-TR')].map(esc).join(';'));
  return '\uFEFF' + [head.map(esc).join(';'), ...lines].join('\r\n');
}
