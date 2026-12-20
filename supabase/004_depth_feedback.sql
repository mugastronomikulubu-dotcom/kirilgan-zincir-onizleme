-- 004: Kurgu derinliği ve katılımcı geri bildirimi
-- Geriye dönük uyumludur: yeni alanlar olmayan eski senaryolar aynen çalışır.
--  * Seçenek ayrıntıları katılımcıya gider (rationale, implementation, advantages, risks, requirements,
--    short_term, long_term, effects_on_others). Puan etkileri ve gizli notlar gitmez.
--  * option.available_when: seçenek yalnızca önceki bir aşamada belirtilen karar alındıysa görünür/seçilebilir.
--  * conditional_texts[].audience: gelişme yalnızca belirtilen gruplara (gizli) gösterilir.
--  * conditional_texts[].effects: koşul gerçekleştiyse aşama açılırken ülke göstergelerine bir kez uygulanır.
--  * feedback tablosu, katılımcı formu ve yönetici erişimi.

-- Koşul sağlandı mı? (önceki aşamada ilgili grup ilgili seçeneği kesinleşmiş olarak seçti mi)
create or replace function public.kz_cond_met(p_session uuid, p_when jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_when is null or jsonb_typeof(p_when) <> 'object' then true else exists (
    select 1 from decisions d where d.session_id = p_session and d.status = 'final'
      and d.stage_key = p_when->>'stage_key' and d.role = p_when->>'role' and d.option_key = p_when->>'option_key') end;
$$;

-- Aşama açılışı: koşulu gerçekleşen gelişmelerin gösterge etkilerini bir kez uygula
create or replace function public.kz_open_stage(p_session uuid, p_index integer)
returns void language plpgsql security definer set search_path = public as $function$
declare s sessions; v_stage jsonb; v_sec int; ct jsonb; i int := 0; v_reason text;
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
  for ct in select value from jsonb_array_elements(coalesce(v_stage->'conditional_texts','[]'::jsonb)) loop
    i := i + 1;
    if jsonb_typeof(ct->'effects') = 'object' and ct->'effects' <> '{}'::jsonb and kz_cond_met(p_session, ct->'when') then
      v_reason := 'Gelişme ' || (v_stage->>'key') || '#' || i || ': ' || left(coalesce(ct->>'text',''), 120);
      if not exists (select 1 from score_events where session_id = p_session and stage_key = v_stage->>'key'
                     and reason like 'Gelişme ' || (v_stage->>'key') || '#' || i || ':%') then
        perform kz_apply(p_session, null, v_stage->>'key', 'sistem', ct->'effects', '{}'::jsonb, v_reason);
      end if;
    end if;
  end loop;
  perform kz_log(p_session, 'yonetici', 'asama_acildi', jsonb_build_object('index', p_index, 'stage', v_stage->>'key'));
end $function$;

-- Ortak durum: herkese açık gelişmeler (audience boş olanlar)
create or replace function public.kz_public_core(p_session uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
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
            where coalesce(jsonb_array_length(case when jsonb_typeof(ct->'audience') = 'array' then ct->'audience' end), 0) = 0
              and kz_cond_met(s.id, ct->'when'))) end,
    'deadline', s.stage_deadline, 'paused_remaining_sec', s.paused_remaining_sec, 'now', now(),
    'stability', v_scores->'stability', 'indicators', v_scores->'indicators',
    'initial_stability', (select round(sum(coalesce((i->>'initial')::numeric,70)*coalesce((i->>'weight')::numeric,1))
          / nullif(sum(coalesce((i->>'weight')::numeric,1)),0),1)
        from jsonb_array_elements(coalesce(s.scenario->'scoring'->'indicators','[]'::jsonb)) i),
    'indicator_weights', (select coalesce(jsonb_object_agg(i->>'key', coalesce((i->>'weight')::numeric,1)),'{}'::jsonb)
        from jsonb_array_elements(coalesce(s.scenario->'scoring'->'indicators','[]'::jsonb)) i),
    'history', v_hist, 'decided', n_dec, 'deciding_total', n_need);
end $function$;

-- Karar gönderme: koşullu seçenek kontrolü eklendi (gövdenin geri kalanı aynı)
create or replace function public.kz_submit(p_session uuid, p_role text, p_option text, p_participant uuid, p_via text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare s sessions; v_stage jsonb; v_opt jsonb; v_id uuid; v_roles jsonb; r text; v_secs int;
begin
  select * into s from sessions where id = p_session for update;
  if s.status <> 'running' then raise exception 'Simülasyon şu anda karar almaya açık değil'; end if;
  if s.stage_status <> 'open' then raise exception 'Bu aşamada karar süresi kapalı'; end if;
  v_stage := s.scenario->'stages'->s.current_stage;
  if v_stage->'decisions'->p_role is null then raise exception 'Bu aşamada grubunuz için karar yok'; end if;
  v_opt := kz_option(v_stage, p_role, p_option);
  if v_opt is null then raise exception 'Geçersiz seçenek'; end if;
  if not kz_cond_met(p_session, v_opt->'available_when') then
    raise exception 'Bu seçenek, önceki aşamalarda alınan kararlar nedeniyle bu oturumda kullanılamıyor';
  end if;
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
end $function$;

-- Süre dolunca varsayılan seçenek: yalnızca kullanılabilir seçenekler arasından
create or replace function public.kz_close_stage(p_session uuid)
returns void language plpgsql security definer set search_path = public as $function$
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
          where kz_cond_met(p_session, o->'available_when')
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
end $function$;

-- ===== Geri bildirim =====
alter table sessions add column if not exists feedback_mode text not null default 'finish';
do $$ begin
  alter table sessions add constraint sessions_feedback_mode_chk check (feedback_mode in ('finish','open','closed'));
exception when duplicate_object then null; end $$;

create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  participant_id uuid not null references participants on delete cascade,
  role text not null,
  ratings jsonb not null default '{}'::jsonb,
  learned text,
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (participant_id)
);
create index if not exists feedback_session_idx on feedback(session_id);
alter table feedback enable row level security;
drop policy if exists admin_all on feedback;
create policy admin_all on feedback for all to authenticated using (is_admin()) with check (is_admin());
revoke all on feedback from anon;

create or replace function public.kz_feedback_open(s sessions)
returns boolean language sql stable as $$
  select case s.feedback_mode when 'open' then true when 'closed' then false else s.status = 'finished' end;
$$;

-- Katılımcının form durumu
create or replace function public.get_feedback_state(p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare p participants; s sessions; f feedback;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı. Lütfen yeniden giriş yapın.'; end if;
  select * into s from sessions where id = p.session_id;
  select * into f from feedback where participant_id = p.id;
  return jsonb_build_object('open', kz_feedback_open(s), 'mode', s.feedback_mode, 'submitted', f.id is not null,
    'ratings', coalesce(f.ratings, '{}'::jsonb), 'learned', f.learned, 'comment', f.comment);
end $function$;

-- Katılımcı formu gönderir/günceller (form açıkken)
create or replace function public.participant_feedback(p_token uuid, p_ratings jsonb, p_learned text, p_comment text)
returns void language plpgsql security definer set search_path = public as $function$
declare p participants; s sessions; g groups; k text; v jsonb; clean jsonb := '{}'::jsonb;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı. Lütfen yeniden giriş yapın.'; end if;
  select * into s from sessions where id = p.session_id;
  if not kz_feedback_open(s) then raise exception 'Değerlendirme formu şu anda kapalı'; end if;
  select * into g from groups where id = p.group_id;
  for k, v in select key, value from jsonb_each(coalesce(p_ratings, '{}'::jsonb)) loop
    if k !~ '^[a-z_]{1,40}$' then continue; end if;
    if jsonb_typeof(v) <> 'number' or (v)::text::numeric not in (1,2,3,4,5) then
      raise exception 'Puanlar 1 ile 5 arasında olmalı';
    end if;
    clean := clean || jsonb_build_object(k, (v)::text::int);
  end loop;
  if clean = '{}'::jsonb and coalesce(trim(p_comment),'') = '' and coalesce(trim(p_learned),'') = '' then
    raise exception 'Lütfen en az bir soruyu yanıtlayın';
  end if;
  insert into feedback(session_id, participant_id, role, ratings, learned, comment)
  values (s.id, p.id, g.role, clean, left(nullif(trim(p_learned),''), 2000), left(nullif(trim(p_comment),''), 4000))
  on conflict (participant_id) do update set ratings = excluded.ratings, learned = excluded.learned,
    comment = excluded.comment, updated_at = now();
  perform kz_log(s.id, 'katilimci', 'geri_bildirim', jsonb_build_object('participant', p.id, 'role', g.role));
  perform kz_bump(s.id);
end $function$;

-- Yönetici: form açılış kuralını değiştir
create or replace function public.admin_set_feedback(p_session uuid, p_mode text)
returns void language plpgsql security definer set search_path = public as $function$
begin
  perform kz_require_admin();
  if p_mode not in ('finish','open','closed') then raise exception 'Geçersiz geri bildirim durumu'; end if;
  update sessions set feedback_mode = p_mode where id = p_session;
  perform kz_log(p_session, 'yonetici', 'geri_bildirim_durumu', jsonb_build_object('mode', p_mode));
  perform kz_bump(p_session);
end $function$;

-- Katılımcı durumu: ayrıntılı ve koşullu seçenekler, gruba özel gelişmeler, geri bildirim durumu
create or replace function public.get_participant_state(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare p participants; g groups; s sessions; v_stage jsonb; v_role jsonb; si simulations;
  v_out jsonb; v_opts jsonb; v_req jsonb; v_my jsonb; v_hist jsonb; v_mydev jsonb;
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
        'description', o->>'description', 'rationale', o->>'rationale', 'implementation', o->>'implementation',
        'advantages', o->>'advantages', 'risks', o->>'risks', 'requirements', o->>'requirements',
        'short_term', o->>'short_term', 'long_term', o->>'long_term', 'effects_on_others', o->>'effects_on_others',
        'unlocked', jsonb_typeof(o->'available_when') = 'object',
        'needs_approval_from', coalesce(o->'approval'->'required_roles','[]'::jsonb)) order by ord), '[]'::jsonb)
      into v_opts from jsonb_array_elements(coalesce(v_role->'options','[]'::jsonb)) with ordinality as t(o, ord)
     where kz_cond_met(s.id, o->'available_when');
  end if;

  select coalesce(jsonb_agg(ct->>'text'), '[]'::jsonb) into v_mydev
    from jsonb_array_elements(coalesce(v_stage->'conditional_texts','[]'::jsonb)) ct
   where jsonb_typeof(ct->'audience') = 'array' and ct->'audience' ? g.role and kz_cond_met(s.id, ct->'when');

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
      'option_requirements', x.o->>'requirements', 'option_effects_on_others', x.o->>'effects_on_others',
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
    'my_developments', v_mydev,
    'decision', case when v_role is null then null else jsonb_build_object('prompt', v_role->>'prompt', 'options', v_opts) end,
    'my_decision', v_my,
    'requests', v_req,
    'history', v_hist,
    'feedback_open', kz_feedback_open(s),
    'feedback_submitted', exists (select 1 from feedback where participant_id = p.id),
    'report', case when s.report_approved then s.report else null end);
  return v_out;
end $function$;

-- Yetkiler: iç fonksiyonlar dışarıya kapalı, katılımcı uçları anon'a açık
revoke all on function public.kz_cond_met(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.kz_feedback_open(sessions) from public, anon, authenticated;
revoke all on function public.kz_open_stage(uuid, integer) from public, anon, authenticated;
revoke all on function public.kz_public_core(uuid) from public, anon, authenticated;
revoke all on function public.kz_submit(uuid, text, text, uuid, text) from public, anon, authenticated;
revoke all on function public.kz_close_stage(uuid) from public, anon, authenticated;
grant execute on function public.get_feedback_state(uuid) to anon, authenticated;
grant execute on function public.participant_feedback(uuid, jsonb, text, text) to anon, authenticated;
grant execute on function public.get_participant_state(uuid) to anon, authenticated;
revoke all on function public.admin_set_feedback(uuid, text) from public, anon;
grant execute on function public.admin_set_feedback(uuid, text) to authenticated;
