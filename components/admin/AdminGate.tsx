'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { Btn, Field, Notice, inputCls } from '../ui';
import { KzLogo, PartnerStrip } from '../Brand';
import { ChainGraphic, Icon } from '../kimlik';

/** Yönetici giriş ve şifre ekranlarının ortak düzeni: solda kurumsal lacivert alan, sağda form. */
function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col bg-canvas md:flex-row">
      <aside className="kz-band flex flex-col items-center justify-center gap-6 px-6 py-8 text-white md:w-[44%] md:py-12">
        <Link href="/" aria-label="Kırılgan Zincir ana sayfa"><KzLogo priority variant="dikey" on="dark" className="h-40 md:h-56" /></Link>
        <ChainGraphic dark labels={false} className="hidden w-56 md:block" />
        <p className="max-w-xs text-center text-sm text-white/70">Yönetici paneli: simülasyonu kurun, aşamaları yönetin, kararları ve göstergeleri canlı izleyin.</p>
      </aside>
      <div className="flex flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-10">{children}</div>
        <footer className="border-t border-line bg-white px-5 py-5"><PartnerStrip maxWidth={380} className="mx-auto" /></footer>
      </div>
    </main>
  );
}

// Supabase Auth hata mesajlarının Türkçe karşılıkları (bilinmeyen mesaj olduğu gibi gösterilir)
export function authErrorTr(m: string): string {
  const s = (m || '').toLowerCase();
  if (s.includes('invalid login credentials')) return 'E-posta veya şifre hatalı.';
  if (s.includes('email not confirmed')) return 'E-posta adresiniz henüz onaylanmadı. Gelen kutunuzdaki bağlantıya tıklayın.';
  if (s.includes('rate limit') || s.includes('too many requests') || s.includes('for security purposes'))
    return 'Çok fazla deneme yapıldı veya e-posta gönderim sınırına ulaşıldı. Lütfen bir süre sonra tekrar deneyin.';
  if (s.includes('already registered') || s.includes('already been registered') || s.includes('user already exists'))
    return 'Bu e-posta adresiyle zaten bir hesap var. Giriş yapın veya şifrenizi sıfırlayın.';
  if (s.includes('signups not allowed') || s.includes('signup is disabled') || s.includes('signups are disabled'))
    return 'Yeni hesap oluşturma kapalı. Yönetici hesabı için sistem sorumlusuna başvurun.';
  if (s.includes('password should be') || s.includes('weak password')) return 'Şifre yeterince güçlü değil. En az 8 karakter kullanın.';
  if (s.includes('same password') || s.includes('should be different')) return 'Yeni şifre eskisinden farklı olmalı.';
  if (s.includes('unable to validate email') || s.includes('invalid email') || s.includes('email address') && s.includes('invalid'))
    return 'Geçerli bir e-posta adresi yazın.';
  if (s.includes('auth session missing') || s.includes('session not found') || s.includes('expired'))
    return 'Bağlantının süresi dolmuş veya geçersiz. Şifre sıfırlama bağlantısını yeniden isteyin.';
  if (s.includes('failed to fetch') || s.includes('network')) return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  return m;
}

// Yönetici hesabı oluşturulduktan sonra bu değişken "false" yapılarak "hesap oluştur" bağlantısı gizlenebilir.
// Varsayılan: açık (mevcut davranış). Supabase'de kaydı kapatmak ayrıca Auth ayarından yapılır.
const SIGNUP_VISIBLE = process.env.NEXT_PUBLIC_ADMIN_SIGNUP !== 'false';

export default function AdminGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'loading' | 'out' | 'notadmin' | 'ok'>('loading');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [msg, setMsg] = useState<{ k: 'error' | 'ok' | 'info'; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // Şifre sıfırlama bağlantısıyla gelindiğinde yeni şifre formu gösterilir
  const [recovery, setRecovery] = useState(false);
  const [pw2, setPw2] = useState('');

  const check = async () => {
    const { data } = await sb().auth.getSession();
    if (!data.session) return setState('out');
    const { data: ok } = await sb().rpc('claim_admin');
    setState(ok ? 'ok' : 'notadmin');
  };
  useEffect(() => {
    if (typeof window !== 'undefined' && /type=recovery/.test(window.location.hash)) setRecovery(true);
    check();
    const { data } = sb().auth.onAuthStateChange((ev) => {
      if (ev === 'PASSWORD_RECOVERY') { setRecovery(true); setMsg(null); return; }
      if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') check();
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async () => {
    setBusy(true); setMsg(null);
    const redirect = `${window.location.origin}/yonetici`;
    if (mode === 'login') {
      const { error } = await sb().auth.signInWithPassword({ email, password: pw });
      if (error) setMsg({ k: 'error', t: authErrorTr(error.message) });
    } else if (mode === 'signup') {
      if (pw.length < 8) { setBusy(false); return setMsg({ k: 'error', t: 'Şifre en az 8 karakter olmalı.' }); }
      const { data, error } = await sb().auth.signUp({ email, password: pw, options: { emailRedirectTo: redirect } });
      if (error) setMsg({ k: 'error', t: authErrorTr(error.message) });
      else if (!data.session) setMsg({ k: 'ok', t: 'Hesap oluşturuldu. E-postanıza gelen onay bağlantısına tıklayın, sonra buradan giriş yapın.' });
    } else {
      const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: redirect });
      setMsg(error ? { k: 'error', t: authErrorTr(error.message) } : { k: 'ok', t: 'Şifre sıfırlama bağlantısı e-postanıza gönderildi. Bağlantıya tıkladığınızda yeni şifrenizi belirleyebileceksiniz.' });
    }
    setBusy(false);
  };

  const saveNewPassword = async () => {
    setMsg(null);
    if (pw.length < 8) return setMsg({ k: 'error', t: 'Şifre en az 8 karakter olmalı.' });
    if (pw !== pw2) return setMsg({ k: 'error', t: 'Şifreler birbirini tutmuyor.' });
    setBusy(true);
    const { error } = await sb().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg({ k: 'error', t: authErrorTr(error.message) });
    setRecovery(false); setPw(''); setPw2('');
    if (typeof window !== 'undefined' && window.location.hash) history.replaceState(null, '', window.location.pathname + window.location.search);
    setMsg({ k: 'ok', t: 'Yeni şifreniz kaydedildi.' });
    check();
  };

  if (recovery) return (
    <AuthLayout>
        <div className="space-y-4 rounded-card border border-line bg-white p-6 shadow-card">
          <h1 className="font-display text-2xl font-bold">Yeni şifre belirleyin</h1>
          <Field label="Yeni şifre"><input className={inputCls} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
          <Field label="Yeni şifre (tekrar)"><input className={inputCls} type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" onKeyDown={(e) => e.key === 'Enter' && saveNewPassword()} /></Field>
          {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
          <div className="[&>button]:w-full"><Btn disabled={busy || !pw || !pw2} onClick={saveNewPassword}>{busy ? 'Kaydediliyor…' : 'Şifreyi kaydet'}</Btn></div>
        </div>
    </AuthLayout>
  );
  if (state === 'loading') return <div className="flex min-h-screen flex-col items-center justify-center gap-3 text-muted"><ChainGraphic labels={false} className="h-28 w-28" /><span className="text-sm">Yükleniyor…</span></div>;
  if (state === 'ok') return <>{children}</>;
  if (state === 'notadmin') return (
    <main className="mx-auto max-w-md space-y-4 p-6 pt-12">
      <KzLogo priority className="mx-auto h-16" />
      <Notice kind="warn">Bu hesap yönetici olarak tanımlı değil. Yalnızca yetkili e-posta adresi yönetici olabilir.</Notice>
      <Btn kind="ghost" onClick={() => sb().auth.signOut()}>Çıkış yap</Btn>
    </main>
  );
  return (
    <AuthLayout>
        <div className="space-y-4 rounded-card border border-line bg-white p-6 shadow-card">
          <div className="flex items-center gap-2.5"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><Icon name="kalkan" /></span>
            <div><div className="text-[11px] font-semibold uppercase tracking-wider text-accent-700">Kırılgan Zincir</div><h1 className="font-display text-2xl font-bold leading-tight">Yönetici {mode === 'login' ? 'girişi' : mode === 'signup' ? 'hesabı oluştur' : 'şifre sıfırlama'}</h1></div></div>
          <Field label="E-posta"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          {mode !== 'reset' && <Field label="Şifre"><input className={inputCls} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} onKeyDown={(e) => e.key === 'Enter' && submit()} /></Field>}
          {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
          <div className="[&>button]:w-full"><Btn disabled={busy || !email} onClick={submit}>{mode === 'login' ? 'Giriş yap' : mode === 'signup' ? 'Hesap oluştur' : 'Bağlantı gönder'}</Btn></div>
          <div className="flex flex-col gap-2 text-sm">
            {mode !== 'login' && <button className="text-left font-medium text-brand-600" onClick={() => setMode('login')}>Giriş yap</button>}
            {mode !== 'signup' && SIGNUP_VISIBLE && <button className="text-left font-medium text-brand-600" onClick={() => setMode('signup')}>İlk kez mi? Yönetici hesabı oluştur</button>}
            {mode !== 'reset' && <button className="text-left text-muted" onClick={() => setMode('reset')}>Şifremi unuttum</button>}
          </div>
        </div>
        <Link href="/" className="mt-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><Icon name="geri" className="h-4 w-4" />Ana sayfa</Link>
    </AuthLayout>
  );
}
