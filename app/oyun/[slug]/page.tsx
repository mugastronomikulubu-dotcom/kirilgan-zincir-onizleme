'use client';
import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb, useLiveRefresh } from '@/lib/supabase';
import { userErr } from '@/lib/hatalar';
import ParticipantView from '@/components/ParticipantView';
import FeedbackForm from '@/components/FeedbackForm';
import { Notice } from '@/components/ui';

export default function PlayPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<any>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem('kz_token_' + slug);
    if (!t) router.replace(`/k/${slug}`); else setToken(t);
  }, [slug, router]);

  const load = useCallback(async () => {
    if (!token) return;
    const { data, error } = await sb().rpc('get_participant_state', { p_token: token });
    if (error) {
      if (/Oturum bulunamadı/.test(error.message)) { localStorage.removeItem('kz_token_' + slug); router.replace(`/k/${slug}`); }
      else setErr(userErr(error));
      return;
    }
    setErr(''); setState(data);
  }, [token, slug, router]);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(state?.session_id, load, 12000);

  const act = async (fn: () => PromiseLike<{ error: any }>, ok: string) => {
    setBusy(true); setMsg('');
    const { error } = await fn();
    setBusy(false);
    if (error) setErr(userErr(error)); else { setMsg(ok); setTimeout(() => setMsg(''), 3000); }
    load();
  };

  if (!state) return <main className="p-6 text-center text-slate-500">{err ? <Notice kind="error">{err}</Notice> : 'Yükleniyor…'}</main>;
  return (
    <main className="px-3 pt-0">
      {(err || msg) && <div className="fixed inset-x-3 bottom-3 z-20 mx-auto max-w-xl">{err ? <Notice kind="error">{err}</Notice> : <Notice kind="ok">{msg}</Notice>}</div>}
      <ParticipantView state={state} busy={busy}
        feedbackSlot={state.feedback_open && token ? <FeedbackForm token={token} /> : null}
        onSubmit={(k) => act(() => sb().rpc('participant_submit', { p_token: token, p_option: k }), 'Kararınız gönderildi')}
        onRespond={(id, ap) => act(() => sb().rpc('participant_respond', { p_token: token, p_approval: id, p_approve: ap }), ap ? 'Onay verildi' : 'Talep reddedildi')} />
    </main>
  );
}
