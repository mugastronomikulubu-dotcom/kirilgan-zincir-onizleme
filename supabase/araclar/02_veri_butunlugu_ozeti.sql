-- SALT OKUNUR. Migration'dan hemen ÖNCE ve hemen SONRA çalıştırılır; iki çıktı birebir aynı olmalıdır.
-- Her tablo için satır sayısı ve tüm satırların md5 özeti döner. Özet, içerik göstermez (kişisel veri çıktıya yazılmaz).
-- 008'in mevcut tablolara eklediği kolonlar (sessions, groups, participants) özetten çıkarılır; böylece 008 öncesi ve
-- sonrası karşılaştırılabilir. Mevcut kolonlardaki tek bir değişiklik bile özeti değiştirir.
-- Not: signals ve audit_log, sistem kullanılırken değişir; karşılaştırmayı kimse sistemi kullanmıyorken yapın.
begin transaction read only;
select 'app_settings' as tablo, count(*) as satir, md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) as ozet from app_settings t
union all select 'admins', count(*), md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) from admins t
union all select 'simulations', count(*), md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) from simulations t
union all select 'scenario_versions', count(*), md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) from scenario_versions t
union all select 'sessions', count(*), md5(coalesce(string_agg((to_jsonb(t) - '{leader_assessment_open}'::text[])::text, '|' order by (to_jsonb(t) - '{leader_assessment_open}'::text[])::text), '')) from sessions t
union all select 'groups', count(*), md5(coalesce(string_agg((to_jsonb(t) - '{leader_code,leader_code_active,leader_participant_id,leader_login_id}'::text[])::text, '|' order by (to_jsonb(t) - '{leader_code,leader_code_active,leader_participant_id,leader_login_id}'::text[])::text), '')) from groups t
union all select 'participants', count(*), md5(coalesce(string_agg((to_jsonb(t) - '{kind,active,subsector_id}'::text[])::text, '|' order by (to_jsonb(t) - '{kind,active,subsector_id}'::text[])::text), '')) from participants t
union all select 'decisions', count(*), md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) from decisions t
union all select 'approvals', count(*), md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) from approvals t
union all select 'score_events', count(*), md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) from score_events t
union all select 'audit_log', count(*), md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) from audit_log t
union all select 'signals', count(*), md5(coalesce(string_agg((to_jsonb(t))::text, '|' order by (to_jsonb(t))::text), '')) from signals t
order by 1;
rollback;
