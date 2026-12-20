-- SALT OKUNUR. 008 uygulandıktan sonra, canlı oturum sırasında veya rapor öncesi ekonomi verisinin tutarlılığını denetler.
-- Her satır bir tutarsızlık türünü ve sayısını verir; sağlıklı sistemde bütün sayılar 0 olmalıdır. Kişisel veri döndürmez.
begin transaction read only;
-- 1) Kesinleşmiş, ekonomi etkisi tanımlı karar için ekonomi olayı eksik
select 'olay_eksik' as denetim, count(*) as adet
  from decisions d join sessions s on s.id = d.session_id
 where jsonb_typeof(s.scenario->'economy') = 'object' and d.status = 'final' and d.outcome is not null and d.outcome <> 'revote'
   and jsonb_array_length(coalesce(case
         when d.outcome like 'fallback:%' then kz_option(kz_stage_by_key(s.scenario, d.stage_key), d.role, substr(d.outcome, 10))->'econ'
         when d.outcome = 'rejected' then kz_option(kz_stage_by_key(s.scenario, d.stage_key), d.role, d.option_key)->'approval'->'on_reject'->'econ'
         else kz_option(kz_stage_by_key(s.scenario, d.stage_key), d.role, d.option_key)->'econ' end, '[]'::jsonb)) > 0
   and not exists (select 1 from econ_events e where e.decision_id = d.id)
-- 2) Ekonomi olayı senaryodaki seçeneğin etkisinden farklı (sonradan değiştirilmiş veri)
union all select 'olay_etkisi_senaryodan_farkli', count(*)
  from econ_events e join decisions d on d.id = e.decision_id join sessions s on s.id = e.session_id
 where e.effects is distinct from (case
         when d.outcome like 'fallback:%' then kz_option(kz_stage_by_key(s.scenario, d.stage_key), d.role, substr(d.outcome, 10))->'econ'
         when d.outcome = 'rejected' then kz_option(kz_stage_by_key(s.scenario, d.stage_key), d.role, d.option_key)->'approval'->'on_reject'->'econ'
         else kz_option(kz_stage_by_key(s.scenario, d.stage_key), d.role, d.option_key)->'econ' end)
-- 3) Geçersiz sayılmış (void) karara ait etkin ekonomi olayı
union all select 'gecersiz_karara_etkin_olay', count(*)
  from econ_events e join decisions d on d.id = e.decision_id where d.status = 'void' and not e.voided
-- 4) Olayın dönemi kararın aşamasının sırasıyla uyuşmuyor
union all select 'donem_uyusmazligi', count(*)
  from econ_events e join sessions s on s.id = e.session_id
 where e.period <> coalesce((select (t.ord - 1)::int from jsonb_array_elements(s.scenario->'stages') with ordinality t(x, ord) where t.x->>'key' = e.stage_key limit 1), -1)
-- 5) Olayın rolü/aşaması kararla uyuşmuyor
union all select 'karar_rol_asama_uyusmazligi', count(*)
  from econ_events e join decisions d on d.id = e.decision_id where e.role <> d.role or e.stage_key <> d.stage_key or e.session_id <> d.session_id
-- 6) Ortak karar iletildi ama karar kaydı yok
union all select 'iletilen_ortak_karar_kaydi_yok', count(*)
  from joint_drafts j where j.status = 'iletildi' and j.decision_id is null
-- 7) Ortak oy, taslağın ana aktörüne ait olmayan alt sektörden
union all select 'baska_aktorun_oyu', count(*)
  from joint_votes v join joint_drafts j on j.id = v.draft_id join subsectors ss on ss.id = v.subsector_id where ss.role <> j.role or ss.session_id <> j.session_id
order by 1;
rollback;
