'use client';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { userErr } from '@/lib/hatalar';
import { ROLES, ROLE_COLORS } from '@/lib/types';
import { Btn, Notice, cls, inputCls } from '@/components/ui';
import { KzLogo, PartnerStrip } from '@/components/Brand';
import { ActorMark, ChainGraphic, Icon } from '@/components/kimlik';

const ORG_KEY = 'kz_org_token_';

export default function JoinPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const [info, setInfo] = useState<any>(undefined);
  const [role, setRole] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'grup' | 'kod'>('kod');
  const [ocode, setOcode] = useState('');

  useEffect(() => {
    (async () => {
      const { data, error } = await sb().rpc('get_join_info', { p_slug: slug });
      if (error) { setErr(userErr(error)); setInfo(null); return; }
      setInfo(data);
      const qs = new URLSearchParams(window.location.search);
      const q = qs.get('kod');
      // ?kod=… (QR/lider bağlantısı) ya da ?lider=1 ile gelindiyse kayıtlı girişe otomatik yönlendirme yapılmaz:
      // lider seçilen katılımcı aynı telefonda lider koduyla girebilmelidir.
      const force = q !== null || qs.get('lider') === '1';
      if (force) { setMode('kod'); if (q) setOcode(q.toUpperCase()); }
      const so = localStorage.getItem(ORG_KEY + slug);
      if (data && so && !force) {
        const { data: od, error: e3 } = await sb().rpc('get_org_state', { p_token: so });
        if (!e3 && od) { router.replace(od.kind === 'lider' ? `/lider/${slug}` : `/alan/${slug}`); return; }
        localStorage.removeItem(ORG_KEY + slug);
      }
      const saved = localStorage.getItem('kz_token_' + slug);
      if (data && saved && !force) {
        const { error: e2 } = await sb().rpc('get_participant_state', { p_token: saved });
        if (!e2) router.replace(`/oyun/${slug}`);
        else localStorage.removeItem('kz_token_' + slug);
      }
    })();
  }, [slug, router]);

  const join = async () => {
    setErr(''); setBusy(true);
    const { data, error } = await sb().rpc('join_session', { p_slug: slug, p_role: role, p_code: code, p_name: name });
    setBusy(false);
    if (error) return setErr(userErr(error));
    localStorage.setItem('kz_token_' + slug, data.token);
    router.replace(`/oyun/${slug}`);
  };

  // Tek kodla giriş: grup kodu (eski akış), alt sektör kodu veya lider kodu. Sunucu kodun türünü belirler.
  const joinByCode = async () => {
    setErr(''); setBusy(true);
    const { data, error } = await sb().rpc('join_by_code', { p_slug: slug, p_code: ocode, p_name: name });
    setBusy(false);
    if (error) return setErr(userErr(error));
    if (data?.error) return setErr(userErr(String(data.error), 'join_by_code'));
    if (data.kind === 'grup') { localStorage.setItem('kz_token_' + slug, data.token); router.replace(`/oyun/${slug}`); return; }
    localStorage.setItem(ORG_KEY + slug, data.token);
    // Alt sektör ve lider girişi ayrı da saklanır: aynı telefonda iki ekran arasında geçiş yapılabilir.
    localStorage.setItem((data.kind === 'lider' ? 'kz_org_lider_' : 'kz_org_alt_') + slug, data.token);
    router.replace(data.kind === 'lider' ? `/lider/${slug}` : `/alan/${slug}`);
  };

  if (info === undefined) return <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-muted"><ChainGraphic className="h-28 w-28" labels={false} /><span className="text-sm">Yükleniyor…</span></main>;
  if (!info) return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <KzLogo priority className="mx-auto h-16" />
      <Notice kind="warn">Bu bağlantı için şu anda yayında bir simülasyon yok. Lütfen yöneticiye danışın.</Notice>
    </main>
  );
  // Bitmiş oturum: yeni katılım alınmaz. Daha önce katılmış kişi (kayıtlı anahtarı geçerliyse) yukarıda
  // kendi ekranına yönlendirilir ve rapor ile geri bildirime erişmeye devam eder.
  if (info.finished) return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <KzLogo priority className="mx-auto h-16" />
      <h1 className="text-center text-xl font-bold">{info.simulation_name}</h1>
      <Notice kind="info">Bu simülasyon sona erdi; yeni katılım alınmıyor. Simülasyona bu cihazdan katıldıysanız sonuçlar ve değerlendirme formu için sayfa sizi otomatik olarak kendi ekranınıza yönlendirir.</Notice>
    </main>
  );

  return (
    <main className="flex min-h-screen flex-col bg-canvas">
    <div className="kz-stripe h-1" />
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-md items-center justify-center px-5 py-3"><KzLogo priority className="h-12" /></div>
    </header>
    <section className="kz-band kz-topo text-white">
      <div className="mx-auto flex max-w-md items-center gap-4 px-5 py-5">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-accent-200">Simülasyona katılım</div>
          <h1 className="mt-1 font-display text-2xl font-bold leading-tight">{info.simulation_name}</h1>
          <p className="mt-1 text-sm text-white/70">Size verilen kodla girin; ekranınız aktörünüze ve alt sektörünüze göre açılır.</p>
        </div>
        <ChainGraphic dark labels={false} className="h-20 w-20 flex-none" />
      </div>
    </section>
    <div className="mx-auto w-full max-w-md flex-1 space-y-5 p-5">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-white p-1 text-sm shadow-card ring-1 ring-line" role="tablist">
        <button role="tab" aria-selected={mode === 'kod'} onClick={() => { setMode('kod'); setErr(''); }} className={cls('min-h-[44px] rounded-lg px-2 py-2 font-semibold transition', mode === 'kod' ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink')}>Alt sektör / lider kodu</button>
        <button role="tab" aria-selected={mode === 'grup'} onClick={() => { setMode('grup'); setErr(''); }} className={cls('min-h-[44px] rounded-lg px-2 py-2 font-semibold transition', mode === 'grup' ? 'bg-brand-600 text-white' : 'text-muted hover:text-ink')}>Rol ve grup kodu</button>
      </div>
      {mode === 'kod' ? (
        <div className="space-y-3 rounded-card border border-line bg-white p-4 shadow-card">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-accent-50 text-accent-700"><Icon name="kilit" /></span>
            <p className="text-sm text-muted">Kartınızdaki kodu yazın. Kod sizi <b className="text-ink">alt sektör</b> ekranınıza ya da <b className="text-ink">lider</b> ekranına götürür.</p>
          </div>
          <input aria-label="Giriş kodu" className={cls(inputCls, 'h-14 text-center font-mono text-2xl uppercase tracking-[0.35em]')} placeholder="KOD" value={ocode}
            onChange={(e) => setOcode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
          <input aria-label="Adınız" className={inputCls} placeholder="Adınız (lider girişinde gerekmez)" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          {err && <Notice kind="error">{err}</Notice>}
          <Btn block disabled={ocode.trim().length < 5 || busy} onClick={joinByCode}>{busy ? 'Giriş yapılıyor…' : <>Giriş yap <Icon name="ok" className="h-4 w-4" /></>}</Btn>
        </div>
      ) : <>
      <div>
        <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white">1</span>Rolünüzü seçin</h2>
        <div className="grid grid-cols-1 gap-2">
          {ROLES.map((r) => (
            <button key={r} onClick={() => setRole(r)}
              aria-pressed={role === r} className={cls('flex min-h-[56px] items-center gap-3 rounded-xl border-2 bg-white p-2.5 text-left transition', role === r ? 'border-brand-600 shadow-card ring-4 ring-accent-100' : 'border-line hover:border-brand-200')}>
              <ActorMark role={r} />
              <span className="flex-1 font-semibold">{info.roles?.[r] || r}</span>
              {role === r && <Icon name="oy" className="h-5 w-5 text-brand-600" />}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white">2</span>Grup kodu ve adınız</h2>
        <input className={cls(inputCls, 'h-14 text-center font-mono text-xl uppercase tracking-widest')} placeholder="GRUP KODU" value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
        <input className={inputCls} placeholder="Adınız" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      <Btn block disabled={!role || !code.trim() || !name.trim() || busy} onClick={join}>{busy ? 'Giriş yapılıyor…' : 'Gruba katıl'}</Btn>
      <p className="text-xs text-muted">Her grup en fazla 5 kişidir. Gruba ilk katılan kişi temsilci olur; yönetici değiştirebilir.</p>
      </>}
    </div>
    <footer className="mt-4 border-t border-line bg-white px-5 py-5"><PartnerStrip maxWidth={360} className="mx-auto" /></footer>
    </main>
  );
}
