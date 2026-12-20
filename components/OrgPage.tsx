'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb, errText, useLiveRefresh } from '@/lib/supabase';
import { orgEcon, type OrgEcon } from '@/lib/orgEcon';
import OrgView from './OrgView';
import { Notice } from './ui';

const KEY = 'kz_org_token_';

/** /alan/[slug] ve /lider/[slug] sayfalarının ortak kabuğu. Ekran türü sunucudan gelen yetkiyle belirlenir. */
export default function OrgPage({ slug, expect }: { slug: string; expect: 'alt_sektor' | 'lider' }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [org, setOrg] = useState<any>(null);
  const [ps, setPs] = useState<any>(null);
  const [pub, setPub] = useState<any>(null);
  const [srvEco, setSrvEco] = useState<OrgEcon | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem(KEY + slug);
    if (!t) router.replace(`/k/${slug}`); else setToken(t);
  }, [slug, router]);

  const load = useCallback(async () => {
    if (!token) return;
    const [o, p] = await Promise.all([sb().rpc('get_org_state', { p_token: token }), sb().rpc('get_participant_state', { p_token: token })]);
    if (o.error) {
      if (/Oturum bulunamadı|yetki/i.test(o.error.message)) { localStorage.removeItem(KEY + slug); setErr(errText(o.error)); setOrg(null); setTimeout(() => router.replace(`/k/${slug}`), 2500); }
      else setErr(errText(o.error));
      return;
    }
    if (o.data.kind !== expect) { router.replace(o.data.kind === 'lider' ? `/lider/${slug}` : `/alan/${slug}`); return; }
    setErr(''); setOrg(o.data); if (!p.error) setPs(p.data);
    fetch(`/api/seyirci/${encodeURIComponent(slug)}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.org) { setPub(j.org); setSrvEco(j.econ ?? null); } }).catch(() => {});
  }, [token, slug, expect, router]);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(ps?.session_id, load, 6000);
  const eco = useMemo(() => (srvEco ?? (pub ? orgEcon(pub) : null)), [srvEco, pub]);

  const act = async (rpc: string, args: Record<string, any>, ok: string) => {
    setBusy(true); setMsg(''); setErr('');
    const { error } = await sb().rpc(rpc, { p_token: token, ...args });
    setBusy(false);
    if (error) setErr(errText(error)); else { setMsg(ok); setTimeout(() => setMsg(''), 3000); }
    load();
    return !error;
  };

  if (!org) return <main className="p-6 text-center text-slate-500">{err ? <Notice kind="error">{err}</Notice> : 'Yükleniyor…'}</main>;
  return (
    <main className="px-3 pt-0">
      {(err || msg) && <div className="fixed inset-x-3 bottom-3 z-20 mx-auto max-w-xl" role="status">{err ? <Notice kind="error">{err}</Notice> : <Notice kind="ok">{msg}</Notice>}</div>}
      <OrgView ps={ps} org={org} eco={eco} act={act} busy={busy} />
    </main>
  );
}
