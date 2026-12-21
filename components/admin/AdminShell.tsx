'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { cls } from '../ui';
import { KzLogo } from '../Brand';

export type NavItem = { key: string; label: string; desc?: string; active?: boolean; href?: string; onClick?: () => void; badge?: number; group?: string };

function NavLink({ it, compact }: { it: NavItem; compact?: boolean }) {
  const c = cls(
    'flex items-center justify-between gap-2 rounded-lg text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
    compact ? 'whitespace-nowrap px-3 py-2' : 'w-full px-3 py-2 text-left',
    it.active ? 'bg-brand-700 font-semibold text-white shadow-sm ring-1 ring-inset ring-accent-500/40' : 'text-ink hover:bg-brand-50',
  );
  const inner = (
    <>
      <span className="min-w-0"><span className="block truncate">{it.label}</span>{!compact && it.desc && <span className={cls('block truncate text-[11px] font-normal', it.active ? 'text-white/70' : 'text-muted')} title={it.desc}>{it.desc}</span>}</span>
      {!!it.badge && <span className={cls('rounded-full px-1.5 text-xs font-semibold', it.active ? 'bg-white text-coral-700' : 'bg-coral-600 text-white')}>{it.badge}</span>}
    </>
  );
  return it.href
    ? <Link href={it.href} className={c} aria-current={it.active ? 'page' : undefined}>{inner}</Link>
    : <button type="button" onClick={it.onClick} className={c} aria-current={it.active ? 'page' : undefined}>{inner}</button>;
}

/** Yönetici düzeni: masaüstünde sol menü + üst başlık, mobilde üst çubuk + yatay menü. */
export default function AdminShell({ nav, title, titleExtra, actions, back, children }: {
  nav: NavItem[]; title: ReactNode; titleExtra?: ReactNode; actions?: ReactNode; back?: { href: string; label: string }; children: ReactNode;
}) {
  const [email, setEmail] = useState('');
  useEffect(() => { sb().auth.getSession().then(({ data }) => setEmail(data.session?.user.email || '')); }, []);
  const groups = Array.from(new Set(nav.map((n) => n.group || '')));

  return (
    <div className="min-h-screen md:flex">
      {/* Masaüstü sol menü */}
      <aside className="hidden w-72 flex-none flex-col border-r border-line bg-white md:sticky md:top-0 md:flex md:h-screen">
        <div className="kz-stripe h-1" />
        <Link href="/yonetici" className="block border-b border-line px-5 py-4" aria-label="Yönetici paneli ana sayfa">
          <KzLogo priority className="h-14" />
          <div className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-accent-700">Yönetici paneli</div>
        </Link>
        <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4" aria-label="Yönetici menüsü">
          {back && <Link href={back.href} className="block px-3 text-sm text-brand-500 hover:text-brand-700">← {back.label}</Link>}
          {groups.map((g) => (
            <div key={g} className="space-y-0.5">
              {g && <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{g}</div>}
              {nav.filter((n) => (n.group || '') === g).map((it) => <NavLink key={it.key} it={it} />)}
            </div>
          ))}
        </nav>
        <div className="border-t border-line px-5 py-3 text-sm">
          <div className="truncate text-muted" title={email}>{email || 'Yönetici'}</div>
          <button type="button" className="mt-1 font-medium text-brand-600 hover:text-brand-700" onClick={() => sb().auth.signOut()}>Çıkış yap</button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Mobil üst çubuk */}
        <div className="kz-stripe h-1 md:hidden" />
        <div className="flex items-center justify-between gap-2 border-b border-line bg-white px-4 py-2 md:hidden">
          <Link href="/yonetici" aria-label="Yönetici paneli ana sayfa"><KzLogo priority className="h-10" /></Link>
          <button type="button" className="text-sm font-medium text-brand-600" onClick={() => sb().auth.signOut()}>Çıkış</button>
        </div>

        <header className="sticky top-0 z-20 border-b border-line bg-white/95 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 md:px-6">
            <div className="flex min-w-0 items-center gap-3">
              {back && <Link href={back.href} className="text-sm text-brand-500 md:hidden">←</Link>}
              <h1 className="truncate font-display text-xl font-bold md:text-2xl">{title}</h1>
              {titleExtra}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
          {nav.length > 1 && (
            <nav className="flex gap-1 overflow-x-auto px-3 pb-2 md:hidden" aria-label="Yönetici menüsü">
              {nav.map((it) => <NavLink key={it.key} it={it} compact />)}
            </nav>
          )}
        </header>

        <main className="mx-auto max-w-7xl space-y-4 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
