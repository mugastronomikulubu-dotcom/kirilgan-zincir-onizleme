-- SALT OKUNUR. Migration'dan hemen ÖNCE ve hemen SONRA çalıştırılır; iki çıktı birebir aynı olmalıdır.
-- Her tablo için satır sayısı ve tüm satırların md5 özeti döner. Özet, içerik göstermez (kişisel veri çıktıya yazılmaz).
-- Not: signals ve audit_log, sistem kullanılırken değişir; karşılaştırmayı kimse sistemi kullanmıyorken yapın.
begin transaction read only;
select 'app_settings' as tablo, count(*) as satir, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as ozet from app_settings t
union all select 'admins', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from admins t
union all select 'simulations', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from simulations t
union all select 'scenario_versions', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from scenario_versions t
union all select 'sessions', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from sessions t
union all select 'groups', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from groups t
union all select 'participants', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from participants t
union all select 'decisions', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from decisions t
union all select 'approvals', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from approvals t
union all select 'score_events', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from score_events t
union all select 'audit_log', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from audit_log t
union all select 'signals', count(*), md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from signals t
order by 1;
rollback;
