import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!(await requireAdmin(req))) return NextResponse.json({ error: 'Yetkisiz' }, { status: 401 });
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'Dosya bulunamadı' }, { status: 400 });
  if (file.size > 15 * 1024 * 1024) return NextResponse.json({ error: 'Dosya çok büyük' }, { status: 413 });
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    let text = '';
    if (name.endsWith('.pdf')) {
      const { extractText, getDocumentProxy } = await import('unpdf');
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const r = await extractText(pdf, { mergePages: false });
      text = (r.text as string[]).join('\n\n');
    } else if (name.endsWith('.docx')) {
      const mammoth = await import('mammoth');
      const r = await mammoth.extractRawText({ buffer: buf });
      text = r.value;
    } else if (name.endsWith('.txt') || name.endsWith('.md')) {
      text = buf.toString('utf8');
    } else {
      return NextResponse.json({ error: 'Desteklenen biçimler: PDF, DOCX, TXT, MD' }, { status: 400 });
    }
    text = text.replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) return NextResponse.json({ error: 'Belgeden metin çıkarılamadı (taranmış PDF olabilir). Metni kopyalayıp yapıştırın.' }, { status: 422 });
    return NextResponse.json({ text });
  } catch (e: any) {
    return NextResponse.json({ error: 'Dosya okunamadı: ' + (e?.message || e) }, { status: 500 });
  }
}
