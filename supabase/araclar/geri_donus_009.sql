-- 009 geri dönüşü: kz_bump, last_seen ve okumadaki bildirim gönderimi 008 hâline döner; eklenen tablo, fonksiyon ve indeksler kaldırılır.

begin;
create or replace function public.kz_bump(p_session uuid)
returns void language plpgsql security definer set search_path = public as $function$
begin
  insert into signals(session_id, simulation_id, version, updated_at)
  select id, simulation_id, 1, now() from sessions where id = p_session
  on conflict (session_id) do update set version = signals.version + 1, updated_at = now();
end $function$;

do $mig$
declare f text; d text; n text;
begin
  foreach f in array array['public.get_org_state(uuid)', 'public.get_participant_state(uuid)'] loop
    d := pg_get_functiondef(f::regprocedure);
    n := replace(d, 'update participants set last_seen = now() where id = p.id and last_seen < now() - interval ''20 seconds'';',
                    'update participants set last_seen = now() where id = p.id;');
    n := replace(n, 'if p.kind = ''lider'' or random() < 0.2 then
    perform kz_tick_approvals(p.session_id);
    perform kz_flush_due(p.session_id);
  end if;', 'perform kz_tick_approvals(p.session_id);');
    n := replace(n, 'perform kz_tick_approvals(p.session_id);
  perform kz_flush_due(p.session_id);', 'perform kz_tick_approvals(p.session_id);');
    execute n;
  end loop;
end $mig$;

do $mig$
declare d text;
begin
  d := pg_get_functiondef('public.kz_submit(uuid,text,text,uuid,text)'::regprocedure);
  execute replace(d, 'select * into s from sessions where id = p_session for share;', 'select * into s from sessions where id = p_session for update;');
end $mig$;

drop function if exists public.kz_flush_due(uuid);
drop table if exists signal_pending;
drop index if exists idx_part_subsector_active;
drop index if exists idx_subsectors_rep;
drop index if exists idx_appr_session_role_status;
drop index if exists idx_dec_session_stage;
commit;
