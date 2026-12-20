'use client';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb, errText } from '@/lib/supabase';
import { ROLES, ROLE_COLORS } from '@/lib/types';
import { Btn, Notice, cls, inputCls } from '@/components/ui';
import { KzLogo, PartnerStrip } from '@/components/Brand';

export default function JoinPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const [info, setInfo] = useState<any>(undefined);
  const [role, setRole] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await sb().rpc('get_join_info', { p_slug: slug });
      if (error) { setErr(errText(error)); setInfo(null); return; }
      setInfo(data);
      const saved = localStorage.getItem('kz_token_' + slug);
      if (data && saved) {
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
    </div>
    <footer className="mt-4 border-t border-line bg-white px-5 py-5"><PartnerStrip maxWidth={360} className="mx-auto" /></footer>
    </main>
  );
}
