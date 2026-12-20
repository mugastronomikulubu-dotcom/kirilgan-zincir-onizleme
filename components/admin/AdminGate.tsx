'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { Btn, Field, Notice, inputCls } from '../ui';
import { KzLogo, PartnerStrip } from '../Brand';

export default function AdminGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'loading' | 'out' | 'notadmin' | 'ok'>('loading');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [msg, setMsg] = useState<{ k: 'error' | 'ok' | 'info'; t: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    const { data } = await sb().auth.getSession();
    if (!data.session) return setState('out');
    const { data: ok } = await sb().rpc('claim_admin');
    setState(ok ? 'ok' : 'notadmin');
  };
  useEffect(() => {
    check();
    const { data } = sb().auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') check(); });
    return () => data.subscription.unsubscribe();
  }, []);

  const submit = async () => {
    setBusy(true); setMsg(null);
    const redirect = `${window.location.origin}/yonetici`;
    if (mode === 'login') {
      const { error } = await sb().auth.signInWithPassword({ email, password: pw });
      if (error) setMsg({ k: 'error', t: error.message === 'Invalid login credentials' ? 'E-posta veya şifre hatalı.' : error.message === 'Email not confirmed' ? 'E-posta adresiniz henüz onaylanmadı. Gelen kutunuzdaki bağlantıya tıklayın.' : error.message });
    } else if (mode === 'signup') {
      if (pw.length < 8) { setBusy(false); return setMsg({ k: 'error', t: 'Şifre en az 8 karakter olmalı.' }); }
      const { data, error } = await sb().auth.signUp({ email, password: pw, options: { emailRedirectTo: redirect } });
      if (error) setMsg({ k: 'error', t: error.message });
      else if (!data.session) setMsg({ k: 'ok', t: 'Hesap oluşturuldu. E-postanıza gelen onay bağlantısına tıklayın, sonra buradan giriş yapın.' });
    } else {
      const { error } = await sb().auth.resetPasswordForEmail(email, { redirectTo: redirect });
      setMsg(error ? { k: 'error', t: error.message } : { k: 'ok', t: 'Şifre sıfırlama bağlantısı e-postanıza gönderildi.' });
    }
    setBusy(false);
  };

  if (state === 'loading') return <div className="p-8 text-center text-slate-500">Yükleniyor…</div>;
  if (state === 'ok') return <>{children}</>;
  if (state === 'notadmin') return (
    <main className="mx-auto max-w-md space-y-4 p-6 pt-12">
      <KzLogo priority className="mx-auto h-16" />
      <Notice kind="warn">Bu hesap yönetici olarak tanımlı değil. Yalnızca yetkili e-posta adresi yönetici olabilir.</Notice>
      <Btn kind="ghost" onClick={() => sb().auth.signOut()}>Çıkış yap</Btn>
    </main>
  );
  return (
    <main className="flex min-h-screen flex-col">
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-10">
        <div className="space-y-4 rounded-card border border-line bg-white p-6">
          <Link href="/" aria-label="Kırılgan Zincir ana sayfa"><KzLogo priority className="mx-auto h-16" /></Link>
          <h1 className="text-center text-xl font-bold">Yönetici {mode === 'login' ? 'girişi' : mode === 'signup' ? 'hesabı oluştur' : 'şifre sıfırlama'}</h1>
          <Field label="E-posta"><input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          {mode !== 'reset' && <Field label="Şifre"><input className={inputCls} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} onKeyDown={(e) => e.key === 'Enter' && submit()} /></Field>}
          {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
          <div className="[&>button]:w-full"><Btn disabled={busy || !email} onClick={submit}>{mode === 'login' ? 'Giriş yap' : mode === 'signup' ? 'Hesap oluştur' : 'Bağlantı gönder'}</Btn></div>
          <div className="flex flex-col gap-2 text-sm">
            {mode !== 'login' && <button className="text-left font-medium text-brand-600" onClick={() => setMode('login')}>Giriş yap</button>}
            {mode !== 'signup' && <button className="text-left font-medium text-brand-600" onClick={() => setMode('signup')}>İlk kez mi? Yönetici hesabı oluştur</button>}
            {mode !== 'reset' && <button className="text-left text-muted" onClick={() => setMode('reset')}>Şifremi unuttum</button>}
          </div>
        </div>
      </div>
      <footer className="border-t border-line bg-white px-5 py-5"><PartnerStrip maxWidth={380} className="mx-auto" /></footer>
    </main>
  );
}
