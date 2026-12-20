-- GERİ DÖNÜŞ 008 -> 007 durumu. Yalnızca 008 uygulandıktan sonra sorun çıkarsa ve AYRI ONAYLA çalıştırın.
-- Fonksiyon gövdeleri depodaki 006/007 sürümlerinden üretildi (supabase/araclar/geri_donus_008.sql üretim betiği: tests/sql/README.md).
-- Canlıda farklı gövde varsa supabase/araclar/00_canli_oncesi_yedek_sorgusu.sql çıktısı esas alınmalıdır.
-- VERİ KORUNUR: 008'in eklediği tablolar ve kolonlar SİLİNMEZ (alt sektör, öneri, ortak karar, lider kayıtları kaybolmasın diye).
-- Tetikleyiciler ve yeni fonksiyonlar kaldırılır; eski akış (grup kodu, temsilci kararı) 007'deki gibi çalışır.
begin;
set local lock_timeout = '10s';
set local statement_timeout = '120s';
drop trigger if exists group_org on public.groups;
drop trigger if exists decision_econ on public.decisions;
do $$ declare r record; begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = any (array['admin_assign_leader', 'admin_end_leader', 'admin_leader_assessment', 'admin_leader_code', 'admin_leader_score', 'admin_participant_set', 'admin_proposal_public', 'admin_public_org', 'admin_send_joint', 'admin_subsector_regen_code', 'admin_subsector_represent', 'admin_subsector_upsert', 'get_org_state', 'get_public_org', 'join_by_code', 'joint_draft_create', 'joint_draft_withdraw', 'joint_vote', 'kz_econ_ref_errors', 'kz_econ_value_errors', 'kz_joint_need', 'kz_joint_send', 'kz_leader', 'kz_leader_total', 'kz_member', 'kz_num', 'kz_num_ok', 'kz_org_on', 'kz_public_org', 'kz_role_of', 'kz_secure_code', 'kz_sub_eligible', 'kz_unique_code', 'kz_validate_org_econ', 'leader_answer_submit', 'leader_send', 'org_message', 'sub_propose', 'sub_withdraw', 'trg_decision_econ', 'trg_group_org']) loop
    execute 'drop function if exists ' || r.sig;
  end loop;
end $$;

-- join_session (006_kullanim_oncesi_duzeltmeler.sql sürümü)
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

-- participant_submit (002_logic.sql sürümü)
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

-- participant_respond (006_kullanim_oncesi_duzeltmeler.sql sürümü)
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

-- kz_validate_scenario (007_sunucu_senaryo_dogrulama.sql sürümü)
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

revoke all on function public.join_session(text,text,text,text), public.participant_submit(uuid,text), public.participant_respond(uuid,uuid,boolean) from public;
grant execute on function public.join_session(text,text,text,text), public.participant_submit(uuid,text), public.participant_respond(uuid,uuid,boolean) to anon, authenticated;
revoke all on function public.kz_validate_scenario(jsonb) from public, anon;
grant execute on function public.kz_validate_scenario(jsonb) to authenticated;
-- İsteğe bağlı, VERİ SİLER (yalnızca ayrıca karar verilirse, yorumdan çıkarın):
-- drop table if exists joint_votes, joint_drafts, org_messages, sub_proposals, leader_answers, leader_assignments, econ_events cascade;
-- alter table participants drop column if exists subsector_id; drop table if exists subsectors cascade;
-- alter table participants drop column if exists kind, drop column if exists active;
-- alter table groups drop column if exists leader_code, drop column if exists leader_code_active, drop column if exists leader_participant_id, drop column if exists leader_login_id;
-- alter table sessions drop column if exists leader_assessment_open;
commit;
