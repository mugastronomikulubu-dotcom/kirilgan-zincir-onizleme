-- 006 + 007 tek işlem. YALNIZCA ayrı onaydan ve supabase/araclar/00_canli_oncesi_yedek_sorgusu.sql çıktısı kaydedildikten sonra.
begin;
-- Kilit beklemesi sınırlı: yürüyen işlemler nedeniyle 10 sn içinde kilit alınamazsa işlem tümüyle geri alınır.
set local lock_timeout = '10s';
set local statement_timeout = '120s';
-- 006: Kullanım öncesi düzeltmeler (20 Aralık 2026 denetimi)
-- Simülasyon tasarımı değişmez: roller, aşamalar, karar/onay/ret/yedek mekanizmaları,
-- puanlama, rapor ve geri bildirim aynen korunur. Yalnızca hatalı çalışan kenar durumlar düzeltilir.
-- Tablo veya kolon değişikliği yoktur; mevcut satırlar güncellenmez veya silinmez.
--
--  1. Bitmiş oturuma yeni katılım engellenir (join_session). get_join_info 'finished' bilgisi döner;
--     mevcut katılımcıların rapor ve geri bildirim erişimi korunur.
--  2. Koşullu seçenek/gelişme yalnızca gerçekten uygulanmış kararla tetiklenir (kz_cond_met).
--  3. Onay süresi yönetici paneli açık olmasa da sunucuda uygulanır:
--     kz_tick_approvals katılımcı ve projeksiyon durum sorgularında çağrılır; süresi geçmiş talebe
--     katılımcı yanıtı kabul edilmez; eşzamanlı sorgular aynı talebi iki kez işlemez.
--  4. audit_log: yönetici kayıt okuyup ekleyebilir, silemez (UPDATE zaten tetikleyiciyle engelli).

-- ===== 1. Bitmiş oturuma katılım =====
create or replace function public.join_session(p_slug text, p_role text, p_code text, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare v_sess uuid; g groups; n int; v_tok uuid; v_name text;
begin
  v_sess := kz_live_session(p_slug);
  if v_sess is null then raise exception 'Bu bağlantı için yayında bir simülasyon yok'; end if;
  if exists (select 1 from sessions where id = v_sess and status = 'finished') then
    raise exception 'Bu simülasyon sona erdi; yeni katılım alınmıyor.';
  end if;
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
end $function$;

create or replace function public.get_join_info(p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare v_sess uuid; v_sc jsonb; v_name text; v_status text;
begin
  v_sess := kz_live_session(p_slug);
  if v_sess is null then return null; end if;
  select se.scenario, si.name, se.status into v_sc, v_name, v_status
    from sessions se join simulations si on si.id = se.simulation_id where se.id = v_sess;
  return jsonb_build_object('session_id', v_sess, 'simulation_name', v_name,
    'finished', v_status = 'finished',
    'roles', (select jsonb_object_agg(k, coalesce(v_sc->'roles'->k->>'name', k))
              from unnest(array['uretici','tedarikci','isletme','kamu','tuketici']) k));
end $function$;

-- ===== 2. Koşul yalnızca uygulanmış kararla sağlanır =====
-- Uygulanmış sayılanlar: doğrudan uygulanan (applied), onaylanan (approved), süre dolunca varsayılan
-- (timeout_default) ve ret sonrası yedek olarak uygulanan seçenek (fallback:<anahtar>).
-- Reddedilen (rejected), yeniden oylamaya düşen (rejected_revote) ve iptal edilen (void) kararlar koşul sağlamaz.
create or replace function public.kz_cond_met(p_session uuid, p_when jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select case when p_when is null or jsonb_typeof(p_when) <> 'object' then true else exists (
    select 1 from decisions d where d.session_id = p_session and d.status = 'final'
      and d.stage_key = p_when->>'stage_key' and d.role = p_when->>'role'
      and ((d.option_key = p_when->>'option_key' and d.outcome in ('applied','approved','timeout_default'))
           or d.outcome = 'fallback:' || (p_when->>'option_key'))) end;
$$;
revoke all on function public.kz_cond_met(uuid, jsonb) from public, anon, authenticated;

-- ===== 3. Onay süresi sunucuda =====
-- Aynı talebin eşzamanlı sorgularda iki kez işlenmemesi için kilitli satırlar atlanır.
create or replace function public.kz_expire_approvals(p_session uuid, p_force boolean)
returns integer language plpgsql security definer set search_path = public as $function$
declare a record; n int := 0; v_beh text;
begin
  select coalesce(scenario->'settings'->>'approval_timeout_behavior','reject') into v_beh from sessions where id = p_session;
  for a in select * from approvals where session_id = p_session and status = 'pending'
           and (p_force or (deadline is not null and deadline < now()))
           order by created_at for update skip locked loop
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
end $function$;
revoke all on function public.kz_expire_approvals(uuid, boolean) from public, anon, authenticated;

-- Süresi geçmiş talep yoksa hiçbir şey yazmaz (ucuz kontrol).
create or replace function public.kz_tick_approvals(p_session uuid)
returns integer language plpgsql security definer set search_path = public as $function$
declare n int := 0;
begin
  if p_session is null then return 0; end if;
  if exists (select 1 from approvals where session_id = p_session and status = 'pending'
             and deadline is not null and deadline < now()) then
    n := kz_expire_approvals(p_session, false);
    if n > 0 then perform kz_bump(p_session); end if;
  end if;
  return n;
end $function$;
revoke all on function public.kz_tick_approvals(uuid) from public, anon, authenticated;

-- Süresi geçmiş talebe katılımcı yanıtı kabul edilmez (yönetici müdahalesi korunur).
create or replace function public.participant_respond(p_token uuid, p_approval uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $function$
declare p participants; g groups;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı'; end if;
  if not p.is_rep then raise exception 'Onay kararını yalnızca grup temsilcisi verebilir'; end if;
  select * into g from groups where id = p.group_id;
  if not exists (select 1 from approvals where id = p_approval and approver_role = g.role and session_id = p.session_id) then
    raise exception 'Bu talep grubunuza ait değil';
  end if;
  if exists (select 1 from approvals where id = p_approval and status = 'pending'
             and deadline is not null and deadline < now()) then
    raise exception 'Bu onay talebinin süresi doldu; senaryodaki süre kuralı uygulanacak.';
  end if;
  perform kz_respond(p_approval, p_approve, p.id, 'katilimci');
end $function$;

-- Projeksiyon durumu: önce süresi geçmiş talepler sonuçlandırılır.
create or replace function public.get_public_state(p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare v_sess uuid; v_name text;
begin
  v_sess := kz_live_session(p_slug);
  if v_sess is null then return null; end if;
  perform kz_tick_approvals(v_sess);
  select si.name into v_name from simulations si join sessions se on se.simulation_id = si.id where se.id = v_sess;
  return kz_public_core(v_sess) || jsonb_build_object('simulation_name', v_name);
end $function$;

-- Katılımcı durumu (004'teki gövde aynen; yalnızca başa kz_tick_approvals eklendi).
create or replace function public.get_participant_state(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare p participants; g groups; s sessions; v_stage jsonb; v_role jsonb; si simulations;
  v_out jsonb; v_opts jsonb; v_req jsonb; v_my jsonb; v_hist jsonb; v_mydev jsonb;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı. Lütfen yeniden giriş yapın.'; end if;
  perform kz_tick_approvals(p.session_id);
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

grant execute on function public.join_session(text, text, text, text), public.get_join_info(text),
  public.get_public_state(text), public.get_participant_state(uuid),
  public.participant_respond(uuid, uuid, boolean) to anon, authenticated;

-- ===== 4. audit_log silinemez =====
-- Yalnızca okuma ve ekleme politikası; DELETE için politika yok, bu yüzden silme 0 satır etkiler.
-- Prova oturumu silindiğinde bağlı kayıtların zincirleme silinmesi (ON DELETE CASCADE) RLS'e tabi değildir
-- ve çalışmaya devam eder.
drop policy if exists admin_all on audit_log;
drop policy if exists admin_select on audit_log;
drop policy if exists admin_insert on audit_log;
create policy admin_select on audit_log for select to authenticated using (is_admin());
create policy admin_insert on audit_log for insert to authenticated with check (is_admin());

-- 007: Sunucu tarafı senaryo doğrulaması (20 Aralık 2026 ek güvenlik kontrolü)
-- Amaç: Kontrol sekmesindeki "hata" düzeyindeki sorunlar varken senaryonun onaylanması
-- yalnızca arayüzde değil sunucuda da engellenir; doğrudan RPC veya tablo yazımıyla aşılamaz.
-- Tasarım değişmez: yalnızca lib/scenario.ts validateScenario() içindeki "hata" kuralları SQL'e aktarıldı.
-- "uyari" ve "oneri" düzeyindeki maddeler onayı engellemez (arayüzle aynı).
-- Tablo/kolon değişikliği yoktur; mevcut satırlar güncellenmez. Tekrar çalıştırılabilir.
-- Not: Daha önce onaylanmış senaryolar geriye dönük yeniden doğrulanmaz; yalnızca yeni onaylar denetlenir.

-- lib/scenario.ts validateScenario() "hata" kurallarının SQL karşılığı. Hata mesajları dizisi döner (boşsa hata yok).
create or replace function public.kz_validate_scenario(p_sc jsonb)
returns jsonb language plpgsql immutable set search_path = public as $function$
declare
  out jsonb := '[]'::jsonb;
  v_stages jsonb := case when jsonb_typeof(p_sc->'stages') = 'array' then p_sc->'stages' else '[]'::jsonb end;
  v_ind text[]; v_crit text[]; v_keys text[] := '{}';
  st jsonb; si int; r text; d jsonb; o jsonb; w jsonb; c jsonb; k text; ctx text; octx text;
  v_opts jsonb; v_okeys text[]; n_always int; ref int; v_rej jsonb; v_wsum numeric;
  -- yardımcı: aşama dizinini anahtarla bul
begin
  select coalesce(array_agg(i->>'key'), '{}') into v_ind
    from jsonb_array_elements(case when jsonb_typeof(p_sc->'scoring'->'indicators') = 'array' then p_sc->'scoring'->'indicators' else '[]'::jsonb end) i;
  select coalesce(array_agg(i->>'key'), '{}') into v_crit
    from jsonb_array_elements(case when jsonb_typeof(p_sc->'scoring'->'criteria') = 'array' then p_sc->'scoring'->'criteria' else '[]'::jsonb end) i;

  if jsonb_array_length(v_stages) = 0 then out := out || to_jsonb('Senaryoda hiç aşama yok'::text); end if;

  for si in 0 .. jsonb_array_length(v_stages) - 1 loop
    st := v_stages->si;
    if (st->>'key') = any (v_keys) then out := out || to_jsonb('Aşama anahtarı tekrarlanıyor: ' || coalesce(st->>'key','')); end if;
    v_keys := v_keys || coalesce(st->>'key','');
    if coalesce(trim(st->>'title'),'') = '' then out := out || to_jsonb((si + 1) || '. aşamanın başlığı yok'); end if;

    if jsonb_typeof(st->'decisions') = 'object' then
      for r, d in select key, value from jsonb_each(st->'decisions') loop
        if d is null or jsonb_typeof(d) = 'null' then continue; end if;
        ctx := coalesce(st->>'title','') || ' / ' || r;
        v_opts := case when jsonb_typeof(d->'options') = 'array' then d->'options' else '[]'::jsonb end;
        if jsonb_array_length(v_opts) < 2 then out := out || to_jsonb(ctx || ': en az 2 seçenek gerekli'); end if;
        select count(*) into n_always from jsonb_array_elements(v_opts) x where jsonb_typeof(x->'available_when') is distinct from 'object';
        if jsonb_array_length(v_opts) >= 2 and n_always < 2 then
          out := out || to_jsonb(ctx || ': koşulsuz en az 2 seçenek olmalı');
        end if;
        v_okeys := '{}';
        for o in select value from jsonb_array_elements(v_opts) loop
          octx := ctx || ' / "' || coalesce(o->>'title','') || '"';
          if jsonb_typeof(o->'available_when') = 'object' then
            w := o->'available_when';
            select (t.ord - 1)::int into ref from jsonb_array_elements(v_stages) with ordinality t(s, ord) where t.s->>'key' = w->>'stage_key' limit 1;
            if ref is null or ref >= si or not exists (
                 select 1 from jsonb_array_elements(case when jsonb_typeof(v_stages->ref->'decisions'->(w->>'role')->'options') = 'array'
                                                         then v_stages->ref->'decisions'->(w->>'role')->'options' else '[]'::jsonb end) x
                  where x->>'key' = w->>'option_key') then
              out := out || to_jsonb(octx || ': açılma koşulu önceki bir aşamadaki geçerli bir seçeneğe bağlı değil');
            end if;
            ref := null;
          end if;
          if (o->>'key') = any (v_okeys) then out := out || to_jsonb(octx || ': seçenek anahtarı tekrarlanıyor'); end if;
          v_okeys := v_okeys || coalesce(o->>'key','');
          if jsonb_typeof(o->'country_effects') = 'object' then
            for k in select jsonb_object_keys(o->'country_effects') loop
              if not (k = any (v_ind)) then out := out || to_jsonb(octx || ': tanımsız gösterge "' || k || '"'); end if;
            end loop;
          end if;
          if jsonb_typeof(o->'group_scores') = 'object' then
            for k in select jsonb_object_keys(o->'group_scores') loop
              if not (k = any (v_crit)) then out := out || to_jsonb(octx || ': tanımsız ölçüt "' || k || '"'); end if;
            end loop;
          end if;
          if jsonb_typeof(o->'approval') = 'object' then
            if jsonb_typeof(o->'approval'->'required_roles') is distinct from 'array'
               or jsonb_array_length(o->'approval'->'required_roles') = 0 then
              out := out || to_jsonb(octx || ': onay istenen grup belirtilmemiş');
            elsif (o->'approval'->'required_roles') ? r then
              out := out || to_jsonb(octx || ': grup kendi kararını onaylayamaz');
            end if;
            v_rej := o->'approval'->'on_reject';
            if jsonb_typeof(v_rej) = 'object' and v_rej->>'type' = 'fallback' and not exists (
                 select 1 from jsonb_array_elements(v_opts) x where x->>'key' = v_rej->>'option_key' and x->>'key' is distinct from o->>'key') then
              out := out || to_jsonb(octx || ': ret sonrası alternatif seçenek geçersiz');
            end if;
          end if;
        end loop;
      end loop;
    end if;

    if jsonb_typeof(st->'conditional_texts') = 'array' then
      for c in select value from jsonb_array_elements(st->'conditional_texts') loop
        if jsonb_typeof(c->'effects') = 'object' then
          for k in select jsonb_object_keys(c->'effects') loop
            if not (k = any (v_ind)) then out := out || to_jsonb('"' || coalesce(st->>'title','') || '": gelişme etkisinde tanımsız gösterge "' || k || '"'); end if;
          end loop;
        end if;
        select (t.ord - 1)::int into ref from jsonb_array_elements(v_stages) with ordinality t(s, ord) where t.s->>'key' = c->'when'->>'stage_key' limit 1;
        if ref is null then
          out := out || to_jsonb('"' || coalesce(st->>'title','') || '": gelişme metni bilinmeyen aşamaya bağlı');
        elsif ref >= si then
          out := out || to_jsonb('"' || coalesce(st->>'title','') || '": gelişme metni sonraki bir aşamaya bağlı (bağlantı hatası)');
        elsif not exists (
             select 1 from jsonb_array_elements(case when jsonb_typeof(v_stages->ref->'decisions'->(c->'when'->>'role')->'options') = 'array'
                                                     then v_stages->ref->'decisions'->(c->'when'->>'role')->'options' else '[]'::jsonb end) x
              where x->>'key' = c->'when'->>'option_key') then
          out := out || to_jsonb('"' || coalesce(st->>'title','') || '": gelişme metni bilinmeyen seçeneğe bağlı');
        end if;
        ref := null;
      end loop;
    end if;
  end loop;

  select coalesce(sum(case when jsonb_typeof(i->'weight') = 'number' then (i->>'weight')::numeric else 0 end), 0) into v_wsum
    from jsonb_array_elements(case when jsonb_typeof(p_sc->'scoring'->'indicators') = 'array' then p_sc->'scoring'->'indicators' else '[]'::jsonb end) i;
  if v_wsum <= 0 then out := out || to_jsonb('Gösterge ağırlıklarının toplamı sıfır'::text); end if;
  return out;
end $function$;
-- Saf fonksiyon (veri okumaz). Tablo tetikleyicisi yönetici adına çalıştığı için authenticated çalıştırabilmeli.
revoke all on function public.kz_validate_scenario(jsonb) from public, anon;
grant execute on function public.kz_validate_scenario(jsonb) to authenticated;

-- Onay RPC'si: kritik hata varsa reddeder (003'teki gövde + doğrulama).
create or replace function public.admin_approve_simulation(p_sim uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $function$
declare v_sc jsonb; v_st text; v_err jsonb;
begin
  perform kz_require_admin();
  select scenario, status into v_sc, v_st from simulations where id = p_sim;
  if not found then raise exception 'Simülasyon bulunamadı'; end if;
  if jsonb_array_length(coalesce(v_sc->'stages','[]'::jsonb)) = 0 then raise exception 'Senaryoda aşama yok'; end if;
  v_err := kz_validate_scenario(v_sc);
  if jsonb_array_length(v_err) > 0 then
    raise exception 'Senaryoda % kritik hata var; Kontrol sekmesindeki hatalar giderilmeden onaylanamaz. İlk hata: %',
      jsonb_array_length(v_err), v_err->>0;
  end if;
  update simulations set status = case when v_st = 'published' then 'published' else 'approved' end,
    approved_at = now(), approved_by = auth.uid() where id = p_sim;
  insert into scenario_versions(simulation_id, scenario, note, created_by) values (p_sim, v_sc, coalesce(p_note,'Onaylandı'), auth.uid());
  insert into audit_log(simulation_id, actor, action, detail) values (p_sim, 'yonetici', 'simulasyon_onaylandi', '{}');
end $function$;
revoke all on function public.admin_approve_simulation(uuid, text) from public, anon;
grant execute on function public.admin_approve_simulation(uuid, text) to authenticated;

-- Tablo düzeyinde koruma: onay alanı RPC dışından (doğrudan tablo yazımıyla) da hatalı senaryoya verilemez.
-- 003'teki onay düşürme kuralı aynen korunur.
create or replace function public.trg_sim_update() returns trigger language plpgsql as $function$
declare v_err jsonb;
begin
  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if new.scenario is distinct from old.scenario then
      new.approved_at := null; new.approved_by := null;
      if old.status = 'approved' and new.status = old.status then new.status := 'draft'; end if;
    end if;
  end if;
  if new.approved_at is not null and (tg_op = 'INSERT' or old.approved_at is distinct from new.approved_at) then
    v_err := kz_validate_scenario(new.scenario);
    if jsonb_array_length(v_err) > 0 then
      raise exception 'Senaryoda % kritik hata var; onaylanamaz. İlk hata: %', jsonb_array_length(v_err), v_err->>0;
    end if;
  end if;
  return new;
end $function$;
revoke all on function public.trg_sim_update() from public, anon, authenticated;
drop trigger if exists sim_insert_guard on simulations;
create trigger sim_insert_guard before insert on simulations for each row execute function trg_sim_update();

commit;
