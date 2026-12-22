'use client';
// Katılımcı ve lider deneyiminin yapı taşları: bilgi ipucu, adım izi, görev kartı, kaynak kartı,
// seçenek kartı, mesaj öğesi, karar süreci zaman çizelgesi, sekme çubuğu ve karşılama ekranı.
// Bu dosya yalnızca gösterim yapar; hiçbir sunucu çağrısı içermez.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cls } from '../ui';
import { Icon, ActorMark, ACTOR_BG, ACTOR_TEXT, ACTOR_SOFT, ChainGraphic, type IconName } from '../kimlik';
import { KzLogo } from '../Brand';
import { GLOSSARY, UNIT_GUIDE, ACTOR_GUIDE, MSG_GUIDE } from '@/lib/aktorler';
import type { Role } from '@/lib/types';

/* ------------------------------------------------------------ Bilgi ipucu */
/** Dokununca açılan kısa açıklama. Klavye ve ekran okuyucuyla kullanılabilir; dışarı tıklayınca kapanır. */
export function InfoTip({ text, label = 'Açıklama', className }: { text: ReactNode; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', h); document.addEventListener('keydown', k);
    return () => { document.removeEventListener('pointerdown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  return (
    <span ref={ref} className={cls('relative inline-flex align-middle', className)}>
      <button type="button" aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-accent-700 hover:bg-accent-50 focus-visible:ring-2 focus-visible:ring-accent-500">
        <Icon name="bilgi" className="h-4 w-4" />
      </button>
      {open && (
        <span id={id} role="note" className="kz-fade absolute left-1/2 top-7 z-40 w-64 max-w-[80vw] -translate-x-1/2 rounded-xl bg-brand-700 p-3 text-left text-[13px] font-normal normal-case leading-snug tracking-normal text-white shadow-lift">
          {text}
        </span>
      )}
    </span>
  );
}

/** Sözlükteki bir kavram: altı noktalı yazı + bilgi ipucu. */
export function Term({ k, children }: { k: keyof typeof GLOSSARY | string; children?: ReactNode }) {
  const t = GLOSSARY[k as string];
  return <span className="whitespace-nowrap">{children ?? k}{t && <InfoTip text={<><b className="block">{k}</b>{t}</>} label={`${k} nedir?`} />}</span>;
}

/** Birim ve yanında açıklaması. */
export function Unit({ u }: { u: string }) {
  const t = UNIT_GUIDE[u];
  return <span className="whitespace-nowrap">{u}{t && <InfoTip text={<><b>{u}</b>: {t}</>} label={`${u} birimi nedir?`} />}</span>;
}

/* ------------------------------------------------------------ Adım izi */
export type StepState = 'done' | 'current' | 'todo' | 'wait';
export interface Step { key: string; label: string; state: StepState; optional?: boolean; hint?: string }

/** Bu kriz aşamasında katılımcının yolculuğu: tamamlanan, şu anki ve sıradaki adımlar ayırt edilir. */
export function StepTrack({ steps, onPick, className }: { steps: Step[]; onPick?: (k: string) => void; className?: string }) {
  return (
    <ol className={cls('flex items-start', className)} aria-label="Bu aşamadaki adımlarınız">
      {steps.map((s, i) => {
        const done = s.state === 'done', cur = s.state === 'current' || s.state === 'wait';
        return (
          <li key={s.key} className="relative flex min-w-0 flex-1 flex-col items-center text-center">
            {i > 0 && <span aria-hidden className="absolute right-1/2 top-[15px] h-0.5 w-full bg-line"><span className={cls('block h-full', done || cur ? 'kz-grow bg-leaf-500' : 'bg-transparent')} style={{ animationDelay: `${i * 0.12}s` }} /></span>}
            <button type="button" disabled={!onPick} onClick={() => onPick?.(s.key)} aria-current={cur ? 'step' : undefined}
              className={cls('relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold transition',
                done ? 'bg-leaf-500 text-white' : cur ? 'bg-brand-600 text-white ring-4 ring-accent-100' : 'border-2 border-line bg-white text-muted',
                onPick && 'kz-press')}>
              {/* önceki sürümdeki nabız geri geldi; daha yumuşak ve yavaş, yalnızca sıradaki adımda */}
              {cur && s.state === 'current' && <span aria-hidden className="kz-ping absolute inset-0 rounded-full bg-accent-500/70" style={{ animationDuration: '2.2s' }} />}
              <span className="relative">{done ? <Icon name="oy" className="h-4 w-4" /> : s.state === 'wait' ? <Icon name="saat" className="h-4 w-4" /> : i + 1}</span>
            </button>
            <span className={cls('mt-1.5 px-0.5 text-[11px] font-semibold leading-tight sm:text-xs', cur ? 'text-ink' : done ? 'text-leaf-700' : 'text-muted')}>{s.label}</span>
            {s.optional && <span className="text-[10px] text-muted">isteğe bağlı</span>}
            <span className="sr-only">{done ? 'tamamlandı' : cur ? 'şu anki adım' : 'henüz başlamadı'}</span>
          </li>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------ Görev kartı */
export type TaskTone = 'brand' | 'wait' | 'approval' | 'done' | 'alert' | 'fail' | 'alt';
/** Durum türleri birbirinden ayrılır: işlem gerekiyor, bekleniyor, onay bekleniyor, tamamlandı, acil işlem, olumsuz sonuç. */
export const TONE: Record<TaskTone, { label: string; rail: string; chip: string; tile: string; icon: IconName }> = {
  brand: { label: 'İşlem gerekiyor', rail: 'bg-brand-600', chip: 'bg-brand-600 text-white', tile: 'bg-brand-50 text-brand-600', icon: 'ok' },
  alert: { label: 'Sıra sizde', rail: 'bg-accent-600', chip: 'bg-accent-600 text-white', tile: 'bg-accent-50 text-accent-700', icon: 'zil' },
  wait: { label: 'Bekleniyor', rail: 'bg-slate-400', chip: 'bg-slate-200 text-slate-700', tile: 'bg-slate-100 text-slate-600', icon: 'saat' },
  approval: { label: 'Onay bekleniyor', rail: 'bg-amber-500', chip: 'bg-amber-100 text-amber-900', tile: 'bg-amber-50 text-amber-700', icon: 'kilit' },
  done: { label: 'Tamamlandı', rail: 'bg-leaf-500', chip: 'bg-leaf-100 text-leaf-800', tile: 'bg-leaf-50 text-leaf-700', icon: 'oy' },
  alt: { label: 'Alternatif uygulandı', rail: 'bg-amber-500', chip: 'bg-amber-100 text-amber-900', tile: 'bg-amber-50 text-amber-700', icon: 'uyari' },
  fail: { label: 'Olumsuz sonuç', rail: 'bg-coral-600', chip: 'bg-coral-100 text-coral-800', tile: 'bg-coral-50 text-coral-700', icon: 'carpi' },
};
export function TaskHero({ icon, eyebrow = 'Şimdi yapmanız gereken', title, text, why, next, cta, onCta, tone = 'brand', children }: {
  icon: IconName; eyebrow?: string; title: string; text?: ReactNode; why?: ReactNode; next?: ReactNode; cta?: string; onCta?: () => void;
  tone?: TaskTone; children?: ReactNode;
}) {
  const t = TONE[tone];
  return (
    <section className="kz-fade relative overflow-hidden rounded-card border border-line bg-white shadow-card" aria-live="polite">
      <span aria-hidden className={cls('absolute inset-y-0 left-0 w-1.5', t.rail)} />
      <div className="p-4 pl-5 sm:p-5 sm:pl-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cls('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider', t.chip)}><Icon name={t.icon} className="h-3.5 w-3.5" />{t.label}</span>
          <span className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">{eyebrow}</span>
        </div>
        <div className="mt-2 flex items-start gap-3">
          <span className={cls('flex h-11 w-11 flex-none items-center justify-center rounded-xl', t.tile)}><Icon name={icon} className="h-6 w-6" /></span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[1.6rem] font-bold leading-tight text-ink">{title}</h2>
            {text && <p className="mt-1 text-[15px] text-slate-700">{text}</p>}
          </div>
        </div>
        {(why || next) && (
          <dl className="mt-3 grid gap-2 border-t border-line pt-3 text-sm sm:grid-cols-2">
            {why && <div><dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">Neden?</dt><dd className="mt-0.5 text-slate-800">{why}</dd></div>}
            {next && <div><dt className="text-[11px] font-semibold uppercase tracking-wider text-muted">Sonra ne olacak?</dt><dd className="mt-0.5 text-slate-800">{next}</dd></div>}
          </dl>
        )}
        {children}
        {cta && onCta && (
          <button type="button" onClick={onCta} className="kz-press mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 font-semibold text-white hover:bg-brand-700 sm:w-auto">
            {cta}<Icon name="ok" className="h-5 w-5" />
          </button>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ Bölüm kartı */
export function Panel({ title, eyebrow, icon, right, children, id, className, tone }: {
  title: ReactNode; eyebrow?: ReactNode; icon?: IconName; right?: ReactNode; children: ReactNode; id?: string; className?: string; tone?: 'plain' | 'soft';
}) {
  return (
    <section id={id} className={cls('scroll-mt-24 rounded-card border border-line p-4 shadow-card sm:p-5', tone === 'soft' ? 'bg-brand-50/60' : 'bg-white', className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-[1_1_14rem] items-center gap-2.5">
          {icon && <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-accent-50 text-accent-700"><Icon name={icon} /></span>}
          <div className="min-w-0">
            {eyebrow && <div className="text-[11px] font-semibold uppercase tracking-[.12em] text-accent-700">{eyebrow}</div>}
            <h2 className="font-display text-xl font-bold leading-tight text-ink">{title}</h2>
          </div>
        </div>
        {right && <div className="flex flex-none flex-wrap items-center gap-1.5">{right}</div>}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------ Durum hapı */
export function Pill({ tone = 'slate', icon, children, className }: { tone?: 'slate' | 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'brand'; icon?: IconName; children: ReactNode; className?: string }) {
  const t = {
    slate: 'bg-slate-100 text-slate-700', green: 'bg-leaf-50 text-leaf-700 ring-leaf-100', amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    red: 'bg-coral-50 text-coral-700 ring-coral-100', blue: 'bg-accent-50 text-accent-800 ring-accent-100', violet: 'bg-violet-50 text-violet-700 ring-violet-100', brand: 'bg-brand-600 text-white',
  }[tone];
  return <span className={cls('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-transparent', t, className)}>{icon && <Icon name={icon} className="h-3.5 w-3.5" />}{children}</span>;
}

/* ------------------------------------------------------------ Karar süreci zaman çizelgesi */
export interface TLStep { key: string; label: string; detail?: ReactNode; state: 'done' | 'current' | 'todo' | 'fail'; }
/** Ortak kararın nerede olduğunu gösterir: öneriler → oylama → iletim → onay → sonuç. */
export function DecisionTimeline({ steps }: { steps: TLStep[] }) {
  return (
    <ol className="relative space-y-0" aria-label="Karar süreci">
      {steps.map((s, i) => (
        <li key={s.key} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden className={cls('absolute left-[15px] top-8 h-[calc(100%-24px)] w-0.5', s.state === 'done' ? 'bg-leaf-500' : 'bg-line')} />}
          <span className={cls('relative z-10 flex h-8 w-8 flex-none items-center justify-center rounded-full',
            s.state === 'done' ? 'bg-leaf-500 text-white' : s.state === 'current' ? 'bg-brand-600 text-white ring-4 ring-accent-100' : s.state === 'fail' ? 'bg-coral-600 text-white' : 'border-2 border-line bg-white text-muted')}>
            <Icon name={s.state === 'done' ? 'oy' : s.state === 'fail' ? 'carpi' : s.state === 'current' ? 'saat' : 'hedef'} className="h-4 w-4" />
          </span>
          <div className="min-w-0 pt-1">
            <div className={cls('font-semibold leading-tight', s.state === 'todo' ? 'text-muted' : 'text-ink')}>{s.label}
              <span className="sr-only">: {s.state === 'done' ? 'tamamlandı' : s.state === 'current' ? 'şu anda burada' : s.state === 'fail' ? 'olumsuz' : 'henüz değil'}</span></div>
            {s.detail && <div className="mt-0.5 text-sm text-slate-600">{s.detail}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------ Mesaj */
const MSG_ICON: Record<string, IconName> = { gorus: 'mesaj', destek: 'oy', itiraz: 'carpi', talep: 'zil', mesaj: 'mesaj' };
const MSG_RING: Record<string, string> = {
  gorus: 'border-l-accent-600', destek: 'border-l-leaf-500', itiraz: 'border-l-coral-600', talep: 'border-l-amber-500', mesaj: 'border-l-slate-300',
};
const MSG_CHIP: Record<string, string> = {
  gorus: 'bg-accent-50 text-accent-800', destek: 'bg-leaf-50 text-leaf-700', itiraz: 'bg-coral-50 text-coral-700', talep: 'bg-amber-50 text-amber-800', mesaj: 'bg-slate-100 text-slate-700',
};
export function MsgKindChip({ kind }: { kind: string }) {
  return <span className={cls('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide', MSG_CHIP[kind] || MSG_CHIP.mesaj)}><Icon name={MSG_ICON[kind] || 'mesaj'} className="h-3 w-3" />{MSG_GUIDE[kind]?.label || 'Mesaj'}</span>;
}
export function MessageItem({ m, who, whoRole, mine, isLeaderMsg, to }: { m: any; who: string; whoRole?: string; mine?: boolean; isLeaderMsg?: boolean; to?: string }) {
  return (
    <li className={cls('kz-fade rounded-xl border border-line border-l-4 bg-white p-3', MSG_RING[m.kind] || MSG_RING.mesaj, mine && 'bg-brand-50/50')}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <MsgKindChip kind={m.kind} />
        {whoRole && <span className={cls('h-2 w-2 rounded-full', ACTOR_BG[whoRole])} aria-hidden />}
        <b className="text-ink">{who}</b>
        {isLeaderMsg && <Pill tone="red" icon="lider" className="!py-0 !text-[10px]">Lider</Pill>}
        {mine && <span className="text-muted">(siz)</span>}
        {to && <span className="text-muted">→ {to}</span>}
        <span className="ml-auto text-muted">{new Date(m.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>
      <p className="mt-1.5 whitespace-pre-line text-[15px] text-slate-800">{m.body}</p>
    </li>
  );
}

/* ------------------------------------------------------------ Sekme çubuğu */
export interface Tab { key: string; label: string; icon: IconName; badge?: number | 'dot' }
/** Mobilde altta sabit, masaüstünde üstte yapışkan sekme çubuğu. */
export function TabBar({ tabs, active, onChange }: { tabs: Tab[]; active: string; onChange: (k: string) => void }) {
  const items = (mobile: boolean) => tabs.map((t) => {
    const on = t.key === active;
    return (
      <button key={t.key} type="button" role="tab" aria-selected={on} aria-controls="kz-panel" id={`tab-${t.key}${mobile ? '-m' : ''}`} onClick={() => onChange(t.key)}
        className={cls('kz-press relative flex items-center justify-center font-semibold transition',
          mobile ? 'min-h-[56px] flex-1 flex-col gap-0.5 text-[11px]' : 'gap-2.5 rounded-full px-4 py-2 text-sm',
          on ? (mobile ? 'text-brand-600' : 'bg-brand-600 text-white shadow-sm') : mobile ? 'text-muted' : 'text-slate-600 hover:bg-brand-50')}>
        <span className="relative"><Icon name={t.icon} className={mobile ? 'h-6 w-6' : 'h-4 w-4'} />
          {t.badge ? <span className={cls('absolute -right-2 -top-1.5 flex items-center justify-center rounded-full bg-coral-600 text-[10px] font-bold leading-none text-white ring-2 ring-white', t.badge === 'dot' ? 'h-2.5 w-2.5 -right-0.5 -top-0.5' : 'h-[18px] min-w-[18px] px-1')}>{t.badge === 'dot' ? '' : t.badge}</span> : null}
        </span>
        <span>{t.label}</span>
        {mobile && on && <span aria-hidden className="absolute inset-x-5 top-0 h-[3px] rounded-b-full bg-accent-500" />}
      </button>
    );
  });
  return (
    <>
      <nav role="tablist" aria-label="Ekran bölümleri" className="sticky top-[57px] z-20 -mx-3 hidden border-b border-line bg-white/90 px-3 py-2 backdrop-blur sm:mx-0 sm:flex sm:flex-wrap sm:gap-1 sm:rounded-full sm:border sm:shadow-card md:top-[65px]">{items(false)}</nav>
      <nav role="tablist" aria-label="Ekran bölümleri" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_20px_-12px_rgb(0_20_48/0.25)] backdrop-blur sm:hidden">{items(true)}</nav>
    </>
  );
}

/* ------------------------------------------------------------ Karşılama */
/** İlk girişte gösterilen, role göre değişen üç adımlı karşılama. Daha sonra "Rolüm" düğmesiyle yeniden açılır. */
export function Welcome({ role, roleName, subsector, leaderName, isLeader, simName, responsibilities, need, names, onClose }: {
  role: Role; roleName: string; subsector?: string; leaderName?: string | null; isLeader: boolean; simName?: string; responsibilities?: string;
  need?: { required: number; eligible: number } | null; names: Record<string, string>; onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const g = ACTOR_GUIDE[role];
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus(); }, [step]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  const flow = isLeader
    ? [['Krizi okuyun', 'Ne olduğunu ve ana aktörünüzü nasıl etkilediğini anlayın.'], ['Önerileri toplayın', 'Alt sektörler hangi seçeneği neden önerdi?'], ['Taslak açın', 'Önerilere ve itirazlara bakarak ortak karar taslağı açın.'], ['Destek toplayın, iletin', `En az ${need?.required ?? '…'} alt sektör desteklerse kararı iletirsiniz.`], ['Sonucu görün', 'Karar zincire uygulanır; gerekirse diğer aktörler onaylar.']]
    : [['Krizi incele', 'Ne oldu, hangi kaynak azaldı, seni nasıl etkiliyor?'], ['Seçenekleri değerlendir', 'Her kararın artısını, eksisini ve kimi etkilediğini gör.'], ['Önerini ver', 'Alt sektörün için en uygun seçeneği gerekçesiyle öner.'], ['Müzakereye katıl', 'Görüş, itiraz ya da talebini yaz; diğerlerini oku.'], ['Taslağa oy ver', 'Lider bir taslak açınca destekle ya da karşı çık.'], ['Sonucu gör', 'Kararın uygulanıp uygulanmadığını ve etkisini izle.']];
  const pages = [
    <div key="0" className="kz-fade">
      <div className="mx-auto w-40 sm:w-48"><ChainGraphic labels={false} /></div>
      <h2 id="kz-welcome-title" className="mt-2 text-center font-display text-3xl font-bold leading-tight">Kırılgan Zincir'e hoş geldin</h2>
      <p className="mx-auto mt-2 max-w-md text-center text-[15px] text-slate-700">Gıda bu simülasyonun başlangıç noktası; ama zincir enerjiye, suya, tarıma, lojistiğe, ekonomiye ve kamu politikasına uzanıyor. Beş aktör bu zinciri birlikte taşıyor: <b>Üretici, Tedarikçi, Gıda İşletmesi, Kamu ve Tüketici</b>. İklim kaynaklı krizler zinciri zorlayacak; ortak kararlarla zincirin kopmamasını sağlamaya çalışacaksınız.</p>
      <p className="mx-auto mt-2 max-w-md text-center text-sm text-muted">Doğru tek bir cevap yok. Her kararın bir bedeli ve başkalarına etkisi var.</p>
    </div>,
    <div key="1" className="kz-fade">
      <div className="flex items-center gap-3"><ActorMark role={role} size="lg" /><div><div className={cls('text-xs font-bold uppercase tracking-[.14em]', ACTOR_TEXT[role])}>Senin aktörün</div><h2 id="kz-welcome-title" className="font-display text-3xl font-bold leading-none">{roleName}{isLeader && ' · Lider'}</h2></div></div>
      <p className="mt-3 text-[17px] font-medium leading-snug text-ink">Sen bu simülasyonda <b>{roleName}</b> aktörünün {isLeader ? <b>lideri</b> : 'bir parçasısın'}{subsector && !isLeader ? <>; alt sektörün <b>{subsector}</b></> : ''}.</p>
      <p className="mt-2 text-[15px] text-slate-700">{g.mission}</p>
      <div className={cls('mt-3 rounded-xl p-3 text-sm', ACTOR_SOFT[role])}><b>Zincirdeki yerin:</b> {g.place}{responsibilities && <><br /><b>Sorumluluk alanları:</b> {responsibilities}</>}</div>
      <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <div className="rounded-xl border border-line p-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-muted">Kararların en çok etkiler</div><div className="mt-1 flex flex-wrap gap-1.5">{g.affects.map((r) => <span key={r} className="inline-flex items-center gap-1"><ActorMark role={r} size="sm" />{names[r]}</span>)}</div></div>
        <div className="rounded-xl border border-line p-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-muted">En çok bağımlı olduğun</div><div className="mt-1 flex flex-wrap gap-1.5">{g.dependsOn.map((r) => <span key={r} className="inline-flex items-center gap-1"><ActorMark role={r} size="sm" />{names[r]}</span>)}</div></div>
      </div>
      {!isLeader && <p className="mt-3 text-sm text-slate-700"><Icon name="lider" className="mr-1 inline h-4 w-4 align-[-3px] text-coral-600" />{leaderName ? <>Aktörünün lideri <b>{leaderName}</b>. Lider tek başına karar veremez; ortak karar için alt sektörlerin desteği gerekir.</> : 'Aktörünün lideri simülasyon başında seçilecek. Lider tek başına karar veremez.'}</p>}
      {isLeader && <p className="mt-3 rounded-xl border-l-4 border-coral-500 bg-coral-50 p-3 text-sm text-slate-800"><b>Liderin sorumluluğu:</b> alt sektörlerin önerilerini dinlemek, ortak bir taslak hazırlamak ve en az <b>{need?.required ?? '…'}</b> / {need?.eligible ?? '…'} alt sektörün desteğini almadan kararı iletmemek.</p>}
    </div>,
    <div key="2" className="kz-fade">
      <div className="text-xs font-bold uppercase tracking-[.14em] text-accent-700">Simülasyon nasıl ilerler?</div>
      <h2 id="kz-welcome-title" className="font-display text-3xl font-bold leading-tight">Her krizde aynı adımlar</h2>
      <p className="mt-1 text-sm text-slate-700">Kısa bir başlangıç bilgilendirmesinin ardından krizler sırayla gelir. Kaç kriz yaşanacağı baştan belli değildir: yönetici gidişata göre yeni aşama ekleyebilir ve simülasyonu yalnızca o sonlandırır. Aşama değişince ekranın kendiliğinden güncellenir. Her krizde:</p>
      <ol className="mt-3 space-y-2">{flow.map(([t, d], i) => (
        <li key={i} className="flex gap-3"><span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span><div><b className="text-ink">{t}</b><p className="text-sm text-slate-600">{d}</p></div></li>
      ))}</ol>
      <p className="mt-3 rounded-xl bg-accent-50 p-3 text-sm text-slate-800"><b>Senden beklenen:</b> önerini gerekçesiyle vermek, diğer aktörlerin ihtiyaçlarını dinlemek, itirazlarını açıkça yazmak ve süre bitmeden oy vermek. Ekranın üstündeki <b>“Şimdi yapmanız gereken”</b> kartı her an sıradaki işi gösterir.</p>
    </div>,
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-900/60 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="kz-welcome-title">
      <div className="kz-sheet max-h-[100dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white shadow-lift sm:rounded-3xl">
        <div className="kz-stripe h-1.5" />
        <div className="flex items-center justify-between px-5 pt-4">
          <KzLogo className="h-9" />
          <button ref={closeRef} type="button" onClick={onClose} className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted hover:bg-slate-100">Atla</button>
        </div>
        <div className="px-5 pb-4 pt-3 sm:px-7">{pages[step]}</div>
        <div className="sticky bottom-0 flex items-center gap-3 border-t border-line bg-white px-5 py-3 sm:px-7">
          <div className="flex gap-1.5" aria-label={`Adım ${step + 1} / 3`}>{[0, 1, 2].map((i) => <span key={i} className={cls('h-2 rounded-full transition-all', i === step ? 'w-6 bg-brand-600' : 'w-2 bg-line')} />)}</div>
          <div className="ml-auto flex gap-2">
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="kz-press min-h-[48px] rounded-xl px-4 font-semibold text-brand-600 hover:bg-brand-50">Geri</button>}
            {step < 2 ? <button type="button" onClick={() => setStep(step + 1)} className="kz-press inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand-600 px-5 font-semibold text-white">İleri<Icon name="ok" /></button>
              : <button type="button" onClick={onClose} className="kz-press inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-leaf-600 px-5 font-semibold text-white">Başlayalım<Icon name="ok" /></button>}
          </div>
        </div>
        {simName && <div className="px-5 pb-3 text-center text-[11px] text-muted sm:px-7">{simName}</div>}
      </div>
    </div>
  );
}
