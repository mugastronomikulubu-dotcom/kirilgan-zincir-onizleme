import { NextResponse } from 'next/server';
import { orgEcon } from '@/lib/orgEcon';

// Seyirci ve katılımcı ekranları için ortak, kısa süreli önbellekli kamu özeti.
// get_public_org yalnızca kişisel veri içermeyen alanları döndürür; burada da yalnızca anon anahtarla okunur.
// Sınırsız seyirci veritabanına doğrudan yük bindirmesin diye yanıt ~3 sn bellek önbelleğinde ve CDN'de tutulur.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TTL = 3000;
const cache = new Map<string, { at: number; body: string }>();
const inflight = new Map<string, Promise<string>>();

async function fetchBoth(slug: string): Promise<string> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const call = async (fn: string) => {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', cache: 'no-store', headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ p_slug: slug }) });
    if (!r.ok) throw new Error(`${fn}: ${r.status}`);
    return r.json();
  };
  const [state, org] = await Promise.all([call('get_public_state'), call('get_public_org')]);
  // Ekonomi sunucuda, veritabanındaki kesinleşmiş karar olaylarından (econ_events) ve kriz etkilerinden hesaplanır.
  // Seyirci ve katılımcı ekranları bu sonucu gösterir; her tarayıcı ayrı hesap yapmaz, herkes aynı sayıları görür.
  let econ = null;
  try { econ = org ? orgEcon(org) : null; } catch { econ = null; }
  return JSON.stringify({ state, org, econ, econ_source: econ ? 'sunucu' : null, at: new Date().toISOString() });
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{1,80}$/i.test(slug)) return NextResponse.json({ error: 'Geçersiz bağlantı' }, { status: 400 });
  const hit = cache.get(slug);
  let body: string;
  if (hit && Date.now() - hit.at < TTL) body = hit.body;
  else {
    let p = inflight.get(slug);
    if (!p) { p = fetchBoth(slug).finally(() => inflight.delete(slug)); inflight.set(slug, p); }
    try { body = await p; } catch { return NextResponse.json({ error: 'Veri alınamadı' }, { status: 502 }); }
    cache.set(slug, { at: Date.now(), body });
    if (cache.size > 200) cache.delete(cache.keys().next().value as string);
  }
  return new NextResponse(body, { headers: { 'content-type': 'application/json', 'cache-control': 'public, s-maxage=3, stale-while-revalidate=5' } });
}
