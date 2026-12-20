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
