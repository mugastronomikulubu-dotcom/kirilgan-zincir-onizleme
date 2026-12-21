'use client';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb, errText } from '@/lib/supabase';
import { ROLES, ROLE_COLORS } from '@/lib/types';
import { Btn, Notice, cls, inputCls } from '@/components/ui';
import { KzLogo, PartnerStrip } from '@/components/Brand';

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
  const [mode, setMode] = useState<'grup' | 'kod'>('grup');
  const [ocode, setOcode] = useState('');

  useEffect(() => {
    (async () => {
      const { data, error } = await sb().rpc('get_join_info', { p_slug: slug });
      if (error) { setErr(errText(error)); setInfo(null); return; }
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
    if (error) return setErr(errText(error));
    localStorage.setItem('kz_token_' + slug, data.token);
    router.replace(`/oyun/${slug}`);
  };

  // Tek kodla giriş: grup kodu (eski akış), alt sektör kodu veya lider kodu. Sunucu kodun türünü belirler.
  const joinByCode = async () => {
    setErr(''); setBusy(true);
    const { data, error } = await sb().rpc('join_by_code', { p_slug: slug, p_code: ocode, p_name: name });
    setBusy(false);
    if (error) return setErr(errText(error));
    if (data?.error) return setErr(String(data.error));
    if (data.kind === 'grup') { localStorage.setItem('kz_token_' + slug, data.token); router.replace(`/oyun/${slug}`); return; }
    localStorage.setItem(ORG_KEY + slug, data.token);
    // Alt sektör ve lider girişi ayrı da saklanır: aynı telefonda iki ekran arasında geçiş yapılabilir.
    localStorage.setItem((data.kind === 'lider' ? 'kz_org_lider_' : 'kz_org_alt_') + slug, data.token);
    router.replace(data.kind === 'lider' ? `/lider/${slug}` : `/alan/${slug}`);
  };

  if (info === undefined) return <main className="p-6 text-center text-muted">Yükleniyor…</main>;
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
    <main className="min-h-screen">
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-md items-center justify-center px-5 py-3"><KzLogo priority className="h-12" /></div>
    </header>
    <div className="mx-auto max-w-md space-y-5 p-5">
      <div>
        <div className="text-xs font-medium uppercase tracking-wider text-accent-700">Simülasyona katılım</div>
        <h1 className="mt-1 text-2xl font-bold">{info.simulation_name}</h1>
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-brand-50 p-1 text-sm" role="tablist">
        <button role="tab" aria-selected={mode === 'grup'} onClick={() => { setMode('grup'); setErr(''); }} className={cls('rounded-lg px-2 py-2 font-medium', mode === 'grup' ? 'bg-white shadow-sm' : 'text-muted')}>Rol ve grup kodu</button>
        <button role="tab" aria-selected={mode === 'kod'} onClick={() => { setMode('kod'); setErr(''); }} className={cls('rounded-lg px-2 py-2 font-medium', mode === 'kod' ? 'bg-white shadow-sm' : 'text-muted')}>Alt sektör / lider kodu</button>
      </div>
      {mode === 'kod' ? (
        <div className="space-y-3">
          <p className="text-sm text-muted">Size verilen kodu yazın. Kod alt sektörünüzü ya da lider ekranınızı otomatik olarak belirler.</p>
          <input aria-label="Giriş kodu" className={cls(inputCls, 'text-center font-mono text-xl uppercase tracking-widest')} placeholder="KOD" value={ocode}
            onChange={(e) => setOcode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
          <input aria-label="Adınız" className={inputCls} placeholder="Adınız (lider girişinde gerekmez)" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          {err && <Notice kind="error">{err}</Notice>}
          <div className="[&>button]:w-full"><Btn disabled={ocode.trim().length < 5 || busy} onClick={joinByCode}>{busy ? 'Giriş yapılıyor…' : 'Giriş yap'}</Btn></div>
        </div>
      ) : <>
      <div>
        <h2 className="mb-2 font-semibold">1. Rolünüzü seçin</h2>
        <div className="grid grid-cols-1 gap-2">
          {ROLES.map((r) => (
            <button key={r} onClick={() => setRole(r)}
              aria-pressed={role === r} className={cls('flex min-h-[52px] items-center gap-3 rounded-xl border-2 bg-white p-3 text-left transition', role === r ? 'border-brand-600 ring-2 ring-accent-100' : 'border-line hover:border-brand-200')}>
              <span className={cls('h-4 w-4 rounded-full', ROLE_COLORS[r])} />
              <span className="font-medium">{info.roles?.[r] || r}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <h2 className="font-semibold">2. Grup kodu ve adınız</h2>
        <input className={cls(inputCls, 'text-center font-mono text-xl uppercase tracking-widest')} placeholder="GRUP KODU" value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
        <input className={inputCls} placeholder="Adınız" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      <div className="[&>button]:w-full"><Btn disabled={!role || !code.trim() || !name.trim() || busy} onClick={join}>{busy ? 'Giriş yapılıyor…' : 'Gruba katıl'}</Btn></div>
      <p className="text-xs text-muted">Her grup en fazla 5 kişidir. Gruba ilk katılan kişi temsilci olur; yönetici değiştirebilir.</p>
      </>}
    </div>
    <footer className="mt-4 border-t border-line bg-white px-5 py-5"><PartnerStrip maxWidth={360} className="mx-auto" /></footer>
    </main>
  );
}
