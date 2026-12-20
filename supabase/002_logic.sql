-- Kırılgan Zincir – iş kuralları (veritabanındaki canlı tanımlardan üretildi)
alter table score_events drop constraint if exists score_events_decision_id_fkey;
alter table score_events add constraint score_events_decision_id_fkey foreign key (decision_id) references decisions(id) on delete cascade;

CREATE OR REPLACE FUNCTION public.admin_adjust_score(p_session uuid, p_kind text, p_role text, p_metric text, p_delta numeric, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_before numeric; v_after numeric;
begin
  perform kz_require_admin();
  if coalesce(trim(p_reason),'') = '' then raise exception 'Gerekçe zorunlu'; end if;
  if p_kind = 'country' then
    v_before := kz_indicator(p_session, p_metric);
    v_after := greatest(0, least(100, v_before + p_delta));
    insert into score_events(session_id, kind, role, metric, delta, before_val, after_val, reason)
    values (p_session, 'country', null, p_metric, v_after - v_before, v_before, v_after, 'Yönetici düzeltmesi: ' || p_reason);
  else
    insert into score_events(session_id, kind, role, metric, delta, reason)
    values (p_session, 'group', p_role, p_metric, p_delta, 'Yönetici düzeltmesi: ' || p_reason);
  end if;
  perform kz_log(p_session, 'yonetici', 'puan_duzeltme', jsonb_build_object('kind', p_kind, 'role', p_role, 'metric', p_metric, 'delta', p_delta, 'gerekce', p_reason));
  perform kz_bump(p_session);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_approve_simulation(p_sim uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_sc jsonb;
begin
  perform kz_require_admin();
  select scenario into v_sc from simulations where id = p_sim;
  if jsonb_array_length(coalesce(v_sc->'stages','[]'::jsonb)) = 0 then raise exception 'Senaryoda aşama yok'; end if;
  update simulations set status = 'approved', approved_at = now(), approved_by = auth.uid() where id = p_sim;
  insert into scenario_versions(simulation_id, scenario, note, created_by) values (p_sim, v_sc, coalesce(p_note,'Onaylandı'), auth.uid());
  insert into audit_log(simulation_id, actor, action, detail) values (p_sim, 'yonetici', 'simulasyon_onaylandi', '{}');
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_control(p_session uuid, p_action text, p_value integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sessions; v_n int;
begin
  perform kz_require_admin();
  select * into s from sessions where id = p_session for update;
  if s.id is null then raise exception 'Oturum bulunamadı'; end if;
  if s.status = 'finished' and p_action <> 'expire_approvals' then raise exception 'Simülasyon sona erdi'; end if;
  v_n := jsonb_array_length(coalesce(s.scenario->'stages','[]'::jsonb));
  if p_action = 'open_stage' then
    if s.stage_status = 'open' then perform kz_close_stage(p_session); end if;
    perform kz_open_stage(p_session, p_value);
  elsif p_action = 'next' then
    if s.stage_status = 'open' then perform kz_close_stage(p_session); end if;
    if s.current_stage + 1 >= v_n then raise exception 'Son aşamadasınız. Simülasyonu sonlandırabilirsiniz.'; end if;
    perform kz_open_stage(p_session, s.current_stage + 1);
  elsif p_action = 'close_stage' then
    perform kz_close_stage(p_session);
  elsif p_action = 'reopen_stage' then
    if s.current_stage < 0 then raise exception 'Açık aşama yok'; end if;
    update sessions set stage_status = 'open', status = 'running',
      stage_deadline = now() + make_interval(secs => coalesce(p_value,120)) where id = p_session;
  elsif p_action = 'pause' then
    if s.status <> 'running' then raise exception 'Simülasyon çalışmıyor'; end if;
    update sessions set status = 'paused',
      paused_remaining_sec = case when stage_deadline is null then null else greatest(0, extract(epoch from stage_deadline - now())::int) end,
      stage_deadline = null where id = p_session;
  elsif p_action = 'resume' then
    if s.status <> 'paused' then raise exception 'Simülasyon duraklatılmış değil'; end if;
    update sessions set status = 'running',
      stage_deadline = case when paused_remaining_sec is null then null else now() + make_interval(secs => paused_remaining_sec) end,
      paused_remaining_sec = null where id = p_session;
  elsif p_action = 'extend' then
    if s.stage_status = 'idle' then raise exception 'Açık aşama yok'; end if;
    update sessions set stage_deadline = greatest(coalesce(stage_deadline, now()), now()) + make_interval(secs => coalesce(p_value,60)),
      stage_status = 'open' where id = p_session;
  elsif p_action = 'finish' then
    if s.stage_status = 'open' then perform kz_close_stage(p_session); end if;
    update sessions set status = 'finished', ended_at = now(), stage_deadline = null where id = p_session;
  elsif p_action = 'expire_approvals' then
    perform kz_expire_approvals(p_session, false);
  else
    raise exception 'Bilinmeyen işlem';
  end if;
  if p_action <> 'expire_approvals' then
    perform kz_log(p_session, 'yonetici', 'kontrol:' || p_action, jsonb_build_object('value', p_value));
  end if;
  perform kz_bump(p_session);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_create_session(p_sim uuid, p_mode text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare si simulations; v_id uuid; r text;
begin
  perform kz_require_admin();
  select * into si from simulations where id = p_sim;
  if si.id is null then raise exception 'Simülasyon bulunamadı'; end if;
  if p_mode not in ('live','test') then raise exception 'Geçersiz mod'; end if;
  if p_mode = 'live' then
    if si.status not in ('approved','published') then
      raise exception 'Simülasyon yönetici tarafından onaylanmadan yayımlanamaz';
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
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_public_core(p_session uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform kz_require_admin();
  return kz_public_core(p_session);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_respond_approval(p_approval uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform kz_require_admin();
  perform kz_respond(p_approval, p_approve, null, 'yonetici');
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_session_scores(p_session uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform kz_require_admin();
  return kz_scores(p_session);
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_submit_decision(p_session uuid, p_role text, p_option text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform kz_require_admin();
  return kz_submit(p_session, p_role, p_option, null, 'yonetici');
end $function$
;

CREATE OR REPLACE FUNCTION public.admin_touch(p_session uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin perform kz_require_admin(); perform kz_bump(p_session); end $function$
;

CREATE OR REPLACE FUNCTION public.admin_void_decision(p_decision uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d decisions; e record; v_before numeric; v_after numeric;
begin
  perform kz_require_admin();
  select * into d from decisions where id = p_decision for update;
  if d.id is null or d.status = 'void' then return; end if;
  for e in select * from score_events where decision_id = d.id and coalesce(reason,'') not like 'Geri alındı%' order by seq loop
    if e.kind = 'country' then
      v_before := kz_indicator(d.session_id, e.metric);
      v_after := greatest(0, least(100, v_before - e.delta));
      insert into score_events(session_id, stage_key, decision_id, kind, role, metric, delta, before_val, after_val, reason)
      values (d.session_id, e.stage_key, d.id, 'country', e.role, e.metric, v_after - v_before, v_before, v_after,
              'Geri alındı: ' || coalesce(nullif(p_reason,''),'yönetici kilidi açtı'));
    else
      insert into score_events(session_id, stage_key, decision_id, kind, role, metric, delta, reason)
      values (d.session_id, e.stage_key, d.id, 'group', e.role, e.metric, -e.delta,
              'Geri alındı: ' || coalesce(nullif(p_reason,''),'yönetici kilidi açtı'));
    end if;
  end loop;
  update approvals set status = 'cancelled' where decision_id = d.id and status = 'pending';
  update decisions set status = 'void' where id = d.id;
  perform kz_log(d.session_id, 'yonetici', 'karar_kilidi_acildi',
    jsonb_build_object('decision_id', d.id, 'role', d.role, 'stage', d.stage_key, 'option', d.option_key, 'gerekce', p_reason));
  perform kz_bump(d.session_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.claim_admin()
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_email text; v_ok boolean;
begin
  if auth.uid() is null then return false; end if;
  select lower(email), email_confirmed_at is not null into v_email, v_ok from auth.users where id = auth.uid();
  if v_ok and exists (select 1 from app_settings where key = 'admin_email'
       and v_email = any (string_to_array(lower(replace(value,' ','')), ','))) then
    insert into admins(user_id) values (auth.uid()) on conflict do nothing;
    return true;
  end if;
  return is_admin();
end $function$
;

CREATE OR REPLACE FUNCTION public.get_join_info(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_sess uuid; v_sc jsonb; v_name text;
begin
  v_sess := kz_live_session(p_slug);
  if v_sess is null then return null; end if;
  select se.scenario, si.name into v_sc, v_name from sessions se join simulations si on si.id = se.simulation_id where se.id = v_sess;
  return jsonb_build_object('session_id', v_sess, 'simulation_name', v_name,
    'roles', (select jsonb_object_agg(k, coalesce(v_sc->'roles'->k->>'name', k))
              from unnest(array['uretici','tedarikci','isletme','kamu','tuketici']) k));
end $function$
;

CREATE OR REPLACE FUNCTION public.get_participant_state(p_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p participants; g groups; s sessions; v_stage jsonb; v_role jsonb; si simulations;
  v_out jsonb; v_opts jsonb; v_req jsonb; v_my jsonb; v_hist jsonb;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı. Lütfen yeniden giriş yapın.'; end if;
  update participants set last_seen = now() where id = p.id;
  select * into g from groups where id = p.group_id;
  select * into s from sessions where id = p.session_id;
  select * into si from simulations where id = s.simulation_id;
  v_stage := case when s.current_stage >= 0 then s.scenario->'stages'->s.current_stage end;
  v_role := v_stage->'decisions'->g.role;

  if v_role is not null then
    select coalesce(jsonb_agg(jsonb_build_object('key', o->>'key', 'title', o->>'title',
        'description', o->>'description',
        'needs_approval_from', coalesce(o->'approval'->'required_roles','[]'::jsonb))), '[]'::jsonb)
      into v_opts from jsonb_array_elements(coalesce(v_role->'options','[]'::jsonb)) o;
  end if;

  select jsonb_build_object('id', d.id, 'option_key', d.option_key, 'status', d.status, 'outcome', d.outcome,
      'created_at', d.created_at,
      'option_title', kz_option(v_stage, g.role, d.option_key)->>'title',
      'submitted_by', (select display_name from participants where id = d.submitted_by),
      'approvals', (select coalesce(jsonb_agg(jsonb_build_object('role', a.approver_role, 'status', a.status, 'deadline', a.deadline)), '[]'::jsonb)
                    from approvals a where a.decision_id = d.id))
    into v_my from decisions d
   where d.session_id = s.id and d.stage_key = v_stage->>'key' and d.role = g.role and d.status <> 'void'
   order by d.created_at desc limit 1;

  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'requester_role', a.requester_role,
      'deadline', a.deadline, 'option_title', x.o->>'title', 'option_description', x.o->>'description',
      'request_text', x.o->'approval'->>'request_text') order by a.created_at), '[]'::jsonb)
    into v_req
    from approvals a join decisions d on d.id = a.decision_id
    cross join lateral (select kz_option(kz_stage_by_key(s.scenario, a.stage_key), d.role, d.option_key) as o) x
   where a.session_id = s.id and a.approver_role = g.role and a.status = 'pending';

  select coalesce(jsonb_agg(jsonb_build_object('stage_title', kz_stage_by_key(s.scenario, d.stage_key)->>'title',
      'option_title', kz_option(kz_stage_by_key(s.scenario, d.stage_key), g.role, d.option_key)->>'title',
      'status', d.status, 'outcome', d.outcome) order by d.created_at), '[]'::jsonb)
    into v_hist from decisions d
   where d.session_id = s.id and d.role = g.role and d.status in ('final','rejected_revote')
     and d.stage_key is distinct from v_stage->>'key';

  v_out := kz_public_core(s.id) || jsonb_build_object(
    'simulation_name', si.name,
    'intro', s.scenario->>'intro',
    'role', g.role,
    'role_name', coalesce(s.scenario->'roles'->g.role->>'name', g.role),
    'role_responsibilities', s.scenario->'roles'->g.role->>'responsibilities',
    'role_names', (select jsonb_object_agg(k, coalesce(s.scenario->'roles'->k->>'name', k))
              from unnest(array['uretici','tedarikci','isletme','kamu','tuketici']) k),
    'me', jsonb_build_object('name', p.display_name, 'is_rep', p.is_rep),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('name', display_name, 'is_rep', is_rep) order by joined_at), '[]'::jsonb)
                from participants where group_id = g.id),
    'private_info', v_stage->'private_info'->>g.role,
    'decision', case when v_role is null then null else jsonb_build_object('prompt', v_role->>'prompt', 'options', v_opts) end,
    'my_decision', v_my,
    'requests', v_req,
    'history', v_hist,
    'report', case when s.report_approved then s.report else null end);
  return v_out;
end $function$
;

CREATE OR REPLACE FUNCTION public.get_public_state(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_sess uuid; v_name text;
begin
  v_sess := kz_live_session(p_slug);
  if v_sess is null then return null; end if;
  select si.name into v_name from simulations si join sessions se on se.simulation_id = si.id where se.id = v_sess;
  return kz_public_core(v_sess) || jsonb_build_object('simulation_name', v_name);
end $function$
;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from admins where user_id = auth.uid());
$function$
;

CREATE OR REPLACE FUNCTION public.join_session(p_slug text, p_role text, p_code text, p_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_sess uuid; g groups; n int; v_tok uuid; v_name text;
begin
  v_sess := kz_live_session(p_slug);
  if v_sess is null then raise exception 'Bu bağlantı için yayında bir simülasyon yok'; end if;
  if p_role not in ('uretici','tedarikci','isletme','kamu','tuketici') then raise exception 'Geçersiz rol'; end if;
  select * into g from groups where session_id = v_sess and role = p_role;
  if g.id is null or upper(trim(g.code)) <> upper(trim(coalesce(p_code,''))) then
    perform pg_sleep(0.5);
    raise exception 'Grup kodu bu rolle eşleşmiyor. Rolünüzü ve kodunuzu kontrol edin.';
  end if;
  v_name := left(trim(coalesce(p_name,'')), 40);
  if v_name = '' then raise exception 'Lütfen adınızı yazın'; end if;
  perform 1 from groups where id = g.id for update;
  select count(*) into n from participants where group_id = g.id;
  if n >= 5 then raise exception 'Bu grup dolu (en fazla 5 kişi). Yönetici ile görüşün.'; end if;
  insert into participants(session_id, group_id, display_name, is_rep)
  values (v_sess, g.id, v_name, n = 0) returning token into v_tok;
  perform kz_log(v_sess, v_name, 'katilimci_katildi', jsonb_build_object('role', p_role));
  perform kz_bump(v_sess);
  return jsonb_build_object('token', v_tok, 'session_id', v_sess);
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_apply(p_session uuid, p_decision uuid, p_stage text, p_role text, p_country jsonb, p_group jsonb, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record; v_before numeric; v_after numeric;
begin
  for r in select key, value from jsonb_each(coalesce(p_country,'{}'::jsonb)) loop
    if jsonb_typeof(r.value) = 'number' and (r.value)::text::numeric <> 0 then
      v_before := kz_indicator(p_session, r.key);
      v_after := greatest(0, least(100, v_before + (r.value)::text::numeric));
      insert into score_events(session_id, stage_key, decision_id, kind, role, metric, delta, before_val, after_val, reason)
      values (p_session, p_stage, p_decision, 'country', p_role, r.key, v_after - v_before, v_before, v_after, p_reason);
    end if;
  end loop;
  for r in select key, value from jsonb_each(coalesce(p_group,'{}'::jsonb)) loop
    if jsonb_typeof(r.value) = 'number' and (r.value)::text::numeric <> 0 then
      insert into score_events(session_id, stage_key, decision_id, kind, role, metric, delta, reason)
      values (p_session, p_stage, p_decision, 'group', p_role, r.key, (r.value)::text::numeric, p_reason);
    end if;
  end loop;
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_bump(p_session uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into signals(session_id, simulation_id, version, updated_at)
  select id, simulation_id, 1, now() from sessions where id = p_session
  on conflict (session_id) do update set version = signals.version + 1, updated_at = now();
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_close_stage(p_session uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sessions; v_stage jsonb; r text; v_beh text; v_opt jsonb; v_id uuid;
begin
  select * into s from sessions where id = p_session;
  if s.stage_status <> 'open' then return; end if;
  v_stage := s.scenario->'stages'->s.current_stage;
  v_beh := coalesce(s.scenario->'settings'->>'timeout_behavior','none');
  if v_beh = 'default_option' then
    for r in select jsonb_object_keys(coalesce(v_stage->'decisions','{}'::jsonb)) loop
      if not exists (select 1 from decisions where session_id = p_session and stage_key = v_stage->>'key'
                     and role = r and status in ('pending_approval','final')) then
        select o into v_opt from jsonb_array_elements(v_stage->'decisions'->r->'options') o
          order by ((o->>'default')::boolean is true) desc limit 1;
        if v_opt is not null then
          insert into decisions(session_id, stage_key, role, option_key, status, outcome, via, finalized_at)
          values (p_session, v_stage->>'key', r, v_opt->>'key', 'final', 'timeout_default', 'sure_doldu', clock_timestamp())
          returning id into v_id;
          perform kz_apply(p_session, v_id, v_stage->>'key', r,
                   v_opt->'country_effects', v_opt->'group_scores', 'Süre doldu, varsayılan seçenek: ' || (v_opt->>'title'));
        end if;
      end if;
    end loop;
  end if;
  perform kz_expire_approvals(p_session, true);
  update sessions set stage_status = 'closed', stage_deadline = null where id = p_session;
  perform kz_log(p_session, 'yonetici', 'asama_kapandi', jsonb_build_object('stage', v_stage->>'key', 'davranis', v_beh));
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_code()
 RETURNS text
 LANGUAGE sql
AS $function$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random()*32)::int, 1), '')
  from generate_series(1,5);
$function$
;

CREATE OR REPLACE FUNCTION public.kz_expire_approvals(p_session uuid, p_force boolean)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a record; n int := 0; v_beh text;
begin
  select coalesce(scenario->'settings'->>'approval_timeout_behavior','reject') into v_beh from sessions where id = p_session;
  for a in select * from approvals where session_id = p_session and status = 'pending'
           and (p_force or (deadline is not null and deadline < now())) loop
    if v_beh = 'approve' then
      update approvals set status = 'approved', responded_at = now(), via = 'sure_doldu' where id = a.id;
    else
      update approvals set status = 'expired', responded_at = now(), via = 'sure_doldu' where id = a.id;
    end if;
    perform kz_log(p_session, 'sistem', 'onay_suresi_doldu', jsonb_build_object('approval_id', a.id, 'davranis', v_beh));
    perform kz_resolve_decision(a.decision_id);
    n := n + 1;
  end loop;
  return n;
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_indicator(p_session uuid, p_key text)
 RETURNS numeric
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v numeric; v_sc jsonb;
begin
  select after_val into v from score_events
   where session_id = p_session and kind = 'country' and metric = p_key order by seq desc limit 1;
  if v is not null then return v; end if;
  select scenario into v_sc from sessions where id = p_session;
  select coalesce((i->>'initial')::numeric, 70) into v
    from jsonb_array_elements(coalesce(v_sc->'scoring'->'indicators','[]'::jsonb)) i where i->>'key' = p_key;
  return coalesce(v, 70);
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_live_session(p_slug text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select se.id from sessions se join simulations si on si.id = se.simulation_id
  where si.join_slug = p_slug and si.status = 'published' and se.mode = 'live' and not se.archived
  order by se.created_at desc limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.kz_log(p_session uuid, p_actor text, p_action text, p_detail jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into audit_log(simulation_id, session_id, actor, action, detail)
  select simulation_id, id, p_actor, p_action, coalesce(p_detail,'{}'::jsonb) from sessions where id = p_session;
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_open_stage(p_session uuid, p_index integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sessions; v_stage jsonb; v_sec int;
begin
  select * into s from sessions where id = p_session;
  v_stage := s.scenario->'stages'->p_index;
  if v_stage is null then raise exception 'Aşama bulunamadı'; end if;
  v_sec := coalesce((v_stage->>'duration_sec')::int, (s.scenario->'settings'->>'default_duration_sec')::int, 300);
  update sessions set current_stage = p_index, stage_status = 'open', status = 'running',
    started_at = coalesce(started_at, now()), paused_remaining_sec = null,
    stage_deadline = case when v_stage->'decisions' is null or v_stage->'decisions' = '{}'::jsonb then null
                          else now() + make_interval(secs => v_sec) end
  where id = p_session;
  perform kz_log(p_session, 'yonetici', 'asama_acildi', jsonb_build_object('index', p_index, 'stage', v_stage->>'key'));
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_option(p_stage jsonb, p_role text, p_key text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select o from jsonb_array_elements(coalesce(p_stage->'decisions'->p_role->'options','[]'::jsonb)) o
  where o->>'key' = p_key limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.kz_public_core(p_session uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sessions; v_scores jsonb; v_stage jsonb; v_hist jsonb; n_dec int; n_need int;
begin
  select * into s from sessions where id = p_session;
  v_scores := kz_scores(p_session);
  v_stage := case when s.current_stage >= 0 then s.scenario->'stages'->s.current_stage end;
  select coalesce(jsonb_agg(jsonb_build_object('m', metric, 'v', after_val, 'stage', stage_key) order by seq), '[]'::jsonb)
    into v_hist from score_events where session_id = p_session and kind = 'country';
  select count(*) into n_dec from decisions where session_id = p_session
    and stage_key = v_stage->>'key' and status in ('pending_approval','final');
  select count(*) into n_need from jsonb_object_keys(coalesce(v_stage->'decisions','{}'::jsonb));
  return jsonb_build_object(
    'session_id', s.id, 'mode', s.mode, 'status', s.status, 'stage_status', s.stage_status,
    'stage_index', s.current_stage, 'stage_count', jsonb_array_length(coalesce(s.scenario->'stages','[]'::jsonb)),
    'stage', case when v_stage is null then null else jsonb_build_object(
        'key', v_stage->>'key', 'title', v_stage->>'title', 'type', v_stage->>'type',
        'public_text', v_stage->>'public_text',
        'developments', (select coalesce(jsonb_agg(ct->>'text'), '[]'::jsonb)
            from jsonb_array_elements(coalesce(v_stage->'conditional_texts','[]'::jsonb)) ct
            where exists (select 1 from decisions d where d.session_id = s.id and d.status = 'final'
               and d.stage_key = ct->'when'->>'stage_key' and d.role = ct->'when'->>'role'
               and d.option_key = ct->'when'->>'option_key'))) end,
    'deadline', s.stage_deadline, 'paused_remaining_sec', s.paused_remaining_sec, 'now', now(),
    'stability', v_scores->'stability', 'indicators', v_scores->'indicators',
    'initial_stability', (select round(sum(coalesce((i->>'initial')::numeric,70)*coalesce((i->>'weight')::numeric,1))
          / nullif(sum(coalesce((i->>'weight')::numeric,1)),0),1)
        from jsonb_array_elements(coalesce(s.scenario->'scoring'->'indicators','[]'::jsonb)) i),
    'indicator_weights', (select coalesce(jsonb_object_agg(i->>'key', coalesce((i->>'weight')::numeric,1)),'{}'::jsonb)
        from jsonb_array_elements(coalesce(s.scenario->'scoring'->'indicators','[]'::jsonb)) i),
    'history', v_hist, 'decided', n_dec, 'deciding_total', n_need);
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_require_admin()
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin if not is_admin() then raise exception 'Yetkisiz işlem'; end if; end $function$
;

CREATE OR REPLACE FUNCTION public.kz_resolve_decision(p_decision uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d decisions; v_sc jsonb; v_stage jsonb; v_opt jsonb; v_rej jsonb; v_fb jsonb;
  n_pending int; n_rejected int; v_title text;
begin
  select * into d from decisions where id = p_decision for update;
  if d.status <> 'pending_approval' then return; end if;
  select count(*) filter (where status = 'pending'),
         count(*) filter (where status in ('rejected','expired'))
    into n_pending, n_rejected from approvals where decision_id = d.id;
  if n_pending > 0 and n_rejected = 0 then return; end if;
  update approvals set status = 'cancelled' where decision_id = d.id and status = 'pending';

  select scenario into v_sc from sessions where id = d.session_id;
  v_stage := kz_stage_by_key(v_sc, d.stage_key);
  v_opt := kz_option(v_stage, d.role, d.option_key);
  v_title := coalesce(v_opt->>'title', d.option_key);

  if n_rejected = 0 then
    perform kz_apply(d.session_id, d.id, d.stage_key, d.role, v_opt->'country_effects', v_opt->'group_scores',
      'Onaylanan karar: ' || v_title);
    update decisions set status = 'final', outcome = 'approved', finalized_at = clock_timestamp() where id = d.id;
  else
    v_rej := coalesce(v_opt->'approval'->'on_reject', '{"type":"no_effect"}'::jsonb);
    if v_rej->>'type' = 'revote' then
      update decisions set status = 'rejected_revote', outcome = 'revote', finalized_at = clock_timestamp() where id = d.id;
    elsif v_rej->>'type' = 'fallback' and kz_option(v_stage, d.role, v_rej->>'option_key') is not null then
      v_fb := kz_option(v_stage, d.role, v_rej->>'option_key');
      perform kz_apply(d.session_id, d.id, d.stage_key, d.role, v_fb->'country_effects', v_fb->'group_scores',
        'Ret sonrası alternatif uygulandı: ' || coalesce(v_fb->>'title', v_rej->>'option_key'));
      update decisions set status = 'final', outcome = 'fallback:' || (v_rej->>'option_key'), finalized_at = clock_timestamp() where id = d.id;
    else
      perform kz_apply(d.session_id, d.id, d.stage_key, d.role, v_rej->'country_effects', v_rej->'group_scores',
        'Reddedilen karar: ' || v_title);
      update decisions set status = 'final', outcome = 'rejected', finalized_at = clock_timestamp() where id = d.id;
    end if;
  end if;
  perform kz_log(d.session_id, 'sistem', 'karar_sonuclandi',
    jsonb_build_object('decision_id', d.id, 'role', d.role, 'stage', d.stage_key,
      'option', d.option_key, 'reddedilen', n_rejected));
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_respond(p_approval uuid, p_approve boolean, p_participant uuid, p_via text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare a approvals; v_sc jsonb; v_opt jsonb; d decisions; v_eff jsonb;
begin
  select * into a from approvals where id = p_approval for update;
  if a.id is null then raise exception 'Onay talebi bulunamadı'; end if;
  if a.status <> 'pending' then raise exception 'Bu talep zaten yanıtlandı'; end if;
  update approvals set status = case when p_approve then 'approved' else 'rejected' end,
         responded_at = now(), responded_by = p_participant, via = p_via where id = a.id;
  select * into d from decisions where id = a.decision_id;
  select scenario into v_sc from sessions where id = a.session_id;
  v_opt := kz_option(kz_stage_by_key(v_sc, a.stage_key), d.role, d.option_key);
  v_eff := v_opt->'approval'->'approver_scores'->(case when p_approve then 'approve' else 'reject' end);
  if v_eff is not null then
    perform kz_apply(a.session_id, d.id, a.stage_key, a.approver_role, null, v_eff,
      case when p_approve then 'Onay verdi: ' else 'Reddetti: ' end || coalesce(v_opt->>'title', d.option_key));
  end if;
  perform kz_log(a.session_id, coalesce(p_via,'katilimci'), case when p_approve then 'onay_verildi' else 'onay_reddedildi' end,
    jsonb_build_object('approval_id', a.id, 'approver', a.approver_role, 'requester', a.requester_role, 'stage', a.stage_key));
  perform kz_resolve_decision(a.decision_id);
  perform kz_bump(a.session_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_scores(p_session uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_sc jsonb; v_ind jsonb := '[]'::jsonb; i jsonb; v numeric; num numeric := 0; den numeric := 0;
  v_groups jsonb := '{}'::jsonb; r text; v_crit jsonb; c jsonb; v_tot numeric; v_detail jsonb;
begin
  select scenario into v_sc from sessions where id = p_session;
  for i in select * from jsonb_array_elements(coalesce(v_sc->'scoring'->'indicators','[]'::jsonb)) loop
    v := kz_indicator(p_session, i->>'key');
    v_ind := v_ind || jsonb_build_array(jsonb_build_object('key', i->>'key', 'label', i->>'label', 'value', v,
             'initial', coalesce((i->>'initial')::numeric,70)));
    num := num + v * coalesce((i->>'weight')::numeric,1);
    den := den + coalesce((i->>'weight')::numeric,1);
  end loop;
  v_crit := coalesce(v_sc->'scoring'->'criteria','[]'::jsonb);
  foreach r in array array['uretici','tedarikci','isletme','kamu','tuketici'] loop
    v_tot := 0; v_detail := '{}'::jsonb;
    for c in select * from jsonb_array_elements(v_crit) loop
      select coalesce(sum(delta),0) into v from score_events
        where session_id = p_session and kind = 'group' and role = r and metric = c->>'key';
      v_detail := v_detail || jsonb_build_object(c->>'key', v);
      v_tot := v_tot + v * coalesce((c->>'weight')::numeric,1);
    end loop;
    v_groups := v_groups || jsonb_build_object(r, jsonb_build_object('total', round(v_tot,2), 'criteria', v_detail));
  end loop;
  return jsonb_build_object('indicators', v_ind,
    'stability', case when den > 0 then round(num/den, 1) else null end,
    'groups', v_groups);
end $function$
;

CREATE OR REPLACE FUNCTION public.kz_stage_by_key(p_sc jsonb, p_key text)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select s from jsonb_array_elements(coalesce(p_sc->'stages','[]'::jsonb)) s where s->>'key' = p_key limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.kz_submit(p_session uuid, p_role text, p_option text, p_participant uuid, p_via text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare s sessions; v_stage jsonb; v_opt jsonb; v_id uuid; v_roles jsonb; r text; v_secs int;
begin
  select * into s from sessions where id = p_session for update;
  if s.status <> 'running' then raise exception 'Simülasyon şu anda karar almaya açık değil'; end if;
  if s.stage_status <> 'open' then raise exception 'Bu aşamada karar süresi kapalı'; end if;
  v_stage := s.scenario->'stages'->s.current_stage;
  if v_stage->'decisions'->p_role is null then raise exception 'Bu aşamada grubunuz için karar yok'; end if;
  v_opt := kz_option(v_stage, p_role, p_option);
  if v_opt is null then raise exception 'Geçersiz seçenek'; end if;
  if exists (select 1 from decisions where session_id = p_session and stage_key = v_stage->>'key'
             and role = p_role and status in ('pending_approval','final')) then
    raise exception 'Grubunuz bu aşama için zaten karar gönderdi';
  end if;

  v_roles := coalesce(v_opt->'approval'->'required_roles','[]'::jsonb);
  insert into decisions(session_id, stage_key, role, option_key, status, submitted_by, via)
  values (p_session, v_stage->>'key', p_role, p_option,
          case when jsonb_array_length(v_roles) > 0 then 'pending_approval' else 'final' end,
          p_participant, p_via)
  returning id into v_id;

  if jsonb_array_length(v_roles) > 0 then
    v_secs := coalesce((v_opt->'approval'->>'duration_sec')::int, (s.scenario->'settings'->>'approval_duration_sec')::int, 120);
    for r in select jsonb_array_elements_text(v_roles) loop
      if r <> p_role then
        insert into approvals(decision_id, session_id, stage_key, requester_role, approver_role, deadline)
        values (v_id, p_session, v_stage->>'key', p_role, r, now() + make_interval(secs => v_secs));
      end if;
    end loop;
    if not exists (select 1 from approvals where decision_id = v_id) then
      update decisions set status = 'final', outcome = 'applied', finalized_at = clock_timestamp() where id = v_id;
      perform kz_apply(p_session, v_id, v_stage->>'key', p_role, v_opt->'country_effects', v_opt->'group_scores', 'Karar: ' || (v_opt->>'title'));
    end if;
  else
    update decisions set outcome = 'applied', finalized_at = clock_timestamp() where id = v_id;
    perform kz_apply(p_session, v_id, v_stage->>'key', p_role, v_opt->'country_effects', v_opt->'group_scores',
      'Karar: ' || coalesce(v_opt->>'title', p_option));
  end if;

  perform kz_log(p_session, coalesce(p_via,'katilimci'), 'karar_gonderildi',
    jsonb_build_object('decision_id', v_id, 'role', p_role, 'stage', v_stage->>'key', 'option', p_option,
                       'participant', p_participant));
  perform kz_bump(p_session);
  return jsonb_build_object('decision_id', v_id);
end $function$
;

CREATE OR REPLACE FUNCTION public.participant_respond(p_token uuid, p_approval uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p participants; g groups;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı'; end if;
  if not p.is_rep then raise exception 'Onay kararını yalnızca grup temsilcisi verebilir'; end if;
  select * into g from groups where id = p.group_id;
  if not exists (select 1 from approvals where id = p_approval and approver_role = g.role and session_id = p.session_id) then
    raise exception 'Bu talep grubunuza ait değil';
  end if;
  perform kz_respond(p_approval, p_approve, p.id, 'katilimci');
end $function$
;

CREATE OR REPLACE FUNCTION public.participant_submit(p_token uuid, p_option text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare p participants; g groups;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı'; end if;
  if not p.is_rep then raise exception 'Kararı yalnızca grup temsilcisi gönderebilir'; end if;
  select * into g from groups where id = p.group_id;
  return kz_submit(p.session_id, g.role, p_option, p.id, 'katilimci');
end $function$
;

CREATE OR REPLACE FUNCTION public.trg_no_change()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin raise exception 'Kayıtlar değiştirilemez veya silinemez'; end $function$
;

CREATE OR REPLACE FUNCTION public.trg_sim_update()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at := now();
  if new.scenario is distinct from old.scenario and old.status in ('approved','published')
     and new.status = old.status then
    new.status := 'draft'; new.approved_at := null; new.approved_by := null;
  end if;
  return new;
end $function$
;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function join_session(text,text,text,text), get_participant_state(uuid),
  participant_submit(uuid,text), participant_respond(uuid,uuid,boolean),
  get_public_state(text), get_join_info(text) to anon, authenticated;
grant execute on function is_admin(), claim_admin(), admin_approve_simulation(uuid,text),
  admin_create_session(uuid,text), admin_control(uuid,text,int), admin_submit_decision(uuid,text,text),
  admin_respond_approval(uuid,boolean), admin_void_decision(uuid,text),
  admin_adjust_score(uuid,text,text,text,numeric,text), admin_session_scores(uuid),
  admin_public_core(uuid), admin_touch(uuid)
  to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- Yönetici olabilecek e-posta adresi(leri); virgülle birden fazla yazılabilir
insert into app_settings(key, value) values ('admin_email', 'ORNEK@eposta.com')
  on conflict (key) do nothing;
