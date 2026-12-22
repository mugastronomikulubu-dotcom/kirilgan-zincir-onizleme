'use client';
// Beklenmeyen ekran hatası: katılımcıya teknik ileti yerine ne yapacağını anlatan metin gösterilir.
// Ham hata konsola [kz-hata] önekiyle yazılır; yönetici sayfalarında teknik ayrıntı ayrıca görünür (hata kaynağı gizlenmez).
import { useEffect } from 'react';

export default function Hata({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error('[kz-hata] ekran', error); }, [error]);
  const yonetici = typeof window !== 'undefined' && window.location.pathname.startsWith('/yonetici');
  return (
    <main className="flex min-h-[70vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-card border border-line bg-white p-6 text-center shadow-card">
        <div className="mx-auto mb-3 h-1 w-16 rounded-full kz-stripe" />
        <h1 className="font-display text-2xl font-bold">Ekran yüklenemedi</h1>
        <p className="mt-2 text-sm text-slate-700">Sayfa beklenmedik bir sorunla karşılaştı. Girişiniz ve verdiğiniz kararlar kaybolmaz. Lütfen yeniden deneyin; sorun sürerse görevliye başvurun.</p>
        <div className="mt-4 flex justify-center gap-2">
          <button type="button" onClick={reset} className="rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">Yeniden dene</button>
          <button type="button" onClick={() => window.location.reload()} className="rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink hover:bg-slate-50">Sayfayı yenile</button>
        </div>
        {yonetici && <p className="mt-4 break-words rounded-lg bg-slate-50 p-2 text-left font-mono text-[11px] text-slate-600">Teknik ayrıntı (yalnızca yönetici): {error.message}{error.digest ? ` · ${error.digest}` : ''}</p>}
      </div>
    </main>
  );
}
