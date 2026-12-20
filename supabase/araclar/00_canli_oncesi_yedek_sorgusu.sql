-- SALT OKUNUR. Supabase SQL Editor'de çalıştırın; veri veya yapı değiştirmez (read only işlem, sonunda rollback).
-- 006/007 uygulanmadan ÖNCE çalıştırılıp çıktısı (CSV/JSON indir) saklanmalıdır: bu, canlıya özel geri dönüş kaynağıdır.
begin transaction read only;

-- 1) 006 ve 007'nin değiştireceği fonksiyonların canlıdaki tam tanımı, yetkileri ve özeti
select p.oid::regprocedure::text as fonksiyon,
       md5(pg_get_functiondef(p.oid)) as ozet,
       p.proacl::text as yetkiler,
       pg_get_functiondef(p.oid) as tanim
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.proname in ('get_join_info','get_participant_state','get_public_state','join_session','kz_cond_met',
                    'kz_expire_approvals','participant_respond','admin_approve_simulation','trg_sim_update',
                    'kz_tick_approvals','kz_validate_scenario')
order by 1;
-- Depodaki 001–005 ile birebir aynıysa beklenen özetler:
--   admin_approve_simulation(uuid,text)      da2038be93361fab14390dd3e47db50e
--   get_join_info(text)                      041c1070da3d12e8fa7f9d4181875e30
--   get_participant_state(uuid)              5d41199a686c321c28e3ab5131c11342
--   get_public_state(text)                   84f7bece6f6708488087e50d0bc70b52
--   join_session(text,text,text,text)        8b83dd390b626c98d1ab968b08e9e8c6
--   kz_cond_met(uuid,jsonb)                  2d5b6e21db944d6f1512a6b0de5c148d
--   kz_expire_approvals(uuid,boolean)        a09196441cb78317a74396168bbd90b0
--   participant_respond(uuid,uuid,boolean)   f3e4e4e7fa7a15c709355a7af159bd16
--   trg_sim_update()                         8d789f3c22f621eb78ad9d897997b659
--   kz_tick_approvals / kz_validate_scenario: satır OLMAMALI (henüz yok)
-- 006+007 uygulandıktan SONRA beklenen özetler (doğrulama için aynı sorgu yeniden çalıştırılır):
--   admin_approve_simulation(uuid,text)      cfa89ee254076e93d2394ad0febb2448
--   get_join_info(text)                      d2d308471b79e0f1d3ebe4247219e618
--   get_participant_state(uuid)              8b2dd0a5a0a9cf4244759328a05f9534
--   get_public_state(text)                   fdafb23ff8d44475e256a3485029fa50
--   join_session(text,text,text,text)        694f61cc6b890c8b57f69490a25e3c1e
--   kz_cond_met(uuid,jsonb)                  bf2a17fc4177a164357ecf9316332d87
--   kz_expire_approvals(uuid,boolean)        bde9e3d9a82d31ea3cafd3f31d1fd92a
--   kz_tick_approvals(uuid)                  9b08fcca39e149e4f3863965ac9fcbea
--   kz_validate_scenario(jsonb)              b3e61dad48392b08c55f7aa0c448b13d
--   participant_respond(uuid,uuid,boolean)   16c8edb2ad5eef9e254ebb925f050e2d
--   trg_sim_update()                         1ff8878e9a4bca11120fa97b1d7a4334
-- Not: Özetler yerel PostgreSQL 16 ile üretildi; canlı PostgreSQL 17'dir. Bir özet tutmazsa önce 'tanim' sütunundaki
-- metin depodaki dosyayla elle karşılaştırılmalıdır (sürüm kaynaklı biçim farkı olabilir); fark varsa geçiş durdurulur.

-- 2) audit_log politikaları (006 değiştirir). Beklenen: tek satır admin_all, ALL, {authenticated}, is_admin(), is_admin()
select policyname, cmd, roles::text, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'audit_log';

-- 3) simulations tetikleyicileri (007 sim_insert_guard ekler). Beklenen: yalnız sim_update
select tgname, pg_get_triggerdef(oid) from pg_trigger where tgrelid = 'public.simulations'::regclass and not tgisinternal;

-- 4) Yürüyen oturum var mı? (uygulama anında running/paused canlı oturum OLMAMALI)
select id, simulation_id, mode, status, archived from sessions where not archived and status in ('running','paused');

rollback;
