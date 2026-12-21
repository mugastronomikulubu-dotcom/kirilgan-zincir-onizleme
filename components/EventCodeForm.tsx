'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from './kimlik';

/** Açılış ekranında QR okutamayan katılımcı için: etkinlik kodunu (QR altındaki 8 karakter) yazıp katılım sayfasına geçer. */
export default function EventCodeForm() {
  const router = useRouter();
  const [v, setV] = useState('');
  const slug = v.trim().toLowerCase().replace(/^.*\/k\//, '').replace(/[^a-z0-9-]/g, '');
  return (
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (slug.length >= 4) router.push(`/k/${slug}`); }}>
      <label className="sr-only" htmlFor="etkinlik-kodu">Etkinlik kodu</label>
      <input id="etkinlik-kodu" value={v} onChange={(e) => setV(e.target.value)} placeholder="Etkinlik kodu" autoComplete="off" autoCapitalize="none"
        className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-base font-medium tracking-wide focus:border-accent-600 focus:outline-none focus:ring-4 focus:ring-accent-100" />
      <button type="submit" disabled={slug.length < 4} aria-label="Katılım sayfasına geç"
        className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-accent-700 px-4 font-semibold text-white shadow-sm transition hover:bg-accent-800 disabled:opacity-40">
        Katıl <Icon name="ok" className="h-4 w-4" />
      </button>
    </form>
  );
}
