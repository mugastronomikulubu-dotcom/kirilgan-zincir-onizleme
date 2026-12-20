-- SALT OKUNUR. Supabase SQL Editor'de çalıştırın; tek hücrelik JSON döner. Kişisel veri içermez
-- (katılımcı, grup kodu, kayıt alınmaz; yalnızca senaryo içerikleri ve durum alanları).
-- Çıktıyı canli_senaryolar.json olarak kaydedip iletin; yerelde kz_validate_scenario ve arayüz doğrulayıcısıyla denetlenir.
begin transaction read only;
select jsonb_build_object(
  'alindi', now(),
  'simulations', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'name', name, 'status', status, 'approved_at', approved_at, 'updated_at', updated_at, 'scenario', scenario)
      order by created_at), '[]'::jsonb) from simulations),
  'live_sessions', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', id, 'simulation_id', simulation_id, 'status', status, 'archived', archived, 'scenario', scenario)
      order by created_at), '[]'::jsonb) from sessions where mode = 'live')
)::text as disa_aktarim;
rollback;
