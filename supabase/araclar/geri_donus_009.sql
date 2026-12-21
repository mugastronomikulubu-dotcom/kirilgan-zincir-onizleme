-- 009 geri dönüşü: zamanlanmış görevler kaldırılır, kz_bump ve last_seen davranışı 008 hâline döner.
-- İndeksler zararsızdır ama istenirse kaldırılır. pg_cron uzantısı başka bir şey kullanmıyorsa kaldırılabilir.
select cron.unschedule(jobid) from cron.job where jobname in ('kz_flush_signals', 'kz_cron_temizlik');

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
    execute n;
  end loop;
end $mig$;

drop function if exists public.kz_flush_signals();
drop table if exists signal_pending;
drop index if exists idx_part_subsector_active;
drop index if exists idx_subsectors_rep;
drop index if exists idx_appr_session_role_status;
drop index if exists idx_dec_session_stage;
commit;
