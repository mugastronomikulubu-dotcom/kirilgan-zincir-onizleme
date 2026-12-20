-- 005: ortak duruma aşama türleri listesi (başlangıç / kriz / final etiketleri için)
create or replace function public.kz_stage_types(p_sc jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(coalesce(st->>'type','decision') order by ord), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_sc->'stages','[]'::jsonb)) with ordinality as t(st, ord);
$$;
revoke all on function public.kz_stage_types(jsonb) from public, anon, authenticated;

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
    'history', v_hist, 'decided', n_dec, 'deciding_total', n_need,
    'stage_types', kz_stage_types(s.scenario));
end $function$;
