'use client';
import { use, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { userErr } from '@/lib/hatalar';
import { ROLES, ROLE_COLORS } from '@/lib/types';
import { Btn, Notice, cls, inputCls } from '@/components/ui';
import { KzLogo, PartnerStrip } from '@/components/Brand';
import { ActorMark, ChainGraphic, Icon } from '@/components/kimlik';
import { GirisSahnesi } from '@/components/GirisSahnesi';
import { CanliZincir } from '@/components/CanliZincir';
import { TANIM } from '@/lib/metinler';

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
  // Bilgi durumları (yayında simülasyon yok / simülasyon bitti) giriş ekranıyla aynı lacivert sahnede gösterilir.
  const durum = (baslik: string | null, metin: ReactNode, kind: 'warn' | 'info') => (
    <main className="flex min-h-screen flex-col bg-brand-700 text-white">
      <div className="kz-stripe h-1" />
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 py-8 sm:py-12">
        <KzLogo priority on="dark" className="h-12 w-auto self-start sm:h-14" />
        <GirisSahnesi etiket={false} className="mx-auto mt-8 w-full max-w-md opacity-80" />
        {baslik && <h1 className="mt-6 font-display text-3xl font-bold leading-tight">{baslik}</h1>}
        <div className="mt-4 rounded-[20px] bg-white p-5 text-ink shadow-lift"><Notice kind={kind}>{metin}</Notice></div>
      </div>
      <footer className="border-t border-line bg-white px-5 py-5"><PartnerStrip maxWidth={380} className="mx-auto" /></footer>
    </main>
  );
  if (!info) return durum(null, 'Bu bağlantı için şu anda yayında bir simülasyon yok. Bağlantıyı ya da QR kodunu kontrol edin; sorun sürerse görevliye başvurun.', 'warn');
  // Bitmiş oturum: yeni katılım alınmaz. Daha önce katılmış kişi (kayıtlı anahtarı geçerliyse) yukarıda
  // kendi ekranına yönlendirilir ve rapor ile geri bildirime erişmeye devam eder.
  if (info.finished) return durum(info.simulation_name, 'Bu simülasyon sona erdi; yeni katılım alınmıyor. Simülasyona bu cihazdan katıldıysanız sonuçlar ve değerlendirme formu için sayfa sizi otomatik olarak kendi ekranınıza yönlendirir.', 'info');

  const grupForm = (
    <div className="space-y-4">
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink">Rolünüz</legend>
        <div className="grid grid-cols-1 gap-2">
          {ROLES.map((r) => (
            <button key={r} type="button" onClick={() => setRole(r)}
              aria-pressed={role === r} className={cls('flex min-h-[52px] items-center gap-3 rounded-xl border-2 bg-white p-2 text-left transition', role === r ? 'border-brand-600 ring-4 ring-accent-100' : 'border-line hover:border-brand-200')}>
              <ActorMark role={r} />
              <span className="flex-1 font-semibold">{info.roles?.[r] || r}</span>
              {role === r && <Icon name="oy" className="h-5 w-5 text-brand-600" />}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-ink">Grup kodu</span>
        <input className={cls(inputCls, 'h-14 text-center font-mono text-xl uppercase tracking-widest')} value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" autoComplete="off" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-ink">Adınız</span>
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
      </label>
      {err && <Notice kind="error">{err}</Notice>}
      <Btn block disabled={!role || !code.trim() || !name.trim() || busy} onClick={join}>{busy ? 'Giriş yapılıyor…' : 'Gruba katıl'}</Btn>
      <p className="text-xs text-muted">Her grup en fazla 5 kişidir. Gruba ilk katılan kişi temsilci olur; yönetici değiştirebilir.</p>
    </div>
  );

  const kodForm = (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ocode.trim().length >= 5 && !busy) joinByCode(); }}>
      <ol className="grid grid-cols-3 gap-2 text-[13px] leading-snug" aria-label="Katılım adımları">
        {['Kartınızdaki kodu yazın', 'Adınızı ekleyin', 'Ekranınız açılır'].map((t, i) => {
          // Yazdıkça ilerleyen adım göstergesi: tamamlanan adımın çizgisi dolar, sıradaki adım vurgulanır.
          const adim = ocode.trim().length < 5 ? 0 : name.trim() ? 2 : 1;
          const durum = i < adim ? 'bitti' : i === adim ? 'sirada' : 'bekliyor';
          return (
            <li key={t} aria-current={durum === 'sirada' ? 'step' : undefined} className={cls('relative flex flex-col gap-1.5 pt-2.5 transition-colors duration-500', durum === 'bekliyor' ? 'text-slate-400' : 'text-slate-700')}>
              <span aria-hidden className="absolute inset-x-0 top-0 h-[3px] overflow-hidden rounded-full bg-line">
                <span className={cls('block h-full origin-left rounded-full transition-transform duration-700 ease-out', durum === 'bitti' ? 'scale-x-100 bg-leaf-500' : durum === 'sirada' ? 'scale-x-100 bg-accent-500' : 'scale-x-0 bg-accent-500')} />
              </span>
              <span className={cls('font-display text-lg font-bold leading-none transition-colors duration-500', durum === 'bitti' ? 'text-leaf-600' : durum === 'sirada' ? 'text-brand-600' : 'text-slate-400')}>{durum === 'bitti' ? '✓' : i + 1}</span>{t}
            </li>
          );
        })}
      </ol>
      <div>
        <label htmlFor="giris-kodu" className="mb-1 block text-sm font-semibold text-ink">Giriş kodu</label>
        <input id="giris-kodu" className={cls(inputCls, '!h-16 text-center font-mono !text-[26px] font-semibold uppercase tracking-[0.3em]')} value={ocode} aria-describedby="kod-ipucu"
          onChange={(e) => setOcode(e.target.value.toUpperCase().replace(/\s/g, ''))} autoCapitalize="characters" autoComplete="off" spellCheck={false} inputMode="text" />
        <p id="kod-ipucu" className="mt-1 text-xs text-muted">Katılım kartınızda yazan harf ve rakamlar. Lider seçildiyseniz lider kodunuzu da buraya yazın.</p>
      </div>
      <div>
        <label htmlFor="giris-ad" className="mb-1 block text-sm font-semibold text-ink">Adınız</label>
        <input id="giris-ad" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-describedby="ad-ipucu" autoComplete="name" />
        <p id="ad-ipucu" className="mt-1 text-xs text-muted">Ekranlarda bu adla görünürsünüz. Lider kodu ile girerken boş bırakabilirsiniz.</p>
      </div>
      {err && <Notice kind="error">{err}</Notice>}
      <Btn block type="submit" disabled={ocode.trim().length < 5 || busy}>{busy ? 'Giriş yapılıyor…' : 'Giriş yap'}</Btn>
    </form>
  );

  return (
    <main className="relative isolate flex min-h-screen flex-col bg-[#001430] text-white">
      <div className="kz-stripe h-1" />
      <div className="relative isolate flex flex-1 flex-col">
      {/* Canlı zincir sahnesi: masaüstünde tüm sayfanın arkasında, mobilde üst bölümde */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[86svh] lg:inset-0 lg:h-auto">
        <div className="kz-topo absolute inset-0 opacity-50" style={{ WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, transparent 110px, #000 260px)', maskImage: 'linear-gradient(to bottom, transparent 0, transparent 110px, #000 260px)' }} />
        <CanliZincir className="absolute inset-0 h-full w-full" ayar={{ zincirY: 0.74, x0: 0.12, x1: 0.5 }} mobilAyar={{ zincirY: 0.575, x0: 0.17, x1: 0.83 }} />
        <div className="absolute inset-x-0 top-0 h-[46%] bg-gradient-to-b from-[#001430] via-[#001430]/85 to-transparent lg:w-[62%]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-[1320px] flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-12 lg:px-10 xl:px-14">
        {/* Sahne metni */}
        <section className="flex min-h-[60svh] flex-col px-5 pt-5 sm:px-10 sm:pt-8 lg:min-h-0 lg:px-0 lg:pb-10">
          {/* Negatif logo yalnızca düz #001430 yüzeyde: doku ve perde logonun altına girmez. */}
          <div className="kz-rise self-start"><KzLogo priority on="dark" className="h-12 w-auto sm:h-14" /></div>
          <div className="mt-8 max-w-2xl lg:mt-16">
            <p className="kz-rise inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[.06] px-3.5 py-1 text-[13px] font-semibold text-accent-200 backdrop-blur" style={{ animationDelay: '.08s' }}>
              <span className="relative flex h-2 w-2"><span className="kz-ping absolute inset-0 rounded-full bg-leaf-500" style={{ animationDuration: '2.4s' }} /><span className="relative h-2 w-2 rounded-full bg-leaf-500" /></span>
              {TANIM[0].toLocaleUpperCase('tr-TR') + TANIM.slice(1)}
            </p>
            <h1 className="kz-rise mt-4 font-display text-[clamp(2.4rem,5.6vw,4.6rem)] font-bold leading-[.98]" style={{ animationDelay: '.16s' }}>{info.simulation_name}</h1>
            <p className="kz-rise mt-4 max-w-xl text-[16px] leading-relaxed text-white/80 sm:text-[17px]" style={{ animationDelay: '.26s' }}>Katılım kartınızdaki kodla girin. Ekranınız ana aktörünüze ve alt sektörünüze göre açılır; her krizde ne yapmanız gerektiği orada yazar.</p>
          </div>
        </section>

        {/* Giriş kartı: sahnenin üzerinde yüzer */}
        <section aria-labelledby="giris-baslik" className="relative z-10 px-3 pb-8 sm:px-10 lg:flex lg:flex-col lg:justify-center lg:px-0 lg:py-10">
          <div className="kz-rise mx-auto w-full max-w-md rounded-[32px] bg-white p-6 text-ink shadow-[0_30px_80px_-20px_rgba(0,0,0,.55)] ring-1 ring-white/10 sm:p-8 lg:max-w-none" style={{ animationDelay: '.35s' }}>
            <div className="flex items-center gap-3">
              {/* Önceki sürümdeki hareketli zincir amblemi (nabız, akış, kırılgan halka) */}
              <ChainGraphic labels={false} className="h-[72px] w-[72px] flex-none sm:h-20 sm:w-20" />
              <div>
                <h2 id="giris-baslik" className="font-display text-[30px] font-bold leading-tight">Simülasyona katılın</h2>
                <p className="text-sm text-muted">{mode === 'kod' ? 'Alt sektör ya da lider kodunuzla girin.' : 'Grup kartı dağıtıldıysa rolünüzü seçip grup kodunuzu yazın.'}</p>
              </div>
            </div>
            <div className="mt-6">{mode === 'kod' ? kodForm : grupForm}</div>
            <div className="mt-5 border-t border-line pt-4 text-sm">
              <button type="button" onClick={() => { setMode(mode === 'kod' ? 'grup' : 'kod'); setErr(''); }} className="font-semibold text-brand-600 underline underline-offset-4 hover:text-brand-700">
                {mode === 'kod' ? 'Kartınızda grup kodu mu var? Rol ve grup koduyla katılın' : 'Alt sektör ya da lider koduyla katılın'}
              </button>
              <p className="mt-2 text-xs text-muted">Kodunuz yoksa ya da çalışmıyorsa salondaki görevliye başvurun.</p>
            </div>
          </div>
        </section>
      </div>
      </div>
      <footer className="relative border-t border-line bg-white px-5 py-5"><PartnerStrip maxWidth={380} className="mx-auto" /></footer>
    </main>
  );
}
