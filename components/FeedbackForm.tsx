'use client';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { userErr } from '@/lib/hatalar';
import { FEEDBACK_QUESTIONS, FEEDBACK_TEXTS } from '@/lib/feedback';
import { Btn, Notice, cls, inputCls } from './ui';

/** Simülasyon sonu katılımcı değerlendirme formu (kişisel; aynı katılımcı sonradan güncelleyebilir). */
export default function FeedbackForm({ token, preview }: { token?: string; preview?: boolean }) {
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [learned, setLearned] = useState('');
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [editing, setEditing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ k: 'ok' | 'error'; t: string } | null>(null);

  useEffect(() => {
    if (!token) return;
    sb().rpc('get_feedback_state', { p_token: token }).then(({ data }) => {
      if (!data) return;
      setRatings(data.ratings || {}); setLearned(data.learned || ''); setComment(data.comment || '');
      if (data.submitted) { setSubmitted(true); setEditing(false); }
    });
  }, [token]);

  const send = async () => {
    if (preview) return setMsg({ k: 'ok', t: 'Önizleme: yanıtlar kaydedilmez.' });
    setBusy(true); setMsg(null);
    const { error } = await sb().rpc('participant_feedback', { p_token: token, p_ratings: ratings, p_learned: learned, p_comment: comment });
    setBusy(false);
    if (error) return setMsg({ k: 'error', t: userErr(error) });
    setSubmitted(true); setEditing(false); setMsg({ k: 'ok', t: 'Teşekkürler! Değerlendirmeniz kaydedildi.' });
  };

  return (
    <section id="degerlendirme" className="rounded-xl border-2 border-accent-500 bg-white p-4">
      <h3 className="text-lg font-semibold">Simülasyonu değerlendirin</h3>
      <p className="mt-1 text-sm text-muted">Yanıtlarınız kişiseldir ve yalnızca yöneticiler tarafından görülür. Gruplar arası karşılaştırma için grubunuz kaydedilir. Yaklaşık 2 dakika sürer.</p>
      {msg && <div className="mt-3"><Notice kind={msg.k}>{msg.t}</Notice></div>}
      {!editing ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-emerald-700">✓ Değerlendirmeniz alındı.</span>
          <Btn small kind="ghost" onClick={() => setEditing(true)}>Yanıtlarımı düzenle</Btn>
        </div>
      ) : (
        <div className="mt-4 space-y-5">
          {FEEDBACK_QUESTIONS.map((q, i) => (
            <fieldset key={q.key}>
              <legend className="text-[15px] font-medium">{i + 1}. {q.label}</legend>
              {q.note && <p className="text-xs text-muted">{q.note}</p>}
              <div className="mt-2 grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={q.label}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={ratings[q.key] === n}
                    onClick={() => setRatings({ ...ratings, [q.key]: n })}
                    className={cls('min-h-[44px] rounded-lg border-2 text-base font-semibold transition', ratings[q.key] === n ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white hover:border-brand-200')}>
                    {n}
                  </button>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-xs text-muted"><span>1 · {q.low}</span><span>5 · {q.high}</span></div>
            </fieldset>
          ))}
          <label className="block">
            <span className="text-[15px] font-medium">{FEEDBACK_QUESTIONS.length + 1}. {FEEDBACK_TEXTS.learned}</span>
            <textarea className={cls(inputCls, 'mt-2 min-h-[80px]')} maxLength={2000} value={learned} onChange={(e) => setLearned(e.target.value)} />
          </label>
          <label className="block">
            <span className="text-[15px] font-medium">{FEEDBACK_QUESTIONS.length + 2}. {FEEDBACK_TEXTS.comment}</span>
            <textarea className={cls(inputCls, 'mt-2 min-h-[100px]')} maxLength={4000} value={comment} onChange={(e) => setComment(e.target.value)} />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Btn disabled={busy || (!Object.keys(ratings).length && !learned.trim() && !comment.trim())} onClick={send}>{busy ? 'Gönderiliyor…' : submitted ? 'Güncelle' : 'Değerlendirmeyi gönder'}</Btn>
            <span className="text-xs text-muted">{Object.keys(ratings).length}/{FEEDBACK_QUESTIONS.length} soru yanıtlandı</span>
          </div>
        </div>
      )}
    </section>
  );
}
