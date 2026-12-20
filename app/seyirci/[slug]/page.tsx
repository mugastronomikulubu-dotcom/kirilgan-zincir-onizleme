'use client';
import { use, useCallback, useEffect, useState } from 'react';
import AudienceDisplay from '@/components/AudienceDisplay';
import { KzLogo } from '@/components/Brand';

// Seyirci ekranı: oturum açmadan, yalnızca okuma. Veriyi önbellekli /api/seyirci/[slug] uç noktasından alır;
// bu sayede sınırsız sayıda seyirci veritabanına doğrudan yük bindirmez.
export default function AudiencePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [d, setD] = useState<any>(undefined);
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/seyirci/${encodeURIComponent(slug)}`, { cache: 'no-store' });
      const j = r.ok ? await r.json() : null;
      setD(j && j.state ? j : null);
    } catch { /* ağ hatasında son görüntü korunur */ }
  }, [slug]);
  useEffect(() => { load(); const i = setInterval(load, 4000); return () => clearInterval(i); }, [load]);
  if (d === undefined) return <main className="grid min-h-screen place-items-center text-xl text-muted">Yükleniyor…</main>;
  if (!d) return <main className="grid min-h-screen place-items-center p-6"><div className="space-y-6 text-center"><KzLogo priority className="mx-auto h-24" /><div className="text-2xl text-muted">Yayında simülasyon yok</div></div></main>;
  return <AudienceDisplay s={d.state} org={d.org} econ={d.econ} />;
}
