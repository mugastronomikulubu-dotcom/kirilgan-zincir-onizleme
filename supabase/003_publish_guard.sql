-- Yayın koruması: içerik değişince onay düşer; yürüyen canlı oturum etkilenmez,
-- ama yeni canlı oturum ancak son hâl onaylandıktan sonra açılabilir.
create or replace function trg_sim_update() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.scenario is distinct from old.scenario then
    new.approved_at := null; new.approved_by := null;
    if old.status = 'approved' and new.status = old.status then new.status := 'draft'; end if;
  end if;
  return new;
end $$;

create or replace function admin_create_session(p_sim uuid, p_mode text) returns uuid
language plpgsql security definer set search_path = public as $$
declare si simulations; v_id uuid; r text;
begin
  perform kz_require_admin();
  select * into si from simulations where id = p_sim;
  if si.id is null then raise exception 'Simülasyon bulunamadı'; end if;
  if p_mode not in ('live','test') then raise exception 'Geçersiz mod'; end if;
  if p_mode = 'live' then
    if si.approved_at is null or si.status not in ('approved','published') then
      raise exception 'Simülasyon (son değişiklikleriyle birlikte) yönetici tarafından onaylanmadan yayımlanamaz';
    end if;
    update sessions set archived = true where simulation_id = p_sim and mode = 'live' and not archived;
    update simulations set status = 'published' where id = p_sim;
  end if;
  insert into sessions(simulation_id, mode, scenario) values (p_sim, p_mode, si.scenario) returning id into v_id;
  foreach r in array array['uretici','tedarikci','isletme','kamu','tuketici'] loop
    insert into groups(session_id, role, code) values (v_id, r, kz_code());
  end loop;
  perform kz_log(v_id, 'yonetici', case when p_mode = 'live' then 'yayin_olusturuldu' else 'prova_olusturuldu' end, '{}');
  perform kz_bump(v_id);
  return v_id;
end $$;

create or replace function admin_approve_simulation(p_sim uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_sc jsonb; v_st text;
begin
  perform kz_require_admin();
  select scenario, status into v_sc, v_st from simulations where id = p_sim;
  if jsonb_array_length(coalesce(v_sc->'stages','[]'::jsonb)) = 0 then raise exception 'Senaryoda aşama yok'; end if;
  update simulations set status = case when v_st = 'published' then 'published' else 'approved' end,
    approved_at = now(), approved_by = auth.uid() where id = p_sim;
  insert into scenario_versions(simulation_id, scenario, note, created_by) values (p_sim, v_sc, coalesce(p_note,'Onaylandı'), auth.uid());
  insert into audit_log(simulation_id, actor, action, detail) values (p_sim, 'yonetici', 'simulasyon_onaylandi', '{}');
end $$;

revoke all on function trg_sim_update(), admin_create_session(uuid,text), admin_approve_simulation(uuid,text) from public, anon, authenticated;
grant execute on function admin_create_session(uuid,text), admin_approve_simulation(uuid,text) to authenticated;
