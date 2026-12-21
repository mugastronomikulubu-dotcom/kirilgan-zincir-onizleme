-- 009: Konferans kapasitesi (50+ eşzamanlı katılımcı)
-- Ölçülen sorunlar (21.12.2026, test projesi):
--   * Her yazma işlemi oturumun tek `signals` satırını işlem sonuna kadar kilitliyor; eşzamanlı yazmalar sıraya giriyor,
--     bekleyenler 3 sn ifade zaman aşımına (57014) takılıyor, bağlantı havuzu doluyor (PGRST003).
--   * Her sinyal bütün ekranlara (her aboneye ayrı) iletiliyor; Supabase ücretsiz plan Realtime sınırı 100 mesaj/sn.
--   * Her ekran yenilemesi (get_org_state, get_participant_state) `last_seen` yazıyor: okumalar da yazma işlemi.
-- Bu migration iş mantığını değiştirmez; yalnızca bildirim sıklığını ve gereksiz yazmaları sınırlar, indeks ekler.
-- Geri dönüş: araclar/geri_donus_009.sql

begin;

-- 1) İndeksler
create index if not exists idx_part_subsector_active on participants(subsector_id) where active;
create index if not exists idx_subsectors_rep on subsectors(represented_by) where represented_by is not null;
create index if not exists idx_appr_session_role_status on approvals(session_id, approver_role, status);
create index if not exists idx_dec_session_stage on decisions(session_id, stage_key);

-- 2) Bildirim hız sınırı: oturum başına en çok 2 sn'de bir sinyal.
--    Sinyal satırı kilitliyse beklenmez (skip locked); bildirilmemiş değişiklik `signal_pending` tablosuna işaretlenir
--    ve zamanlanmış görev (kz_flush_signals) en geç ~1 sn sonra bildirir. Hiçbir değişiklik bildirimsiz kalmaz.
create table if not exists signal_pending (
  session_id uuid primary key references sessions(id) on delete cascade,
  at timestamptz not null default now()
);
alter table signal_pending enable row level security; -- istemcilere kapalı (politika yok)

create or replace function public.kz_bump(p_session uuid)
returns void language plpgsql security definer set search_path = public as $function$
declare v_at timestamptz;
begin
  select updated_at into v_at from signals where session_id = p_session;
  if v_at is null then
    insert into signals(session_id, simulation_id, version, updated_at)
    select id, simulation_id, 1, now() from sessions where id = p_session
    on conflict (session_id) do update set version = signals.version + 1, updated_at = now();
    return;
  end if;
  if v_at > clock_timestamp() - interval '2 seconds' then
    insert into signal_pending(session_id) values (p_session) on conflict do nothing;
    return;
  end if;
  -- Satır başka bir işlemde kilitliyse bekleme: o işlem zaten bildirim gönderiyor; bu değişiklik bekleyen olarak işaretlenir.
  perform 1 from signals where session_id = p_session for update skip locked;
  if not found then
    insert into signal_pending(session_id) values (p_session) on conflict do nothing;
    return;
  end if;
  update signals set version = version + 1, updated_at = now() where session_id = p_session;
end $function$;

-- Bekleyen bildirimleri gönderir (zamanlanmış görev her saniye çağırır).
create or replace function public.kz_flush_signals()
returns integer language plpgsql security definer set search_path = public as $function$
declare r record; n int := 0;
begin
  for r in select sp.session_id from signal_pending sp join signals s on s.session_id = sp.session_id
           where s.updated_at <= clock_timestamp() - interval '2 seconds'
           for update of sp skip locked loop
    delete from signal_pending where session_id = r.session_id;
    update signals set version = version + 1, updated_at = now() where session_id = r.session_id;
    n := n + 1;
  end loop;
  return n;
end $function$;
revoke all on function public.kz_flush_signals() from public, anon, authenticated;

-- 3) Okumalarda gereksiz yazma: last_seen en çok 20 sn'de bir güncellenir (çevrimiçi göstergesi 60 sn pencere kullanır).
do $mig$
declare f text; d text; n text;
begin
  foreach f in array array['public.get_org_state(uuid)', 'public.get_participant_state(uuid)'] loop
    d := pg_get_functiondef(f::regprocedure);
    n := replace(d, 'update participants set last_seen = now() where id = p.id;',
                    'update participants set last_seen = now() where id = p.id and last_seen < now() - interval ''20 seconds'';');
    if n = d then raise exception '009: % içinde last_seen ifadesi bulunamadı; migration durduruldu', f; end if;
    execute n;
  end loop;
end $mig$;

commit;

-- 4) Zamanlanmış görev (pg_cron). Ayrı çalıştırılır: uzantı oluşturma işlem bloğu dışında daha güvenlidir.
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname in ('kz_flush_signals', 'kz_cron_temizlik');
select cron.schedule('kz_flush_signals', '1 seconds', $$select public.kz_flush_signals()$$);
-- Görev geçmişi tablosu her saniye büyümesin diye 10 dakikadan eski kayıtlar silinir.
select cron.schedule('kz_cron_temizlik', '*/5 * * * *', $$delete from cron.job_run_details where end_time < now() - interval '10 minutes'$$);
