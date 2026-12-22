'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb, useLiveRefresh } from '@/lib/supabase';
import { userErr } from '@/lib/hatalar';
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
    // Tek istekte iki durum (009f). İşlev yoksa (göç uygulanmamış veritabanı) eski iki çağrıya döner.
    let o: { data: any; error: any }, p: { data: any; error: any };
    const one = await sb().rpc('get_screen_state', { p_token: token });
    if (one.error && (one.error.code === 'PGRST202' || one.error.code === '42883' || /get_screen_state/.test(one.error.message || ''))) {
      [o, p] = await Promise.all([sb().rpc('get_org_state', { p_token: token }), sb().rpc('get_participant_state', { p_token: token })]);
    } else {
      o = { data: one.data?.org ?? null, error: one.error };
      p = { data: one.data?.ps ?? null, error: one.data && !one.data.ps ? { message: 'yok' } : null };
    }
    if (o.error) {
      if (/Oturum bulunamadı|yetki/i.test(o.error.message)) { localStorage.removeItem(KEY + slug); localStorage.removeItem((expect === 'lider' ? 'kz_org_lider_' : 'kz_org_alt_') + slug); setErr(userErr(o.error)); setOrg(null); setTimeout(() => router.replace(`/k/${slug}`), 2500); }
      else setErr(userErr(o.error));
      return;
    }
    if (o.data.kind !== expect) { router.replace(o.data.kind === 'lider' ? `/lider/${slug}` : `/alan/${slug}`); return; }
    setErr(''); setOrg(o.data); if (!p.error) setPs(p.data);
    fetch(`/api/seyirci/${encodeURIComponent(slug)}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.org) { setPub(j.org); setSrvEco(j.econ ?? null); } }).catch(() => {});
  }, [token, slug, expect, router]);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(ps?.session_id, load, 12000);
  const eco = useMemo(() => (srvEco ?? (pub ? orgEcon(pub) : null)), [srvEco, pub]);

  const act = async (rpc: string, args: Record<string, any>, ok: string) => {
    setBusy(true); setMsg(''); setErr('');
    const { error } = await sb().rpc(rpc, { p_token: token, ...args });
    setBusy(false);
    if (error) setErr(userErr(error)); else { setMsg(ok); setTimeout(() => setMsg(''), 3000); }
    load();
    return !error;
  };

  if (!org) return <main className="p-6 text-center text-slate-500">{err ? <Notice kind="error">{err}</Notice> : 'Yükleniyor…'}</main>;
  return (
    <main className="px-3 pt-0">
      {(err || msg) && <div className="kz-sheet fixed inset-x-3 bottom-[76px] z-40 mx-auto max-w-xl shadow-lift sm:bottom-4" role="status">{err ? <Notice kind="error">{err}</Notice> : <Notice kind="ok">{msg}</Notice>}</div>}
      <OrgView ps={ps} org={org} eco={eco} act={act} busy={busy} />
      <SwitchBar slug={slug} expect={expect} />
    </main>
  );
}

/** Alt sektör ↔ lider ekranı geçişi ve lider ekranından çıkış (aynı telefonda). */
function SwitchBar({ slug, expect }: { slug: string; expect: 'alt_sektor' | 'lider' }) {
  const router = useRouter();
  const [alt, setAlt] = useState<string | null>(null);
  const [lider, setLider] = useState<string | null>(null);
  useEffect(() => { setAlt(localStorage.getItem('kz_org_alt_' + slug)); setLider(localStorage.getItem('kz_org_lider_' + slug)); }, [slug]);
  const go = (tok: string, path: string) => { localStorage.setItem(KEY + slug, tok); router.replace(path); };
  const linkCls = 'text-sm font-medium text-brand-700 underline underline-offset-2';
  return (
    <div className="mx-auto mb-6 mt-2 flex max-w-3xl flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-line pt-3">
      {expect === 'alt_sektor' && (lider
        ? <button className={linkCls} onClick={() => go(lider, `/lider/${slug}`)}>Lider ekranıma geç</button>
        : <a className={linkCls} href={`/k/${slug}?lider=1`}>Lider seçildiyseniz lider kodunuzla girin</a>)}
      {expect === 'lider' && alt && <button className={linkCls} onClick={() => go(alt, `/alan/${slug}`)}>Alt sektör ekranıma dön</button>}
      {expect === 'lider' && (
        <button className="text-sm text-muted underline underline-offset-2" onClick={() => {
          localStorage.removeItem('kz_org_lider_' + slug);
          if (alt) go(alt, `/alan/${slug}`); else { localStorage.removeItem(KEY + slug); router.replace(`/k/${slug}?lider=1`); }
        }}>Lider ekranından çık</button>)}
    </div>
  );
}
