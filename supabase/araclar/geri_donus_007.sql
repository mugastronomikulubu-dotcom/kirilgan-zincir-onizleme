-- GERİ DÖNÜŞ 007 -> 006 durumu. Yalnızca 007 uygulandıktan sonra sorun çıkarsa ve ayrı onayla çalıştırın.
-- Fonksiyon gövdeleri depodaki 003 sürümünden üretildi. Canlıda farklı gövde varsa supabase/araclar/00_canli_oncesi_yedek_sorgusu.sql çıktısı esas alınmalıdır.
begin;
drop trigger if exists sim_insert_guard on public.simulations;
CREATE OR REPLACE FUNCTION public.admin_approve_simulation(p_sim uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_sc jsonb; v_st text;
begin
  perform kz_require_admin();
  select scenario, status into v_sc, v_st from simulations where id = p_sim;
  if jsonb_array_length(coalesce(v_sc->'stages','[]'::jsonb)) = 0 then raise exception 'Senaryoda aşama yok'; end if;
  update simulations set status = case when v_st = 'published' then 'published' else 'approved' end,
    approved_at = now(), approved_by = auth.uid() where id = p_sim;
  insert into scenario_versions(simulation_id, scenario, note, created_by) values (p_sim, v_sc, coalesce(p_note,'Onaylandı'), auth.uid());
  insert into audit_log(simulation_id, actor, action, detail) values (p_sim, 'yonetici', 'simulasyon_onaylandi', '{}');
end $function$
;

CREATE OR REPLACE FUNCTION public.trg_sim_update()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at := now();
  if new.scenario is distinct from old.scenario then
    new.approved_at := null; new.approved_by := null;
    if old.status = 'approved' and new.status = old.status then new.status := 'draft'; end if;
  end if;
  return new;
end $function$
;

drop function if exists public.kz_validate_scenario(jsonb);
commit;
