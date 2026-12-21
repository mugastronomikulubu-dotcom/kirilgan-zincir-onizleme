'use client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useRef } from 'react';

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true }, realtime: { params: { eventsPerSecond: 5 } } });
  }
  return client;
}

export function errText(e: any): string {
  const m = e?.message || String(e);
  return m.replace(/^.*?P0001:\s*/, '');
}

// Canlı yenileme: Realtime sinyali + yedek düzenli sorgu.
// Konferans yükü için (50+ ekran): sinyal gelince bütün ekranlar aynı anda değil, 0,3–1,8 sn içine yayılarak yenilenir;
// aynı anda yalnızca bir yenileme çalışır (süren yenileme varken gelen sinyal, bitince bir kez daha yeniler);
// sekme arka plandayken düzenli sorgu yapılmaz, öne gelince hemen yenilenir. Sunucu da sinyali oturum başına
// en çok 2 sn'de bir gönderir (009 migration); arada kalan değişiklikler zamanlanmış görevle en geç ~2 sn içinde bildirilir.
export function useLiveRefresh(sessionId: string | null | undefined, refresh: () => unknown, pollMs = 5000) {
  const ref = useRef(refresh);
  ref.current = refresh;
  useEffect(() => {
    if (!sessionId) return;
    let t: any = null;
    let running = false, again = false, last = 0, alive = true;
    const run = async () => {
      t = null;
      if (running) { again = true; return; }
      running = true;
      try { await ref.current(); } catch { /* ekran kendi hatasını gösterir */ }
      running = false; last = Date.now();
      if (again && alive) { again = false; if (!t) t = setTimeout(run, 400); }
    };
    const onSignal = () => { if (!t) t = setTimeout(run, 300 + Math.random() * 1500); };
    const ch = sb()
      .channel('sig-' + sessionId + '-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'signals', filter: `session_id=eq.${sessionId}` }, onSignal)
      .subscribe();
    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (Date.now() - last < pollMs * 0.6) return; // yakın zamanda sinyalle yenilendiyse atla
      run();
    }, pollMs + Math.round(Math.random() * 1000));
    const onVis = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; sb().removeChannel(ch); clearInterval(iv); clearTimeout(t); document.removeEventListener('visibilitychange', onVis); };
  }, [sessionId, pollMs]);
}
