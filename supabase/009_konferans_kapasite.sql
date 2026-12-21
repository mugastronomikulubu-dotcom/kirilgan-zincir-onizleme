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
--    ve ekranların bir sonraki düzenli okuması (kz_flush_due) bildirir. Hiçbir değişiklik bildirimsiz kalmaz.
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

-- Bekleyen bildirimi gönderir. Zamanlanmış görev KULLANILMAZ: ölçümde saniyede bir çalışan pg_cron görevi (her çalışmada
-- yeni bağlantı + görev kaydı) ücretsiz sunucuyu yavaşlattı (10 istemcide p95 17 sn). Bunun yerine ekranların düzenli
-- okumaları (get_org_state, get_participant_state) bekleyen bildirimi gönderir; bekleyen yoksa maliyet tek indeks kontrolüdür.
create or replace function public.kz_flush_due(p_session uuid)
returns void language plpgsql security definer set search_path = public as $function$
begin
  if not exists (select 1 from signal_pending where session_id = p_session) then return; end if;
  if exists (select 1 from signals where session_id = p_session and updated_at > clock_timestamp() - interval '2 seconds') then return; end if;
  perform 1 from signal_pending where session_id = p_session for update skip locked;
  if not found then return; end if;
  perform 1 from signals where session_id = p_session for update skip locked;
  if not found then return; end if;
  delete from signal_pending where session_id = p_session;
  update signals set version = version + 1, updated_at = now() where session_id = p_session;
end $function$;
revoke all on function public.kz_flush_due(uuid) from public, anon, authenticated;

-- 3) Okumalarda gereksiz yazma: last_seen en çok 20 sn'de bir güncellenir (çevrimiçi göstergesi 60 sn pencere kullanır).
do $mig$
declare f text; d text; n text;
begin
  foreach f in array array['public.get_org_state(uuid)', 'public.get_participant_state(uuid)'] loop
    d := pg_get_functiondef(f::regprocedure);
    n := replace(d, 'update participants set last_seen = now() where id = p.id;',
                    'update participants set last_seen = now() where id = p.id and last_seen < now() - interval ''20 seconds'';');
    if n = d then raise exception '009: % içinde last_seen ifadesi bulunamadı; migration durduruldu', f; end if;
    -- 4) Bekleyen bildirim okumada gönderilir
    d := n;
    n := replace(d, 'perform kz_tick_approvals(p.session_id);', 'perform kz_tick_approvals(p.session_id);
  perform kz_flush_due(p.session_id);');
    if n = d then raise exception '009: % içinde kz_tick_approvals çağrısı bulunamadı; migration durduruldu', f; end if;
    execute n;
  end loop;
end $mig$;

-- 4b) Katılımcı okumaları hafifletilir: onay süresi işleme (kz_tick_approvals) ve bekleyen bildirim (kz_flush_due)
--     lider ekranında her okumada, alt sektör ekranında rastgele 5 okumadan birinde çalışır. Okumaların çoğu kilit/yazma
--     içermez; 50 ekranla bu kontroller yine de saniyede ~1 kez yapılır.
do $mig$
declare f text; d text; n text;
begin
  foreach f in array array['public.get_org_state(uuid)', 'public.get_participant_state(uuid)'] loop
    d := pg_get_functiondef(f::regprocedure);
    n := replace(d, 'perform kz_tick_approvals(p.session_id);
  perform kz_flush_due(p.session_id);', 'if p.kind = ''lider'' or random() < 0.2 then
    perform kz_tick_approvals(p.session_id);
    perform kz_flush_due(p.session_id);
  end if;');
    if n = d then raise exception '009: % içinde tick/flush bloğu bulunamadı; migration durduruldu', f; end if;
    execute n;
  end loop;
end $mig$;

-- 5) Eşzamanlı karar iletimi: kz_submit oturum satırını özel kilit (for update) yerine paylaşımlı kilitle (for share) alır.
--    Ölçüm: beş lider aynı anda iletince kararlar sıraya giriyor, sonuncusu 3 sn ifade zaman aşımına takılıyordu.
--    Güvenlik: kz_submit oturum satırını güncellemez; aşama açma/kapama (for update / update sessions) süren kararları
--    yine bekler. Aynı rolün aynı aşamada ikinci kararını `decisions_active` benzersiz indeksi engeller.
do $mig$
declare d text; n text;
begin
  d := pg_get_functiondef('public.kz_submit(uuid,text,text,uuid,text)'::regprocedure);
  n := replace(d, 'select * into s from sessions where id = p_session for update;', 'select * into s from sessions where id = p_session for share;');
  if n = d then raise exception '009: kz_submit içinde oturum kilidi bulunamadı; migration durduruldu'; end if;
  execute n;
end $mig$;

commit;
