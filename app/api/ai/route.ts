import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { CLAUDE_PROMPT } from '@/lib/defaults';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export async function GET() {
  return NextResponse.json({ enabled: !!process.env.GEMINI_API_KEY, model: MODEL });
}

async function gemini(prompt: string) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } }),
  });
  const j = await r.json();
  if (!r.ok) {
    const m = j?.error?.message || r.statusText;
    if (r.status === 429) throw new Error('Gemini ücretsiz kota sınırına ulaşıldı. Bir süre sonra tekrar deneyin ya da "Claude ile" yöntemini kullanın.');
    throw new Error('Gemini hatası: ' + m);
  }
  const text = j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '';
  return JSON.parse(text.replace(/^```(json)?/i, '').replace(/```$/, '').trim());
}

export async function POST(req: Request) {
  if (!process.env.GEMINI_API_KEY) return NextResponse.json({ error: 'Gemini etkin değil' }, { status: 400 });
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 });
  const body = await req.json();
  try {
    if (body.action === 'analyze') {
      const text = String(body.text || '').slice(0, 200000);
      return NextResponse.json({ scenario: await gemini(CLAUDE_PROMPT + text) });
    }
    if (body.action === 'report') {
      const r = body.report;
      const compact = { overall: r.overall, stability: r.stability, indicators: r.indicators, approvals: r.approvals, stages: r.stages, ranking: r.ranking,
        groups: Object.fromEntries(Object.entries(r.groups || {}).map(([k, g]: any) => [k, { name: g.name, score: g.score, decisions: g.decisions, positives: g.positives, negatives: g.negatives, cooperation: g.cooperation }])) };
      const prompt = `Bir gıda krizi simülasyonunun sonuç verileri aşağıda. Puanlar sistem tarafından hesaplandı; puan uydurma veya değiştirme. Yalnızca bu verilere dayanarak Türkçe, akademik ve yapıcı bir değerlendirme yaz. JSON döndür: {"overall":"3-5 cümle genel değerlendirme","lessons":["4-6 öğrenilen ders"],"groups":{"uretici":"2-3 cümle grup değerlendirmesi","tedarikci":"","isletme":"","kamu":"","tuketici":""}}\n\nVERİ:\n${JSON.stringify(compact)}`;
      return NextResponse.json(await gemini(prompt));
    }
    return NextResponse.json({ error: 'Bilinmeyen işlem' }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || String(e) }, { status: 500 });
  }
}
