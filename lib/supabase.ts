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

export function useLiveRefresh(sessionId: string | null | undefined, refresh: () => void, pollMs = 5000) {
  const ref = useRef(refresh);
  ref.current = refresh;
  useEffect(() => {
    if (!sessionId) return;
    let t: any = null;
    const debounced = () => { clearTimeout(t); t = setTimeout(() => ref.current(), 150); };
    const ch = sb()
      .channel('sig-' + sessionId + '-' + Math.random().toString(36).slice(2))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'signals', filter: `session_id=eq.${sessionId}` }, debounced)
      .subscribe();
    const iv = setInterval(() => ref.current(), pollMs);
    const onVis = () => { if (document.visibilityState === 'visible') ref.current(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { sb().removeChannel(ch); clearInterval(iv); clearTimeout(t); document.removeEventListener('visibilitychange', onVis); };
  }, [sessionId, pollMs]);
}
