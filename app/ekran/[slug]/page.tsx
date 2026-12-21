'use client';
import { use, useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { sb, useLiveRefresh } from '@/lib/supabase';
import PublicDisplay from '@/components/PublicDisplay';
import { KzLogo } from '@/components/Brand';

export default function ScreenPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [s, setS] = useState<any>(undefined);
  const [qr, setQr] = useState('');
  const joinUrl = typeof window !== 'undefined' ? `${window.location.origin}/k/${slug}` : '';
  const load = useCallback(async () => {
    const { data } = await sb().rpc('get_public_state', { p_slug: slug });
    setS(data ?? null);
  }, [slug]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (joinUrl) QRCode.toDataURL(joinUrl, { width: 400, margin: 1 }).then(setQr); }, [joinUrl]);
  useLiveRefresh(s?.session_id, load, 8000);
  if (s === undefined) return <main className="grid min-h-screen place-items-center text-xl text-muted">Yükleniyor…</main>;
  if (!s) return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="space-y-6 text-center"><KzLogo priority className="mx-auto h-24" /><div className="text-2xl text-muted">Yayında simülasyon yok</div></div>
    </main>
  );
  return <PublicDisplay s={s} joinUrl={joinUrl} qr={qr} />;
}
