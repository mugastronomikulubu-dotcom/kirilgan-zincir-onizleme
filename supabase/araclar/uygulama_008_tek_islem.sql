-- 008 tek işlem. ÖN KOŞUL: 006 ve 007 uygulanmış olmalı (uygulama_006_007_tek_islem.sql).
-- YALNIZCA ayrı onaydan ve supabase/araclar/00_canli_oncesi_yedek_sorgusu.sql çıktısı kaydedildikten sonra.
begin;
set local lock_timeout = '10s';
set local statement_timeout = '120s';
-- 008: Alt sektörler, liderlik, iki aşamalı karar ve kaynak ekonomisi (izole geliştirme, 20 Aralık 2026)
-- ÖN KOŞUL: 006 ve 007 uygulanmış olmalı (bu dosya 006'daki join_session/participant_respond ve
--           007'deki kz_validate_scenario gövdelerini temel alır).
-- İlke: Bütün yeni davranışlar senaryoda "organization.enabled = true" ya da "economy" varsa devreye girer.
--       Bu alanları taşımayan mevcut senaryolar (ör. 7 aşamalı canlı kurgu) önceki gibi çalışır.
-- Mevcut tablolardaki satırlar güncellenmez; yalnızca yeni kolonlar varsayılan değerlerle eklenir.
-- Tekrar çalıştırılabilir (if not exists / create or replace).

-- ===== 1. Tablolar =====
alter table participants add column if not exists kind text not null default 'grup';
do $$ begin
  alter table participants add constraint participants_kind_chk check (kind in ('grup','alt_sektor','lider'));
exception when duplicate_object then null; end $$;
alter table participants add column if not exists active boolean not null default true;

create table if not exists subsectors (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  group_id uuid not null references groups on delete cascade,
  role text not null,
  key text not null,
  name text not null,
  description text not null default '',
  enabled boolean not null default true,
  code text not null,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  unique (session_id, role, key),
  unique (session_id, code)
);
create index if not exists idx_subsectors_group on subsectors(group_id);
alter table participants add column if not exists subsector_id uuid references subsectors on delete set null;
-- Temsil: katılımcısı olmayan bir alt sektörü aynı ana aktörün başka bir alt sektörü temsil edebilir
-- (ör. Kamu'da 11 alt sektör, 10 katılımcı). Temsil edilen alt sektörün oyu temsil eden alt sektörün oyuyla birlikte verilir.
alter table subsectors add column if not exists represented_by uuid references subsectors on delete set null;

alter table groups add column if not exists leader_code text;
alter table groups add column if not exists leader_code_active boolean not null default false;
alter table groups add column if not exists leader_participant_id uuid references participants on delete set null;
alter table groups add column if not exists leader_login_id uuid references participants on delete set null;

alter table sessions add column if not exists leader_assessment_open boolean not null default false;

create table if not exists leader_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  role text not null,
  participant_id uuid not null unique references participants on delete cascade,
  answers jsonb not null default '{}'::jsonb,
  auto_scores jsonb not null default '{}'::jsonb,
  admin_scores jsonb not null default '{}'::jsonb,
  total numeric not null default 0,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_leader_answers_session on leader_answers(session_id);

create table if not exists leader_assignments (
  id bigserial primary key,
  session_id uuid not null references sessions on delete cascade,
  role text not null,
  participant_id uuid references participants on delete set null,
  display_name text not null,
  total numeric,
  reason text,
  assigned_at timestamptz not null default clock_timestamp(),
  ended_at timestamptz,
  end_reason text
);
create index if not exists idx_leader_assign_session on leader_assignments(session_id);

create table if not exists sub_proposals (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  stage_key text not null,
  role text not null,
  subsector_id uuid not null references subsectors on delete cascade,
  participant_id uuid references participants on delete set null,
  option_key text not null,
  rationale text not null default '' check (length(rationale) <= 1500),
  is_public boolean not null default false,
  withdrawn boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_sub_prop_session on sub_proposals(session_id, stage_key, role);

create table if not exists org_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  stage_key text,
  from_role text not null,
  subsector_id uuid references subsectors on delete set null,
  participant_id uuid references participants on delete set null,
  from_leader boolean not null default false,
  kind text not null check (kind in ('mesaj','itiraz','destek','gorus','talep')),
  target_proposal_id uuid references sub_proposals on delete set null,
  target_role text,
  body text not null check (length(body) between 1 and 1000),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_org_msg_session on org_messages(session_id, stage_key);

create table if not exists joint_drafts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  stage_key text not null,
  role text not null,
  kind text not null check (kind in ('karar','onay')),
  option_key text,
  approval_id uuid references approvals on delete cascade,
  approve boolean,
  note text not null default '' check (length(note) <= 1500),
  status text not null default 'acik' check (status in ('acik','iletildi','geri_cekildi')),
  created_by uuid references participants on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  sent_at timestamptz,
  sent_via text,
  support_count int, required_count int, eligible_count int,
  decision_id uuid references decisions on delete set null
);
create index if not exists idx_joint_session on joint_drafts(session_id, stage_key, role);
create unique index if not exists joint_one_open on joint_drafts(session_id, stage_key, role, kind, coalesce(approval_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'acik';

create table if not exists joint_votes (
  draft_id uuid not null references joint_drafts on delete cascade,
  subsector_id uuid not null references subsectors on delete cascade,
  participant_id uuid references participants on delete set null,
  support boolean not null,
  comment text not null default '' check (length(comment) <= 600),
  voted_at timestamptz not null default clock_timestamp(),
  primary key (draft_id, subsector_id)
);

-- Hatalı kod denemeleri (kaba kuvvet denemelerini yavaşlatmak için). İstemci adresi yalnızca özetlenmiş (md5) tutulur.
create table if not exists code_attempts (
  id bigserial primary key,
  session_id uuid not null references sessions on delete cascade,
  client text not null,
  at timestamptz not null default clock_timestamp()
);
create index if not exists idx_code_attempts on code_attempts(session_id, client, at);

-- Kesinleşmiş kararın ekonomi etkisi: karar başına tek kayıt (aynı etki iki kez uygulanamaz)
create table if not exists econ_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  decision_id uuid not null unique references decisions on delete cascade,
  stage_key text not null,
  role text not null,
  period int not null,
  option_key text,
  effects jsonb not null,
  voided boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists idx_econ_session on econ_events(session_id);

do $$
declare t text;
begin
  foreach t in array array['subsectors','leader_answers','leader_assignments','sub_proposals','org_messages','joint_drafts','joint_votes','econ_events','code_attempts'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists admin_all on %I', t);
    execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;

-- ===== 2. Güvenli kodlar =====
-- Kriptografik rastgele (gen_random_uuid) baytlardan 32 harfli alfabeyle kod; 256 % 32 = 0 olduğu için dağılım eşittir.
create or replace function public.kz_secure_code(p_len int)
returns text language sql volatile set search_path = public as $function$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '' order by i)
  from (select sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())) b) x, generate_series(0, p_len - 1) i;
$function$;

-- Oturum içinde grup, alt sektör ve lider kodlarının hiçbiriyle çakışmayan kod
create or replace function public.kz_unique_code(p_session uuid, p_len int)
returns text language plpgsql volatile security definer set search_path = public as $function$
declare v text; n int := 0;
begin
  loop
    v := kz_secure_code(p_len);
    exit when not exists (select 1 from groups where session_id = p_session and (upper(code) = v or upper(coalesce(leader_code,'')) = v))
          and not exists (select 1 from subsectors where session_id = p_session and code = v);
    n := n + 1; if n > 50 then raise exception 'Kod üretilemedi'; end if;
  end loop;
  return v;
end $function$;

create or replace function public.kz_org_on(p_session uuid)
returns boolean language sql stable security definer set search_path = public as $function$
  select coalesce((select jsonb_typeof(scenario->'organization'->'enabled') = 'boolean' and (scenario->'organization'->>'enabled')::boolean from sessions where id = p_session), false);
$function$;

-- Grup oluşturulurken (admin_create_session) senaryodaki alt sektörler ve pasif lider kodu oluşturulur
create or replace function public.trg_group_org() returns trigger language plpgsql security definer set search_path = public as $function$
declare v_sc jsonb; s jsonb; i int := 0;
begin
  select scenario into v_sc from sessions where id = new.session_id;
  if not (jsonb_typeof(v_sc->'organization'->'enabled') = 'boolean' and (v_sc->'organization'->>'enabled')::boolean) then return new; end if;
  update groups set leader_code = kz_unique_code(new.session_id, 8), leader_code_active = false where id = new.id;
  if jsonb_typeof(v_sc->'organization'->'subsectors'->new.role) = 'array' then
    for s in select value from jsonb_array_elements(v_sc->'organization'->'subsectors'->new.role) loop
      i := i + 1;
      insert into subsectors(session_id, group_id, role, key, name, description, enabled, code, sort)
      values (new.session_id, new.id, new.role, coalesce(nullif(s->>'key',''), new.role || '_' || i), coalesce(s->>'name',''),
              coalesce(s->>'description',''), coalesce((s->>'enabled')::boolean, true), kz_unique_code(new.session_id, 6), i)
      on conflict (session_id, role, key) do nothing;
    end loop;
    update subsectors t set represented_by = h.id
      from jsonb_array_elements(v_sc->'organization'->'subsectors'->new.role) x, subsectors h
     where t.group_id = new.id and t.key = x->>'key' and coalesce(x->>'represented_by','') <> ''
       and h.group_id = new.id and h.key = x->>'represented_by' and h.id <> t.id;
  end if;
  return new;
end $function$;
drop trigger if exists group_org on groups;
create trigger group_org after insert on groups for each row execute function trg_group_org();

-- ===== 3. Ekonomi olayı: karar kesinleşince etkisi bir kez kaydedilir; kilidi açılınca geçersiz sayılır =====
create or replace function public.trg_decision_econ() returns trigger language plpgsql security definer set search_path = public as $function$
declare v_sc jsonb; v_stage jsonb; v_opt jsonb; v_eff jsonb; v_period int; v_key text;
begin
  if new.status = 'void' and tg_op = 'UPDATE' and old.status <> 'void' then
    update econ_events set voided = true where decision_id = new.id;
    return new;
  end if;
  if new.status <> 'final' or new.outcome is null or new.outcome = 'revote' then return new; end if;
  if tg_op = 'UPDATE' and old.status = new.status and old.outcome is not distinct from new.outcome then return new; end if;
  select scenario into v_sc from sessions where id = new.session_id;
  if jsonb_typeof(v_sc->'economy') is distinct from 'object' then return new; end if;
  v_stage := kz_stage_by_key(v_sc, new.stage_key);
  select (t.ord - 1)::int into v_period from jsonb_array_elements(v_sc->'stages') with ordinality t(s, ord) where t.s->>'key' = new.stage_key limit 1;
  v_key := new.option_key;
  if new.outcome like 'fallback:%' then
    v_key := substr(new.outcome, 10);
    v_eff := kz_option(v_stage, new.role, v_key)->'econ';
  elsif new.outcome = 'rejected' then
    v_eff := kz_option(v_stage, new.role, new.option_key)->'approval'->'on_reject'->'econ';
  else
    v_eff := kz_option(v_stage, new.role, new.option_key)->'econ';
  end if;
  if jsonb_typeof(v_eff) = 'array' and jsonb_array_length(v_eff) > 0 then
    insert into econ_events(session_id, decision_id, stage_key, role, period, option_key, effects)
    values (new.session_id, new.id, new.stage_key, new.role, coalesce(v_period, 0), v_key, v_eff)
    on conflict (decision_id) do nothing;
  end if;
  return new;
end $function$;
drop trigger if exists decision_econ on decisions;
create trigger decision_econ after insert or update of status, outcome on decisions for each row execute function trg_decision_econ();

-- ===== 4. Mevcut fonksiyonlara eklenen denetimler (gövdeler korunur) =====
-- 006'daki join_session: grup sınırı (5) yalnızca grup koduyla katılanları sayar.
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
  select count(*) into n from participants where group_id = g.id and kind = 'grup';
  if n >= 5 then raise exception 'Bu grup dolu (en fazla 5 kişi). Yönetici ile görüşün.'; end if;
  insert into participants(session_id, group_id, display_name, is_rep)
  values (v_sess, g.id, v_name, n = 0) returning token into v_tok;
  perform kz_log(v_sess, v_name, 'katilimci_katildi', jsonb_build_object('role', p_role));
  perform kz_bump(v_sess);
  return jsonb_build_object('token', v_tok, 'session_id', v_sess);
end $function$;

-- 002'deki participant_submit: alt sektörlü oturumda karar yalnızca lider aracılığıyla, ortak kararla gönderilir.
create or replace function public.participant_submit(p_token uuid, p_option text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare p participants; g groups;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı'; end if;
  if kz_org_on(p.session_id) then
    raise exception 'Bu oturumda karar, alt sektörlerin ortak kararıyla ana aktör lideri tarafından gönderilir.';
  end if;
  if not p.is_rep then raise exception 'Kararı yalnızca grup temsilcisi gönderebilir'; end if;
  select * into g from groups where id = p.group_id;
  return kz_submit(p.session_id, g.role, p_option, p.id, 'katilimci');
end $function$;

-- 006'daki participant_respond: aynı denetim.
create or replace function public.participant_respond(p_token uuid, p_approval uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $function$
declare p participants; g groups;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı'; end if;
  if kz_org_on(p.session_id) then
    raise exception 'Bu oturumda onay yanıtı, alt sektörlerin ortak kararıyla ana aktör lideri tarafından gönderilir.';
  end if;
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

-- ===== 5. Tek kodla giriş: grup kodu, alt sektör kodu veya lider kodu =====
create or replace function public.join_by_code(p_slug text, p_code text, p_name text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare v_sess uuid; v_code text; g groups; ss subsectors; v_sc jsonb; v_name text; n int; v_cap int; v_tok uuid; v_pid uuid; lp participants;
  v_hdr text; v_client text; v_limit int;
begin
  v_sess := kz_live_session(p_slug);
  if v_sess is null then raise exception 'Bu bağlantı için yayında bir simülasyon yok'; end if;
  if exists (select 1 from sessions where id = v_sess and status = 'finished') then
    raise exception 'Bu simülasyon sona erdi; yeni katılım alınmıyor.';
  end if;
  -- Kaba kuvvet sınırı: aynı istemciden 10 dakikada 20 hatalı deneme (istemci bilinmiyorsa ortak kova, 200)
  begin v_hdr := nullif(trim(split_part(current_setting('request.headers', true)::json->>'x-forwarded-for', ',', 1)), '');
  exception when others then v_hdr := null; end;
  v_client := case when v_hdr is null then 'bilinmiyor' else md5(v_hdr) end;
  v_limit := case when v_hdr is null then 200 else 20 end;
  if (select count(*) from code_attempts where session_id = v_sess and client = v_client and at > clock_timestamp() - interval '10 minutes') >= v_limit then
    raise exception 'Çok fazla hatalı kod denemesi. Lütfen birkaç dakika sonra tekrar deneyin ya da yöneticiye başvurun.';
  end if;
  v_code := upper(regexp_replace(coalesce(p_code,''), '\s', '', 'g'));
  if length(v_code) < 5 then
    insert into code_attempts(session_id, client) values (v_sess, v_client);
    perform pg_sleep(0.5);
    return jsonb_build_object('error', 'Kod geçersiz.');
  end if;
  v_name := left(trim(coalesce(p_name,'')), 40);

  -- 1) Eski grup kodu: mevcut akış aynen
  select * into g from groups where session_id = v_sess and upper(trim(code)) = v_code;
  if g.id is not null then
    return join_session(p_slug, g.role, v_code, p_name) || jsonb_build_object('kind', 'grup', 'role', g.role);
  end if;

  select scenario into v_sc from sessions where id = v_sess;
  -- 2) Alt sektör kodu
  select * into ss from subsectors where session_id = v_sess and code = v_code;
  if ss.id is not null then
    if not ss.enabled then raise exception 'Bu alt sektör şu anda kapalı. Yönetici ile görüşün.'; end if;
    if v_name = '' then raise exception 'Lütfen adınızı yazın'; end if;
    perform 1 from groups where id = ss.group_id for update;
    v_cap := coalesce((v_sc->'organization'->>'max_active_per_role')::int, 10);
    select count(*) into n from participants where group_id = ss.group_id and kind = 'alt_sektor' and active;
    if n >= v_cap then raise exception 'Bu ana aktörün aktif katılımcı sayısı dolu (en fazla %). Yönetici ile görüşün.', v_cap; end if;
    v_cap := (v_sc->'organization'->>'max_per_subsector')::int;
    if v_cap is not null then
      select count(*) into n from participants where subsector_id = ss.id and active;
      if n >= v_cap then raise exception 'Bu alt sektör dolu (en fazla % kişi).', v_cap; end if;
    end if;
    insert into participants(session_id, group_id, display_name, is_rep, kind, subsector_id)
    values (v_sess, ss.group_id, v_name, false, 'alt_sektor', ss.id) returning token into v_tok;
    perform kz_log(v_sess, v_name, 'alt_sektor_katildi', jsonb_build_object('role', ss.role, 'subsector', ss.key));
    perform kz_bump(v_sess);
    return jsonb_build_object('token', v_tok, 'session_id', v_sess, 'kind', 'alt_sektor', 'role', ss.role, 'subsector', ss.key);
  end if;

  -- 3) Lider kodu: yalnızca atanmış lider varken ve kod etkinken
  select * into g from groups where session_id = v_sess and leader_code_active and upper(coalesce(leader_code,'')) = v_code;
  if g.id is not null and g.leader_participant_id is not null then
    perform 1 from groups where id = g.id for update;
    select * into lp from participants where id = g.leader_participant_id;
    -- Önceki lider girişleri kapanır: kod başka cihazda kullanılırsa yalnızca son giriş geçerlidir.
    update participants set active = false where group_id = g.id and kind = 'lider' and active;
    insert into participants(session_id, group_id, display_name, is_rep, kind, subsector_id)
    values (v_sess, g.id, lp.display_name, false, 'lider', lp.subsector_id) returning id, token into v_pid, v_tok;
    update groups set leader_login_id = v_pid where id = g.id;
    perform kz_log(v_sess, lp.display_name, 'lider_giris', jsonb_build_object('role', g.role));
    perform kz_bump(v_sess);
    return jsonb_build_object('token', v_tok, 'session_id', v_sess, 'kind', 'lider', 'role', g.role);
  end if;

  -- Hata, deneme kaydı geri alınmasın diye istisna yerine yanıt olarak döner (istemci "error" alanını gösterir).
  insert into code_attempts(session_id, client) values (v_sess, v_client);
  delete from code_attempts where at < clock_timestamp() - interval '1 day';
  perform pg_sleep(0.5);
  return jsonb_build_object('error', 'Kod geçersiz veya artık kullanılmıyor. Kodu kontrol edin ya da yöneticiye başvurun.');
end $function$;

-- ===== 6. Yetki yardımcıları =====
create or replace function public.kz_member(p_token uuid)
returns participants language plpgsql stable security definer set search_path = public as $function$
declare p participants;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı. Lütfen yeniden giriş yapın.'; end if;
  if not p.active then raise exception 'Bu girişin yetkisi sona erdi.'; end if;
  if p.kind <> 'alt_sektor' then raise exception 'Bu işlem yalnızca alt sektör katılımcılarına açıktır.'; end if;
  if not exists (select 1 from subsectors where id = p.subsector_id and enabled) then raise exception 'Alt sektörünüz şu anda kapalı.'; end if;
  return p;
end $function$;

create or replace function public.kz_leader(p_token uuid)
returns participants language plpgsql stable security definer set search_path = public as $function$
declare p participants; g groups;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı. Lütfen yeniden giriş yapın.'; end if;
  select * into g from groups where id = p.group_id;
  if p.kind <> 'lider' or not p.active or g.leader_login_id is distinct from p.id
     or g.leader_participant_id is null or not g.leader_code_active then
    raise exception 'Lider yetkiniz yok veya sona erdi.';
  end if;
  return p;
end $function$;

create or replace function public.kz_role_of(p participants)
returns text language sql stable security definer set search_path = public as $function$
  select role from groups where id = p.group_id;
$function$;

-- Alt sektör oy verebilir mi: etkin ve kendi etkin katılımcısı var ya da etkin bir temsilci alt sektörün katılımcısı var
create or replace function public.kz_sub_eligible(p_sub uuid)
returns boolean language sql stable security definer set search_path = public as $function$
  select exists (select 1 from subsectors ss where ss.id = p_sub and ss.enabled and (
    exists (select 1 from participants p where p.subsector_id = ss.id and p.active and p.kind = 'alt_sektor')
    or exists (select 1 from subsectors h join participants p on p.subsector_id = h.id and p.active and p.kind = 'alt_sektor'
               where h.id = ss.represented_by and h.enabled)));
$function$;

-- Ortak karar için gereken destek: oy verebilen (katılımcısı olan ya da temsil edilen) etkin alt sektör sayısı × uzlaşı oranı (yukarı yuvarlanır)
create or replace function public.kz_joint_need(p_session uuid, p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare v_ratio numeric; n int;
begin
  select coalesce((scenario->'organization'->>'consensus_ratio')::numeric, 0.5) into v_ratio from sessions where id = p_session;
  select count(*) into n from subsectors ss where ss.group_id = p_group and kz_sub_eligible(ss.id);
  return jsonb_build_object('eligible', n, 'required', case when n = 0 then 0 else greatest(1, ceil(v_ratio * n)::int) end, 'ratio', v_ratio);
end $function$;

-- ===== 7. Alt sektör önerileri ve müzakere =====
create or replace function public.sub_propose(p_token uuid, p_option text, p_rationale text)
returns uuid language plpgsql security definer set search_path = public as $function$
declare p participants; s sessions; v_stage jsonb; v_role text; v_opt jsonb; v_id uuid; n int;
begin
  p := kz_member(p_token);
  v_role := kz_role_of(p);
  select * into s from sessions where id = p.session_id;
  if s.status <> 'running' or s.stage_status <> 'open' then raise exception 'Şu anda öneri alınmıyor (aşama açık değil).'; end if;
  v_stage := s.scenario->'stages'->s.current_stage;
  v_opt := kz_option(v_stage, v_role, p_option);
  if v_opt is null then raise exception 'Geçersiz seçenek'; end if;
  if not kz_cond_met(p.session_id, v_opt->'available_when') then raise exception 'Bu seçenek bu oturumda kullanılamıyor.'; end if;
  select count(*) into n from sub_proposals where subsector_id = p.subsector_id and stage_key = v_stage->>'key' and not withdrawn;
  if n >= 6 then raise exception 'Alt sektörünüz bu aşamada en fazla 6 etkin öneri verebilir.'; end if;
  insert into sub_proposals(session_id, stage_key, role, subsector_id, participant_id, option_key, rationale)
  values (p.session_id, v_stage->>'key', v_role, p.subsector_id, p.id, p_option, left(coalesce(p_rationale,''), 1500)) returning id into v_id;
  perform kz_log(p.session_id, p.display_name, 'alt_sektor_onerisi', jsonb_build_object('role', v_role, 'stage', v_stage->>'key', 'option', p_option, 'proposal', v_id));
  perform kz_bump(p.session_id);
  return v_id;
end $function$;

create or replace function public.sub_withdraw(p_token uuid, p_proposal uuid)
returns void language plpgsql security definer set search_path = public as $function$
declare p participants;
begin
  p := kz_member(p_token);
  update sub_proposals set withdrawn = true where id = p_proposal and subsector_id = p.subsector_id and not withdrawn;
  if not found then raise exception 'Öneri bulunamadı ya da alt sektörünüze ait değil.'; end if;
  perform kz_log(p.session_id, p.display_name, 'alt_sektor_onerisi_geri_cekildi', jsonb_build_object('proposal', p_proposal));
  perform kz_bump(p.session_id);
end $function$;

create or replace function public.org_message(p_token uuid, p_kind text, p_body text, p_target_proposal uuid, p_target_role text)
returns uuid language plpgsql security definer set search_path = public as $function$
declare p participants; s sessions; v_role text; v_lead boolean := false; v_id uuid; n int; v_stage text;
begin
  select * into p from participants where token = p_token;
  if p.id is null or not p.active then raise exception 'Bu girişin yetkisi yok veya sona erdi.'; end if;
  if p.kind = 'lider' then perform kz_leader(p_token); v_lead := true;
  elsif p.kind = 'alt_sektor' then perform kz_member(p_token);
  else raise exception 'Müzakere yalnızca alt sektör katılımcılarına ve liderlere açıktır.'; end if;
  v_role := kz_role_of(p);
  select * into s from sessions where id = p.session_id;
  if s.status = 'finished' then raise exception 'Simülasyon sona erdi.'; end if;
  if p_kind not in ('mesaj','itiraz','destek','gorus','talep') then raise exception 'Geçersiz mesaj türü'; end if;
  if coalesce(trim(p_body),'') = '' then raise exception 'Mesaj boş olamaz'; end if;
  if p_target_role is not null and (p_target_role not in ('uretici','tedarikci','isletme','kamu','tuketici') or p_target_role = v_role) then
    raise exception 'Geçersiz hedef aktör';
  end if;
  if p_target_role is not null and not v_lead then raise exception 'Diğer ana aktörlere yalnızca lider yazabilir.'; end if;
  if p_target_proposal is not null and not exists (select 1 from sub_proposals where id = p_target_proposal and session_id = p.session_id and role = v_role) then
    raise exception 'Öneri bulunamadı';
  end if;
  v_stage := case when s.current_stage >= 0 then s.scenario->'stages'->s.current_stage->>'key' end;
  select count(*) into n from org_messages where participant_id = p.id and created_at > now() - interval '1 minute';
  if n >= 10 then raise exception 'Çok hızlı mesaj gönderiyorsunuz; biraz bekleyin.'; end if;
  insert into org_messages(session_id, stage_key, from_role, subsector_id, participant_id, from_leader, kind, target_proposal_id, target_role, body)
  values (p.session_id, v_stage, v_role, case when v_lead then null else p.subsector_id end, p.id, v_lead, p_kind, p_target_proposal, p_target_role, left(trim(p_body), 1000))
  returning id into v_id;
  perform kz_bump(p.session_id);
  return v_id;
end $function$;

-- ===== 8. Ortak karar: lider taslak hazırlar, alt sektörler destekler/karşı çıkar, uzlaşı varsa lider iletir =====
create or replace function public.joint_draft_create(p_token uuid, p_kind text, p_option text, p_approval uuid, p_approve boolean, p_note text)
returns uuid language plpgsql security definer set search_path = public as $function$
declare p participants; s sessions; v_role text; v_stage jsonb; v_opt jsonb; a approvals; v_id uuid;
begin
  p := kz_leader(p_token);
  v_role := kz_role_of(p);
  select * into s from sessions where id = p.session_id;
  if s.status <> 'running' or s.stage_status <> 'open' then raise exception 'Aşama açık değil.'; end if;
  v_stage := s.scenario->'stages'->s.current_stage;
  if p_kind = 'karar' then
    v_opt := kz_option(v_stage, v_role, p_option);
    if v_opt is null then raise exception 'Geçersiz seçenek'; end if;
    if not kz_cond_met(p.session_id, v_opt->'available_when') then raise exception 'Bu seçenek bu oturumda kullanılamıyor.'; end if;
    if exists (select 1 from decisions where session_id = p.session_id and stage_key = v_stage->>'key' and role = v_role and status in ('pending_approval','final')) then
      raise exception 'Bu aşama için kararınız zaten iletildi.';
    end if;
    update joint_drafts set status = 'geri_cekildi' where session_id = p.session_id and stage_key = v_stage->>'key' and role = v_role and kind = 'karar' and status = 'acik';
    insert into joint_drafts(session_id, stage_key, role, kind, option_key, note, created_by)
    values (p.session_id, v_stage->>'key', v_role, 'karar', p_option, left(coalesce(p_note,''),1500), p.id) returning id into v_id;
  elsif p_kind = 'onay' then
    select * into a from approvals where id = p_approval and session_id = p.session_id;
    if a.id is null or a.approver_role <> v_role then raise exception 'Bu onay talebi grubunuza ait değil.'; end if;
    if a.status <> 'pending' then raise exception 'Bu talep zaten sonuçlandı.'; end if;
    if p_approve is null then raise exception 'Onay ya da ret seçin.'; end if;
    update joint_drafts set status = 'geri_cekildi' where approval_id = a.id and status = 'acik';
    insert into joint_drafts(session_id, stage_key, role, kind, approval_id, approve, note, created_by)
    values (p.session_id, a.stage_key, v_role, 'onay', a.id, p_approve, left(coalesce(p_note,''),1500), p.id) returning id into v_id;
  else raise exception 'Geçersiz taslak türü'; end if;
  perform kz_log(p.session_id, p.display_name, 'ortak_karar_taslagi', jsonb_build_object('role', v_role, 'kind', p_kind, 'option', p_option, 'approval', p_approval, 'approve', p_approve, 'draft', v_id));
  perform kz_bump(p.session_id);
  return v_id;
end $function$;

create or replace function public.joint_vote(p_token uuid, p_draft uuid, p_support boolean, p_comment text)
returns void language plpgsql security definer set search_path = public as $function$
declare p participants; d joint_drafts;
begin
  p := kz_member(p_token);
  select * into d from joint_drafts where id = p_draft;
  if d.id is null or d.session_id <> p.session_id or d.role <> kz_role_of(p) then raise exception 'Taslak bulunamadı.'; end if;
  if d.status <> 'acik' then raise exception 'Bu taslak artık oylamaya açık değil.'; end if;
  insert into joint_votes(draft_id, subsector_id, participant_id, support, comment)
  values (d.id, p.subsector_id, p.id, p_support, left(coalesce(p_comment,''), 600))
  on conflict (draft_id, subsector_id) do update set support = excluded.support, comment = excluded.comment, participant_id = excluded.participant_id, voted_at = clock_timestamp();
  -- Temsil edilen (kendi katılımcısı olmayan) alt sektörlerin oyu da aynı yönde verilir
  insert into joint_votes(draft_id, subsector_id, participant_id, support, comment)
  select d.id, ss.id, p.id, p_support, 'Temsilen: ' || left(coalesce(p_comment,''), 580)
    from subsectors ss
   where ss.represented_by = p.subsector_id and ss.enabled
     and not exists (select 1 from participants x where x.subsector_id = ss.id and x.active and x.kind = 'alt_sektor')
  on conflict (draft_id, subsector_id) do update set support = excluded.support, comment = excluded.comment, participant_id = excluded.participant_id, voted_at = clock_timestamp();
  perform kz_log(p.session_id, p.display_name, 'ortak_karar_oyu', jsonb_build_object('draft', d.id, 'support', p_support));
  perform kz_bump(p.session_id);
end $function$;

create or replace function public.joint_draft_withdraw(p_token uuid, p_draft uuid)
returns void language plpgsql security definer set search_path = public as $function$
declare p participants;
begin
  p := kz_leader(p_token);
  update joint_drafts set status = 'geri_cekildi' where id = p_draft and session_id = p.session_id and role = kz_role_of(p) and status = 'acik';
  if not found then raise exception 'Açık taslak bulunamadı.'; end if;
  perform kz_log(p.session_id, p.display_name, 'ortak_karar_taslagi_geri_cekildi', jsonb_build_object('draft', p_draft));
  perform kz_bump(p.session_id);
end $function$;

-- Ortak kararı mevcut 5 aktörlü motora iletir (kz_submit / kz_respond aynen kullanılır).
create or replace function public.kz_joint_send(p_draft uuid, p_by uuid, p_via text, p_force boolean)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare d joint_drafts; g groups; v_need jsonb; n_sup int; a approvals; v_res jsonb; v_dec uuid;
begin
  select * into d from joint_drafts where id = p_draft for update;
  if d.id is null then raise exception 'Taslak bulunamadı.'; end if;
  if d.status <> 'acik' then raise exception 'Bu taslak zaten iletildi ya da geri çekildi.'; end if;
  select * into g from groups where session_id = d.session_id and role = d.role;
  v_need := kz_joint_need(d.session_id, g.id);
  select count(*) into n_sup from joint_votes v join subsectors ss on ss.id = v.subsector_id
    where v.draft_id = d.id and v.support and kz_sub_eligible(ss.id);
  if not p_force then
    if (v_need->>'eligible')::int = 0 then raise exception 'Alt sektörlerde katılımcı yok; ortak karar oluşturulamaz.'; end if;
    if n_sup < (v_need->>'required')::int then
      raise exception 'Ortak karar için yeterli destek yok: % / % alt sektör destekledi.', n_sup, v_need->>'required';
    end if;
  end if;
  if d.kind = 'karar' then
    v_res := kz_submit(d.session_id, d.role, d.option_key, p_by, p_via);
    v_dec := (v_res->>'decision_id')::uuid;
  else
    select * into a from approvals where id = d.approval_id;
    if a.status <> 'pending' then raise exception 'Onay talebi artık beklemede değil.'; end if;
    if a.deadline is not null and a.deadline < now() then raise exception 'Bu onay talebinin süresi doldu.'; end if;
    perform kz_respond(a.id, d.approve, p_by, p_via);
    v_dec := a.decision_id;
  end if;
  update joint_drafts set status = 'iletildi', sent_at = clock_timestamp(), sent_via = p_via, decision_id = v_dec,
    support_count = n_sup, required_count = (v_need->>'required')::int, eligible_count = (v_need->>'eligible')::int where id = d.id;
  perform kz_log(d.session_id, p_via, 'ortak_karar_iletildi', jsonb_build_object('draft', d.id, 'role', d.role, 'kind', d.kind,
    'option', d.option_key, 'approve', d.approve, 'destek', n_sup, 'gereken', v_need->>'required', 'zorla', p_force));
  perform kz_bump(d.session_id);
  return jsonb_build_object('decision_id', v_dec, 'support', n_sup, 'required', (v_need->>'required')::int);
end $function$;

create or replace function public.leader_send(p_token uuid, p_draft uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare p participants;
begin
  p := kz_leader(p_token);
  if not exists (select 1 from joint_drafts where id = p_draft and session_id = p.session_id and role = kz_role_of(p)) then
    raise exception 'Taslak bulunamadı.';
  end if;
  return kz_joint_send(p_draft, p.id, 'lider', false);
end $function$;

create or replace function public.admin_send_joint(p_draft uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare d joint_drafts;
begin
  perform kz_require_admin();
  select * into d from joint_drafts where id = p_draft;
  if d.id is null then raise exception 'Taslak bulunamadı.'; end if;
  perform kz_log(d.session_id, 'yonetici', 'ortak_karar_yonetici_iletti', jsonb_build_object('draft', d.id, 'gerekce', p_reason));
  return kz_joint_send(p_draft, null, 'yonetici_ortak', true);
end $function$;

-- ===== 9. Lider değerlendirmesi ve ataması =====
create or replace function public.leader_answer_submit(p_token uuid, p_answers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare p participants; s sessions; q jsonb; v_auto jsonb := '{}'::jsonb; v_ans jsonb := '{}'::jsonb; v_ch int; v_pts numeric; v_total numeric;
begin
  p := kz_member(p_token);
  select * into s from sessions where id = p.session_id;
  if not s.leader_assessment_open then raise exception 'Lider değerlendirmesi şu anda açık değil.'; end if;
  if jsonb_typeof(p_answers) is distinct from 'object' then raise exception 'Geçersiz yanıt'; end if;
  for q in select value from jsonb_array_elements(coalesce(s.scenario->'leadership'->'questions','[]'::jsonb)) loop
    if not (p_answers ? (q->>'key')) then continue; end if;
    if coalesce(q->>'type','coktan') = 'coktan' then
      begin v_ch := (p_answers->>(q->>'key'))::int; exception when others then raise exception 'Geçersiz seçim'; end;
      if v_ch < 0 or v_ch >= jsonb_array_length(coalesce(q->'choices','[]'::jsonb)) then raise exception 'Geçersiz seçim'; end if;
      v_pts := coalesce((q->'choices'->v_ch->>'points')::numeric, 0);
      v_ans := v_ans || jsonb_build_object(q->>'key', v_ch);
      v_auto := v_auto || jsonb_build_object(q->>'key', v_pts);
    else
      v_ans := v_ans || jsonb_build_object(q->>'key', left(coalesce(p_answers->>(q->>'key'),''), 1500));
    end if;
  end loop;
  insert into leader_answers(session_id, role, participant_id, answers, auto_scores)
  values (p.session_id, kz_role_of(p), p.id, v_ans, v_auto)
  on conflict (participant_id) do update set answers = excluded.answers, auto_scores = excluded.auto_scores, updated_at = now();
  perform kz_leader_total(p.id);
  select total into v_total from leader_answers where participant_id = p.id;
  perform kz_log(p.session_id, p.display_name, 'lider_degerlendirmesi_yanitlandi', jsonb_build_object('role', kz_role_of(p)));
  perform kz_bump(p.session_id);
  return jsonb_build_object('ok', true);
end $function$;

-- Toplam puan = Σ (soru puanı × sorunun ölçüt ağırlığı); açık uçlu sorular yönetici puanıyla, en çok max_points.
create or replace function public.kz_leader_total(p_participant uuid)
returns void language plpgsql security definer set search_path = public as $function$
declare la leader_answers; v_sc jsonb; q jsonb; v_w numeric; v_p numeric; v_t numeric := 0;
begin
  select * into la from leader_answers where participant_id = p_participant;
  if la.id is null then return; end if;
  select scenario into v_sc from sessions where id = la.session_id;
  for q in select value from jsonb_array_elements(coalesce(v_sc->'leadership'->'questions','[]'::jsonb)) loop
    select coalesce((c->>'weight')::numeric, 1) into v_w from jsonb_array_elements(coalesce(v_sc->'leadership'->'criteria','[]'::jsonb)) c where c->>'key' = q->>'criterion' limit 1;
    v_p := coalesce((la.admin_scores->>(q->>'key'))::numeric, (la.auto_scores->>(q->>'key'))::numeric, 0);
    v_t := v_t + v_p * coalesce(v_w, 1);
  end loop;
  update leader_answers set total = v_t where id = la.id;
end $function$;

create or replace function public.admin_leader_assessment(p_session uuid, p_open boolean)
returns void language plpgsql security definer set search_path = public as $function$
begin
  perform kz_require_admin();
  update sessions set leader_assessment_open = p_open where id = p_session;
  perform kz_log(p_session, 'yonetici', case when p_open then 'lider_degerlendirmesi_acildi' else 'lider_degerlendirmesi_kapandi' end, '{}');
  perform kz_bump(p_session);
end $function$;

create or replace function public.admin_leader_score(p_answer uuid, p_question text, p_points numeric)
returns void language plpgsql security definer set search_path = public as $function$
declare la leader_answers; v_max numeric;
begin
  perform kz_require_admin();
  select * into la from leader_answers where id = p_answer;
  if la.id is null then raise exception 'Yanıt bulunamadı'; end if;
  select coalesce((q->>'max_points')::numeric, 10) into v_max
    from sessions s, jsonb_array_elements(coalesce(s.scenario->'leadership'->'questions','[]'::jsonb)) q where s.id = la.session_id and q->>'key' = p_question;
  if v_max is null then raise exception 'Soru bulunamadı'; end if;
  if p_points < 0 or p_points > v_max then raise exception 'Puan 0 ile % arasında olmalı', v_max; end if;
  update leader_answers set admin_scores = admin_scores || jsonb_build_object(p_question, p_points), updated_at = now() where id = la.id;
  perform kz_leader_total(la.participant_id);
  perform kz_log(la.session_id, 'yonetici', 'lider_puani_verildi', jsonb_build_object('answer', la.id, 'question', p_question, 'points', p_points));
end $function$;

-- Lider atama: eski liderin yetkisi biter (girişleri kapanır), yeni lider kodu üretilir; eski kod geçersiz olur.
create or replace function public.admin_assign_leader(p_session uuid, p_role text, p_participant uuid, p_reason text)
returns text language plpgsql security definer set search_path = public as $function$
declare g groups; p participants; v_code text; v_total numeric;
begin
  perform kz_require_admin();
  select * into g from groups where session_id = p_session and role = p_role for update;
  if g.id is null then raise exception 'Grup bulunamadı'; end if;
  select * into p from participants where id = p_participant and group_id = g.id and kind = 'alt_sektor' and active;
  if p.id is null then raise exception 'Lider bu ana aktörün etkin bir alt sektör katılımcısı olmalı.'; end if;
  update leader_assignments set ended_at = clock_timestamp(), end_reason = coalesce(nullif(p_reason,''), 'Yeni lider atandı')
    where session_id = p_session and role = p_role and ended_at is null;
  update participants set active = false where group_id = g.id and kind = 'lider' and active;
  v_code := kz_unique_code(p_session, 8);
  update groups set leader_participant_id = p.id, leader_code = v_code, leader_code_active = true, leader_login_id = null where id = g.id;
  select total into v_total from leader_answers where participant_id = p.id;
  insert into leader_assignments(session_id, role, participant_id, display_name, total, reason)
  values (p_session, p_role, p.id, p.display_name, v_total, p_reason);
  perform kz_log(p_session, 'yonetici', 'lider_atandi', jsonb_build_object('role', p_role, 'participant', p.id, 'puan', v_total, 'gerekce', p_reason));
  perform kz_bump(p_session);
  return v_code;
end $function$;

create or replace function public.admin_end_leader(p_session uuid, p_role text, p_reason text)
returns void language plpgsql security definer set search_path = public as $function$
declare g groups;
begin
  perform kz_require_admin();
  select * into g from groups where session_id = p_session and role = p_role for update;
  if g.id is null then raise exception 'Grup bulunamadı'; end if;
  update leader_assignments set ended_at = clock_timestamp(), end_reason = coalesce(nullif(p_reason,''), 'Liderlik sonlandırıldı')
    where session_id = p_session and role = p_role and ended_at is null;
  update participants set active = false where group_id = g.id and kind = 'lider' and active;
  update groups set leader_participant_id = null, leader_code = kz_unique_code(p_session, 8), leader_code_active = false, leader_login_id = null where id = g.id;
  perform kz_log(p_session, 'yonetici', 'liderlik_sonlandirildi', jsonb_build_object('role', p_role, 'gerekce', p_reason));
  perform kz_bump(p_session);
end $function$;

create or replace function public.admin_leader_code(p_session uuid, p_role text, p_action text)
returns text language plpgsql security definer set search_path = public as $function$
declare g groups; v_code text;
begin
  perform kz_require_admin();
  select * into g from groups where session_id = p_session and role = p_role for update;
  if g.id is null then raise exception 'Grup bulunamadı'; end if;
  if p_action = 'yenile' then
    v_code := kz_unique_code(p_session, 8);
    update participants set active = false where group_id = g.id and kind = 'lider' and active;
    update groups set leader_code = v_code, leader_login_id = null where id = g.id;
  elsif p_action = 'kapat' then
    update participants set active = false where group_id = g.id and kind = 'lider' and active;
    update groups set leader_code_active = false, leader_login_id = null where id = g.id;
  elsif p_action = 'ac' then
    if g.leader_participant_id is null then raise exception 'Önce lider atayın.'; end if;
    update groups set leader_code_active = true where id = g.id;
  else raise exception 'Geçersiz işlem'; end if;
  perform kz_log(p_session, 'yonetici', 'lider_kodu_' || p_action, jsonb_build_object('role', p_role));
  perform kz_bump(p_session);
  select leader_code into v_code from groups where id = g.id;
  return v_code;
end $function$;

-- ===== 10. Yönetici: alt sektör ve katılımcı yönetimi =====
create or replace function public.admin_subsector_upsert(p_session uuid, p_role text, p_key text, p_name text, p_desc text, p_enabled boolean, p_sort int)
returns uuid language plpgsql security definer set search_path = public as $function$
declare g groups; v_id uuid;
begin
  perform kz_require_admin();
  if coalesce(trim(p_name),'') = '' then raise exception 'Alt sektör adı boş olamaz'; end if;
  if coalesce(trim(p_key),'') = '' then raise exception 'Alt sektör anahtarı boş olamaz'; end if;
  select * into g from groups where session_id = p_session and role = p_role;
  if g.id is null then raise exception 'Grup bulunamadı'; end if;
  insert into subsectors(session_id, group_id, role, key, name, description, enabled, code, sort)
  values (p_session, g.id, p_role, trim(p_key), trim(p_name), coalesce(p_desc,''), coalesce(p_enabled, true), kz_unique_code(p_session, 6), coalesce(p_sort, 0))
  on conflict (session_id, role, key) do update set name = excluded.name, description = excluded.description, enabled = excluded.enabled, sort = excluded.sort
  returning id into v_id;
  perform kz_log(p_session, 'yonetici', 'alt_sektor_guncellendi', jsonb_build_object('role', p_role, 'key', p_key, 'enabled', p_enabled));
  perform kz_bump(p_session);
  return v_id;
end $function$;

create or replace function public.admin_subsector_regen_code(p_subsector uuid)
returns text language plpgsql security definer set search_path = public as $function$
declare ss subsectors; v_code text;
begin
  perform kz_require_admin();
  select * into ss from subsectors where id = p_subsector for update;
  if ss.id is null then raise exception 'Alt sektör bulunamadı'; end if;
  v_code := kz_unique_code(ss.session_id, 6);
  update subsectors set code = v_code where id = ss.id;
  perform kz_log(ss.session_id, 'yonetici', 'alt_sektor_kodu_yenilendi', jsonb_build_object('role', ss.role, 'key', ss.key));
  return v_code;
end $function$;

create or replace function public.admin_participant_set(p_participant uuid, p_active boolean, p_subsector uuid)
returns void language plpgsql security definer set search_path = public as $function$
declare p participants; ss subsectors;
begin
  perform kz_require_admin();
  select * into p from participants where id = p_participant for update;
  if p.id is null then raise exception 'Katılımcı bulunamadı'; end if;
  if p_subsector is not null then
    select * into ss from subsectors where id = p_subsector and group_id = p.group_id;
    if ss.id is null then raise exception 'Alt sektör bu ana aktöre ait değil'; end if;
    update participants set subsector_id = ss.id where id = p.id;
  end if;
  if p_active is not null then update participants set active = p_active where id = p.id; end if;
  perform kz_log(p.session_id, 'yonetici', 'katilimci_guncellendi', jsonb_build_object('participant', p.id, 'active', p_active, 'subsector', p_subsector));
  perform kz_bump(p.session_id);
end $function$;

-- Yönetici: katılımcısı olmayan alt sektörü başka bir alt sektörün temsiline verir (p_by null ise temsil kaldırılır)
create or replace function public.admin_subsector_represent(p_subsector uuid, p_by uuid)
returns void language plpgsql security definer set search_path = public as $function$
declare ss subsectors; h subsectors;
begin
  perform kz_require_admin();
  select * into ss from subsectors where id = p_subsector for update;
  if ss.id is null then raise exception 'Alt sektör bulunamadı'; end if;
  if p_by is not null then
    select * into h from subsectors where id = p_by;
    if h.id is null or h.group_id <> ss.group_id then raise exception 'Temsil eden alt sektör aynı ana aktöre ait olmalı'; end if;
    if h.id = ss.id then raise exception 'Alt sektör kendini temsil edemez'; end if;
    if h.represented_by is not null then raise exception 'Temsil edilen bir alt sektör başka bir alt sektörü temsil edemez'; end if;
    if exists (select 1 from subsectors where represented_by = ss.id) then raise exception 'Bu alt sektör başka bir alt sektörü temsil ediyor; önce o temsili kaldırın'; end if;
  end if;
  update subsectors set represented_by = p_by where id = ss.id;
  perform kz_log(ss.session_id, 'yonetici', 'alt_sektor_temsil', jsonb_build_object('role', ss.role, 'key', ss.key, 'by', (select key from subsectors where id = p_by)));
  perform kz_bump(ss.session_id);
end $function$;

create or replace function public.admin_proposal_public(p_proposal uuid, p_public boolean)
returns void language plpgsql security definer set search_path = public as $function$
declare v_s uuid;
begin
  perform kz_require_admin();
  update sub_proposals set is_public = p_public where id = p_proposal returning session_id into v_s;
  if v_s is null then raise exception 'Öneri bulunamadı'; end if;
  perform kz_log(v_s, 'yonetici', 'oneri_seyirciye', jsonb_build_object('proposal', p_proposal, 'public', p_public));
  perform kz_bump(v_s);
end $function$;

-- ===== 11. Durum sorguları =====
-- Alt sektör katılımcısı ve lider ekranı. Katılımcı adları yalnızca kendi kaydında döner.
create or replace function public.get_org_state(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare p participants; g groups; s sessions; v_stage jsonb; v_key text; v_lead participants; v_out jsonb; v_sub jsonb;
begin
  select * into p from participants where token = p_token;
  if p.id is null then raise exception 'Oturum bulunamadı. Lütfen yeniden giriş yapın.'; end if;
  if not p.active then raise exception 'Bu girişin yetkisi sona erdi. Yöneticiden yeni kod isteyin.'; end if;
  if p.kind = 'lider' then perform kz_leader(p_token); end if;
  perform kz_tick_approvals(p.session_id);
  update participants set last_seen = now() where id = p.id;
  select * into g from groups where id = p.group_id;
  select * into s from sessions where id = p.session_id;
  v_stage := case when s.current_stage >= 0 then s.scenario->'stages'->s.current_stage end;
  v_key := v_stage->>'key';
  select * into v_lead from participants where id = g.leader_participant_id;

  select jsonb_build_object('id', ss.id, 'key', ss.key, 'name', ss.name, 'description', ss.description,
           'represents', coalesce((select jsonb_agg(r.name order by r.sort) from subsectors r where r.represented_by = ss.id and r.enabled), '[]'::jsonb),
           'profile', (select x from jsonb_array_elements(coalesce(s.scenario->'organization'->'subsectors'->g.role,'[]'::jsonb)) x where x->>'key' = ss.key limit 1)->'profile')
    into v_sub from subsectors ss where ss.id = p.subsector_id;

  v_out := jsonb_build_object(
    'kind', p.kind, 'role', g.role, 'display_name', p.display_name, 'subsector', v_sub,
    'is_leader', p.kind = 'lider' or g.leader_participant_id = p.id,
    'leader', jsonb_build_object('assigned', g.leader_participant_id is not null, 'name', v_lead.display_name,
               'subsector', (select name from subsectors where id = v_lead.subsector_id)),
    'session', jsonb_build_object('status', s.status, 'current_stage', s.current_stage, 'stage_status', s.stage_status,
               'stage_deadline', s.stage_deadline, 'stage_key', v_key, 'leader_assessment_open', s.leader_assessment_open),
    'need', kz_joint_need(s.id, g.id),
    'subsectors', coalesce((select jsonb_agg(jsonb_build_object('id', ss.id, 'key', ss.key, 'name', ss.name, 'enabled', ss.enabled,
               'represented_by', (select h.name from subsectors h where h.id = ss.represented_by), 'eligible', kz_sub_eligible(ss.id),
               'members', (select count(*) from participants x where x.subsector_id = ss.id and x.active and x.kind = 'alt_sektor')) order by ss.sort, ss.name)
             from subsectors ss where ss.group_id = g.id), '[]'::jsonb),
    'proposals', coalesce((select jsonb_agg(jsonb_build_object('id', sp.id, 'subsector_id', sp.subsector_id, 'subsector', ss.name,
               'option_key', sp.option_key, 'rationale', sp.rationale, 'withdrawn', sp.withdrawn, 'created_at', sp.created_at,
               'mine', sp.subsector_id = p.subsector_id) order by sp.created_at)
             from sub_proposals sp join subsectors ss on ss.id = sp.subsector_id
             where sp.session_id = s.id and sp.role = g.role and sp.stage_key = v_key), '[]'::jsonb),
    'messages', coalesce((select jsonb_agg(m order by m->>'created_at') from (
             select jsonb_build_object('id', om.id, 'kind', om.kind, 'body', om.body, 'from_role', om.from_role,
               'from', case when om.from_leader then 'Lider' else ss.name end, 'from_leader', om.from_leader,
               'target_role', om.target_role, 'target_proposal_id', om.target_proposal_id, 'created_at', om.created_at,
               'mine', om.participant_id = p.id) m
             from org_messages om left join subsectors ss on ss.id = om.subsector_id
             where om.session_id = s.id and om.stage_key is not distinct from v_key and (om.from_role = g.role or om.target_role = g.role)
             order by om.created_at desc limit 300) t), '[]'::jsonb),
    'drafts', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'kind', d.kind, 'option_key', d.option_key, 'approval_id', d.approval_id,
               'approve', d.approve, 'note', d.note, 'status', d.status, 'created_at', d.created_at, 'sent_at', d.sent_at, 'sent_via', d.sent_via,
               'support_count', d.support_count, 'required_count', d.required_count,
               'votes', coalesce((select jsonb_agg(jsonb_build_object('subsector_id', v.subsector_id, 'subsector', ss.name, 'support', v.support, 'comment', v.comment))
                         from joint_votes v join subsectors ss on ss.id = v.subsector_id where v.draft_id = d.id), '[]'::jsonb)) order by d.created_at)
             from joint_drafts d where d.session_id = s.id and d.role = g.role and d.stage_key = v_key), '[]'::jsonb),
    'approvals', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'requester_role', a.requester_role, 'stage_key', a.stage_key,
               'option_key', dd.option_key, 'deadline', a.deadline,
               'option_title', kz_option(kz_stage_by_key(s.scenario, a.stage_key), dd.role, dd.option_key)->>'title',
               'request_text', kz_option(kz_stage_by_key(s.scenario, a.stage_key), dd.role, dd.option_key)->'approval'->>'request_text'))
             from approvals a join decisions dd on dd.id = a.decision_id
             where a.session_id = s.id and a.approver_role = g.role and a.status = 'pending'), '[]'::jsonb),
    'options', coalesce((select jsonb_agg(jsonb_build_object('key', o->>'key', 'title', o->>'title', 'description', o->>'description',
               'rationale', o->>'rationale', 'advantages', o->>'advantages', 'risks', o->>'risks', 'requirements', o->>'requirements',
               'short_term', o->>'short_term', 'long_term', o->>'long_term', 'effects_on_others', o->>'effects_on_others',
               'details', o->'details', 'econ', o->'econ', 'unlocked', jsonb_typeof(o->'available_when') = 'object',
               'needs_approval_from', coalesce(o->'approval'->'required_roles','[]'::jsonb)) order by ord)
             from jsonb_array_elements(coalesce(v_stage->'decisions'->g.role->'options','[]'::jsonb)) with ordinality t(o, ord)
             where kz_cond_met(s.id, o->'available_when')), '[]'::jsonb),
    'prompt', v_stage->'decisions'->g.role->>'prompt',
    'governance', v_stage->'decisions'->g.role->'governance',
    'stage_decisions', coalesce((select jsonb_agg(jsonb_build_object('role', d.role, 'option_key', d.option_key, 'status', d.status, 'outcome', d.outcome,
               'title', kz_option(v_stage, d.role, d.option_key)->>'title'))
             from decisions d where d.session_id = s.id and d.stage_key = v_key and d.status <> 'void'), '[]'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object('stage_key', st->>'key', 'title', st->>'title',
               'decision', (select jsonb_build_object('option_key', d.option_key, 'status', d.status, 'outcome', d.outcome, 'via', d.via,
                              'title', kz_option(st, d.role, d.option_key)->>'title')
                            from decisions d where d.session_id = s.id and d.stage_key = st->>'key' and d.role = g.role and d.status <> 'void'
                            order by d.created_at desc limit 1),
               'joint', (select jsonb_build_object('option_key', d.option_key, 'support_count', d.support_count, 'required_count', d.required_count, 'sent_via', d.sent_via)
                         from joint_drafts d where d.session_id = s.id and d.stage_key = st->>'key' and d.role = g.role and d.kind = 'karar' and d.status = 'iletildi' limit 1),
               'proposals', (select count(*) from sub_proposals sp where sp.session_id = s.id and sp.stage_key = st->>'key' and sp.role = g.role and not sp.withdrawn))
               order by ord)
             from jsonb_array_elements(s.scenario->'stages') with ordinality t(st, ord) where ord - 1 < s.current_stage), '[]'::jsonb)
  );
  if s.leader_assessment_open and p.kind = 'alt_sektor' then
    v_out := v_out || jsonb_build_object('assessment', jsonb_build_object(
      'questions', coalesce((select jsonb_agg(jsonb_build_object('key', q->>'key', 'text', q->>'text', 'type', coalesce(q->>'type','coktan'),
                       'choices', (select jsonb_agg(c->>'text') from jsonb_array_elements(coalesce(q->'choices','[]'::jsonb)) c)))
                     from jsonb_array_elements(coalesce(s.scenario->'leadership'->'questions','[]'::jsonb)) q), '[]'::jsonb),
      'answers', (select answers from leader_answers where participant_id = p.id)));
  end if;
  return v_out;
end $function$;

-- Seyirci/konferans ekranı: kişisel veri yok (katılımcı adı, kod, token dönmez); yalnızca okuma.
create or replace function public.kz_public_org(v_sess uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare s sessions; v_eco jsonb;
begin
  select * into s from sessions where id = v_sess;
  if s.id is null then return null; end if;
  v_eco := s.scenario->'economy';
  if jsonb_typeof(v_eco) = 'object' then
    v_eco := v_eco || jsonb_build_object('indicators', coalesce((select jsonb_agg(i) from jsonb_array_elements(coalesce(v_eco->'indicators','[]'::jsonb)) i
                                                                  where coalesce(i->>'public','true') <> 'false'), '[]'::jsonb));
  else v_eco := null; end if;
  return jsonb_build_object(
    'org_enabled', kz_org_on(v_sess),
    'current_stage', s.current_stage, 'stage_status', s.stage_status, 'status', s.status,
    'role_names', (select jsonb_object_agg(k, coalesce(s.scenario->'roles'->k->>'name', k)) from unnest(array['uretici','tedarikci','isletme','kamu','tuketici']) k),
    -- Kararlar ve onay durumları (ad/kod yok). Yönetici organization.public_decisions=false ile gizleyebilir.
    'decisions', case when coalesce(s.scenario->'organization'->>'public_decisions','true') = 'false' then '[]'::jsonb else
      coalesce((select jsonb_agg(jsonb_build_object('role', d.role, 'stage_key', d.stage_key, 'option_key', d.option_key,
               'title', kz_option(kz_stage_by_key(s.scenario, d.stage_key), d.role, d.option_key)->>'title',
               'status', d.status, 'outcome', d.outcome, 'via', d.via,
               'approvals', coalesce((select jsonb_agg(jsonb_build_object('role', a.approver_role, 'status', a.status)) from approvals a where a.decision_id = d.id), '[]'::jsonb))
               order by d.created_at)
             from decisions d where d.session_id = v_sess and d.status <> 'void'), '[]'::jsonb) end,
    'economy', v_eco,
    'roles', coalesce((select jsonb_object_agg(g.role, jsonb_build_object('has_leader', g.leader_participant_id is not null,
               'subsectors', coalesce((select jsonb_agg(jsonb_build_object('name', ss.name,
                       'represented_by', (select h.name from subsectors h where h.id = ss.represented_by),
                       'members', (select count(*) from participants x where x.subsector_id = ss.id and x.active and x.kind = 'alt_sektor')) order by ss.sort)
                     from subsectors ss where ss.group_id = g.id and ss.enabled), '[]'::jsonb)))
             from groups g where g.session_id = v_sess), '{}'::jsonb),
    'econ_events', coalesce((select jsonb_agg(jsonb_build_object('period', e.period, 'role', e.role, 'stage_key', e.stage_key, 'option_key', e.option_key, 'effects', e.effects) order by e.created_at)
             from econ_events e where e.session_id = v_sess and not e.voided), '[]'::jsonb),
    'stage_econ', coalesce((select jsonb_agg(jsonb_build_object('period', ord - 1, 'key', st->>'key', 'title', st->>'title',
               'effects', coalesce(st->'econ_effects','[]'::jsonb),
               'cond', coalesce((select jsonb_agg(ct->'econ') from jsonb_array_elements(coalesce(st->'conditional_texts','[]'::jsonb)) ct
                                 where jsonb_typeof(ct->'econ') = 'array' and kz_cond_met(v_sess, ct->'when')), '[]'::jsonb)) order by ord)
             from jsonb_array_elements(s.scenario->'stages') with ordinality t(st, ord) where ord - 1 <= s.current_stage), '[]'::jsonb),
    'public_proposals', coalesce((select jsonb_agg(jsonb_build_object('role', sp.role, 'stage_key', sp.stage_key, 'subsector', ss.name,
               'option_key', sp.option_key, 'rationale', sp.rationale,
               'title', kz_option(kz_stage_by_key(s.scenario, sp.stage_key), sp.role, sp.option_key)->>'title') order by sp.created_at)
             from sub_proposals sp join subsectors ss on ss.id = sp.subsector_id where sp.session_id = v_sess and sp.is_public and not sp.withdrawn), '[]'::jsonb),
    'negotiation', coalesce((select jsonb_agg(jsonb_build_object('role', x.role, 'stage_key', x.stage_key, 'proposals', x.n, 'subsectors', x.k, 'options', x.o))
             from (select role, stage_key, count(*) n, count(distinct subsector_id) k, count(distinct option_key) o
                   from sub_proposals where session_id = v_sess and not withdrawn group by role, stage_key) x), '[]'::jsonb),
    'joint', coalesce((select jsonb_agg(jsonb_build_object('role', d.role, 'stage_key', d.stage_key, 'kind', d.kind, 'option_key', d.option_key,
               'title', kz_option(kz_stage_by_key(s.scenario, d.stage_key), d.role, d.option_key)->>'title',
               'approve', d.approve, 'status', d.status, 'support_count', coalesce(d.support_count, (select count(*) from joint_votes v where v.draft_id = d.id and v.support)),
               'required_count', coalesce(d.required_count, (kz_joint_need(v_sess, g.id)->>'required')::int), 'sent_via', d.sent_via) order by d.created_at)
             from joint_drafts d join groups g on g.session_id = v_sess and g.role = d.role
             where d.session_id = v_sess and d.status in ('acik','iletildi')), '[]'::jsonb)
  );
end $function$;

create or replace function public.get_public_org(p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $function$
declare v_sess uuid;
begin
  v_sess := kz_live_session(p_slug);
  if v_sess is null then return null; end if;
  return kz_public_org(v_sess);
end $function$;

-- Yönetici paneli (prova oturumları dahil) için aynı özet; yalnızca yönetici.
create or replace function public.admin_public_org(p_session uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
begin
  perform kz_require_admin();
  return kz_public_org(p_session);
end $function$;

-- ===== 12. Senaryo doğrulaması: yeni "hata" kuralları (lib/scenario.ts validateScenario ile aynı) =====
-- Ekonomi etkisinin sayısal değer denetimi (istemcideki econValueErrors ile aynı kurallar)
create or replace function public.kz_num_ok(v jsonb)
returns boolean language sql immutable set search_path = public as $function$
  select coalesce(jsonb_typeof(v) = 'number', false);
$function$;

create or replace function public.kz_num(v jsonb)
returns numeric language sql immutable set search_path = public as $function$
  select case when jsonb_typeof(v) = 'number' then (v::text)::numeric end;
$function$;

create or replace function public.kz_econ_value_errors(e jsonb, p_ctx text)
returns jsonb language plpgsql immutable set search_path = public as $function$
declare out jsonb := '[]'::jsonb; v_op text := e->>'op'; v_need text; a jsonb;
begin
  if jsonb_typeof(e) <> 'object' or v_op is null or not (v_op = any (array['capacity','level','efficiency','import','export','demand','storage','indicator','new_activity'])) then
    return to_jsonb(array[p_ctx || ': bilinmeyen ekonomi işlemi "' || coalesce(case when jsonb_typeof(e) = 'object' then e->>'op' end, '') || '"']);
  end if;
  v_need := case when v_op in ('capacity','indicator') then 'delta' when v_op in ('level','efficiency') then 'pct'
                 when v_op in ('import','export','storage') then 'amount' end;
  if v_need is not null and not kz_num_ok(e->v_need) then out := out || to_jsonb(p_ctx || ': "' || v_op || '" etkisinde ' || v_need || ' sayı olmalı'); end if;
  if v_op = 'demand' and not kz_num_ok(e->'pct') and not kz_num_ok(e->'amount') then out := out || to_jsonb(p_ctx || ': "demand" etkisinde pct veya amount sayı olmalı'); end if;
  if v_op = 'level' and kz_num(e->'pct') < -100 then out := out || to_jsonb(p_ctx || ': üretim düzeyi -%100''ün altına inemez'); end if;
  if v_op = 'efficiency' and kz_num(e->'pct') >= 100 then out := out || to_jsonb(p_ctx || ': verimlilik oranı 100''den küçük olmalı'); end if;
  if v_op = 'new_activity' then
    a := e->'activity';
    if jsonb_typeof(a) is distinct from 'object' or coalesce(a->>'key','') = '' or not coalesce(kz_num(a->'output') >= 0, false) then
      out := out || to_jsonb(p_ctx || ': yeni faaliyetin anahtarı veya üretimi geçersiz');
    end if;
  end if;
  if (e ? 'delay' and jsonb_typeof(e->'delay') <> 'null' and not coalesce(kz_num(e->'delay') % 1 = 0 and kz_num(e->'delay') >= 0, false))
     or (e ? 'duration' and jsonb_typeof(e->'duration') <> 'null' and not coalesce(kz_num(e->'duration') % 1 = 0 and kz_num(e->'duration') >= 1, false)) then
    out := out || to_jsonb(p_ctx || ': gecikme 0 veya pozitif, süre pozitif tam sayı olmalı');
  end if;
  return out;
end $function$;

create or replace function public.kz_econ_ref_errors(p_eff jsonb, p_ctx text, p_has boolean, p_res text[], p_acts text[], p_inds text[])
returns jsonb language plpgsql immutable set search_path = public as $function$
declare out jsonb := '[]'::jsonb; e jsonb; v_op text;
begin
  if jsonb_typeof(p_eff) is distinct from 'array' or jsonb_array_length(p_eff) = 0 then return out; end if;
  if not p_has then return to_jsonb(array[p_ctx || ': ekonomi etkisi var ama senaryoda ekonomi modeli yok']); end if;
  for e in select value from jsonb_array_elements(p_eff) loop
    v_op := e->>'op';
    if v_op in ('capacity','level','efficiency') and not (coalesce(e->>'activity','') = any (p_acts)) then
      out := out || to_jsonb(p_ctx || ': ekonomi etkisinde tanımsız faaliyet "' || coalesce(e->>'activity','') || '"');
    elsif v_op in ('import','export','demand','storage') and not (coalesce(e->>'resource','') = any (p_res)) then
      out := out || to_jsonb(p_ctx || ': ekonomi etkisinde tanımsız kaynak "' || coalesce(e->>'resource','') || '"');
    elsif v_op = 'indicator' and not (coalesce(e->>'key','') = any (p_inds)) then
      out := out || to_jsonb(p_ctx || ': ekonomi etkisinde tanımsız gösterge "' || coalesce(e->>'key','') || '"');
    elsif v_op = 'new_activity' and coalesce(e->'activity'->>'output_resource','') <> '' and not ((e->'activity'->>'output_resource') = any (p_res)) then
      out := out || to_jsonb(p_ctx || ': yeni faaliyetin ürettiği kaynak tanımsız "' || (e->'activity'->>'output_resource') || '"');
    end if;
    out := out || kz_econ_value_errors(e, p_ctx);
  end loop;
  return out;
end $function$;

create or replace function public.kz_validate_org_econ(p_sc jsonb)
returns jsonb language plpgsql immutable set search_path = public as $function$
declare
  out jsonb := '[]'::jsonb; v_eco jsonb := p_sc->'economy'; v_has boolean;
  v_res text[] := '{}'; v_acts text[] := '{}'; v_inds text[] := '{}';
  v_stages jsonb := case when jsonb_typeof(p_sc->'stages') = 'array' then p_sc->'stages' else '[]'::jsonb end;
  st jsonb; r text; d jsonb; o jsonb; c jsonb; a jsonb; k text; ctx text; v_seen text[]; s jsonb; i int; v_key text; v_cr jsonb;
  v_roles text[] := array['uretici','tedarikci','isletme','kamu','tuketici'];
begin
  v_has := jsonb_typeof(v_eco->'resources') = 'array';
  if v_has then
    select coalesce(array_agg(x->>'key'), '{}') into v_res from jsonb_array_elements(v_eco->'resources') x where coalesce(x->>'key','') <> '';
    select coalesce(array_agg(x->>'key'), '{}') into v_acts from jsonb_array_elements(case when jsonb_typeof(v_eco->'activities') = 'array' then v_eco->'activities' else '[]'::jsonb end) x where coalesce(x->>'key','') <> '';
    select coalesce(array_agg(x->>'key'), '{}') into v_inds from jsonb_array_elements(case when jsonb_typeof(v_eco->'indicators') = 'array' then v_eco->'indicators' else '[]'::jsonb end) x where coalesce(x->>'key','') <> '';
  end if;
  -- kararla eklenebilecek faaliyetler (new_activity) diğer seçeneklerden başvurulabilir
  for st in select value from jsonb_array_elements(v_stages) loop
    if jsonb_typeof(st->'decisions') = 'object' then
      for r, d in select key, value from jsonb_each(st->'decisions') loop
        for o in select value from jsonb_array_elements(case when jsonb_typeof(d->'options') = 'array' then d->'options' else '[]'::jsonb end) loop
          if jsonb_typeof(o->'econ') = 'array' then
            select v_acts || coalesce(array_agg(e->'activity'->>'key'), '{}') into v_acts from jsonb_array_elements(o->'econ') e
              where e->>'op' = 'new_activity' and coalesce(e->'activity'->>'key','') <> '';
          end if;
        end loop;
      end loop;
    end if;
  end loop;

  for st in select value from jsonb_array_elements(v_stages) loop
    if jsonb_typeof(st->'decisions') = 'object' then
      for r, d in select key, value from jsonb_each(st->'decisions') loop
        if d is null or jsonb_typeof(d) = 'null' then continue; end if;
        for o in select value from jsonb_array_elements(case when jsonb_typeof(d->'options') = 'array' then d->'options' else '[]'::jsonb end) loop
          ctx := coalesce(st->>'title','') || ' / ' || r || ' / "' || coalesce(o->>'title','') || '"';
          out := out || kz_econ_ref_errors(o->'econ', ctx, v_has, v_res, v_acts, v_inds);
          if jsonb_typeof(o->'approval'->'on_reject') = 'object' then
            out := out || kz_econ_ref_errors(o->'approval'->'on_reject'->'econ', ctx || ' (ret)', v_has, v_res, v_acts, v_inds);
          end if;
        end loop;
      end loop;
    end if;
    out := out || kz_econ_ref_errors(st->'econ_effects', '"' || coalesce(st->>'title','') || '" kriz etkisi', v_has, v_res, v_acts, v_inds);
    if jsonb_typeof(st->'conditional_texts') = 'array' then
      for c in select value from jsonb_array_elements(st->'conditional_texts') loop
        out := out || kz_econ_ref_errors(c->'econ', '"' || coalesce(st->>'title','') || '" gelişme', v_has, v_res, v_acts, v_inds);
      end loop;
    end if;
  end loop;

  if jsonb_typeof(p_sc->'organization'->'enabled') = 'boolean' and (p_sc->'organization'->>'enabled')::boolean then
    foreach r in array v_roles loop
      if jsonb_typeof(p_sc->'organization'->'subsectors'->r) = 'array' then
        v_seen := '{}'; i := 0;
        for s in select value from jsonb_array_elements(p_sc->'organization'->'subsectors'->r) loop
          if jsonb_typeof(s) <> 'object' or (coalesce(s->>'key','') = '' and coalesce(s->>'name','') = '') then continue; end if;
          i := i + 1;
          v_key := coalesce(nullif(s->>'key',''), r || '_' || i);
          if v_key = any (v_seen) then out := out || to_jsonb(r || ': alt sektör anahtarı tekrarlanıyor "' || v_key || '"'); end if;
          v_seen := v_seen || v_key;
          if coalesce(trim(s->>'name'),'') = '' then out := out || to_jsonb(r || ': alt sektör adı boş ("' || v_key || '")'); end if;
        end loop;
        -- Temsil: aynı ana aktörde var olan, kendisi temsil edilmeyen başka bir alt sektör olmalı
        for s in select value from jsonb_array_elements(p_sc->'organization'->'subsectors'->r) loop
          if jsonb_typeof(s) <> 'object' or coalesce(s->>'represented_by','') = '' then continue; end if;
          if s->>'represented_by' = s->>'key' or not ((s->>'represented_by') = any (v_seen))
             or exists (select 1 from jsonb_array_elements(p_sc->'organization'->'subsectors'->r) h
                        where jsonb_typeof(h) = 'object' and h->>'key' = s->>'represented_by' and coalesce(h->>'represented_by','') <> '') then
            out := out || to_jsonb(r || ': alt sektör temsili geçersiz ("' || coalesce(s->>'key','') || '" → "' || (s->>'represented_by') || '")');
          end if;
        end loop;
      end if;
    end loop;
    v_cr := p_sc->'organization'->'consensus_ratio';
    if jsonb_typeof(v_cr) = 'number' and not ((v_cr::text)::numeric > 0 and (v_cr::text)::numeric <= 1) then
      out := out || to_jsonb('Uzlaşı oranı 0 ile 1 arasında olmalı'::text);
    end if;
  end if;

  if v_has then
    for a in select value from jsonb_array_elements(case when jsonb_typeof(v_eco->'activities') = 'array' then v_eco->'activities' else '[]'::jsonb end) loop
      if coalesce(a->>'key','') = '' then continue; end if;
      if coalesce(a->>'output_resource','') <> '' and not ((a->>'output_resource') = any (v_res)) then
        out := out || to_jsonb('Ekonomi: "' || coalesce(a->>'label', a->>'key') || '" faaliyetinin ürettiği kaynak tanımsız "' || (a->>'output_resource') || '"');
      end if;
      if jsonb_typeof(a->'inputs') = 'object' then
        for k in select key from jsonb_each(a->'inputs') where jsonb_typeof(value) = 'number' and (value::text)::numeric <> 0 loop
          if not (k = any (v_res)) then out := out || to_jsonb('Ekonomi: "' || coalesce(a->>'label', a->>'key') || '" faaliyetinin girdisi tanımsız kaynak "' || k || '"'); end if;
        end loop;
      end if;
    end loop;
    for a in select value from jsonb_array_elements(case when jsonb_typeof(v_eco->'demand') = 'array' then v_eco->'demand' else '[]'::jsonb end) loop
      if coalesce(a->>'resource','') <> '' and not ((a->>'resource') = any (v_res)) then
        out := out || to_jsonb('Ekonomi: talep tanımsız kaynağa bağlı "' || (a->>'resource') || '"');
      end if;
    end loop;
    -- Faaliyet ve talep değerleri: negatif veya sayı olmayan değer kabul edilmez
    for a in select value from jsonb_array_elements(case when jsonb_typeof(v_eco->'activities') = 'array' then v_eco->'activities' else '[]'::jsonb end) loop
      if jsonb_typeof(a) <> 'object' or coalesce(a->>'key','') = '' then continue; end if;
      if not coalesce(kz_num(a->'output') >= 0, false)
         or (a ? 'capacity' and jsonb_typeof(a->'capacity') <> 'null' and not coalesce(kz_num(a->'capacity') >= 0, false))
         or (jsonb_typeof(a->'inputs') = 'object' and exists (select 1 from jsonb_each(a->'inputs') x where not coalesce(kz_num(x.value) >= 0, false))) then
        out := out || to_jsonb('Ekonomi: "' || coalesce(nullif(a->>'label',''), a->>'key') || '" faaliyetinde negatif veya sayı olmayan değer var');
      end if;
    end loop;
    for a in select value from jsonb_array_elements(case when jsonb_typeof(v_eco->'demand') = 'array' then v_eco->'demand' else '[]'::jsonb end) loop
      if coalesce(a->>'resource','') <> '' and not coalesce(kz_num(a->'amount') >= 0, false) then
        out := out || to_jsonb('Ekonomi: "' || (a->>'resource') || '" talebi negatif veya sayı değil');
      end if;
    end loop;
  end if;
  return out;
end $function$;

-- 007'deki kz_validate_scenario gövdesi aynen; yalnızca sona 008 kuralları eklendi.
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
  out := out || kz_validate_org_econ(p_sc);  -- 008: alt sektör ve ekonomi kuralları
  return out;
end $function$;

-- ===== 13. Yetkiler (varsayılan yetkiler kapalı; her fonksiyon açıkça verilir) =====
revoke all on function public.kz_secure_code(int), public.kz_unique_code(uuid,int), public.kz_org_on(uuid),
  public.trg_group_org(), public.trg_decision_econ(), public.kz_member(uuid), public.kz_leader(uuid), public.kz_role_of(participants),
  public.kz_joint_need(uuid,uuid), public.kz_joint_send(uuid,uuid,text,boolean), public.kz_leader_total(uuid),
  public.kz_econ_ref_errors(jsonb,text,boolean,text[],text[],text[]), public.kz_public_org(uuid), public.kz_sub_eligible(uuid),
  public.kz_num(jsonb), public.kz_num_ok(jsonb), public.kz_econ_value_errors(jsonb,text) from public, anon, authenticated;
revoke all on function public.kz_validate_org_econ(jsonb), public.kz_validate_scenario(jsonb) from public, anon;
grant execute on function public.kz_validate_org_econ(jsonb), public.kz_validate_scenario(jsonb),
  public.kz_econ_ref_errors(jsonb,text,boolean,text[],text[],text[]), public.kz_num(jsonb), public.kz_num_ok(jsonb),
  public.kz_econ_value_errors(jsonb,text) to authenticated;

revoke all on function public.join_session(text,text,text,text), public.participant_submit(uuid,text),
  public.participant_respond(uuid,uuid,boolean) from public;
grant execute on function public.join_session(text,text,text,text), public.participant_submit(uuid,text),
  public.participant_respond(uuid,uuid,boolean) to anon, authenticated;

revoke all on function public.join_by_code(text,text,text), public.get_org_state(uuid), public.get_public_org(text),
  public.sub_propose(uuid,text,text), public.sub_withdraw(uuid,uuid), public.org_message(uuid,text,text,uuid,text),
  public.joint_draft_create(uuid,text,text,uuid,boolean,text), public.joint_vote(uuid,uuid,boolean,text),
  public.joint_draft_withdraw(uuid,uuid), public.leader_send(uuid,uuid), public.leader_answer_submit(uuid,jsonb) from public;
grant execute on function public.join_by_code(text,text,text), public.get_org_state(uuid), public.get_public_org(text),
  public.sub_propose(uuid,text,text), public.sub_withdraw(uuid,uuid), public.org_message(uuid,text,text,uuid,text),
  public.joint_draft_create(uuid,text,text,uuid,boolean,text), public.joint_vote(uuid,uuid,boolean,text),
  public.joint_draft_withdraw(uuid,uuid), public.leader_send(uuid,uuid), public.leader_answer_submit(uuid,jsonb) to anon, authenticated;

revoke all on function public.admin_send_joint(uuid,text), public.admin_leader_assessment(uuid,boolean),
  public.admin_leader_score(uuid,text,numeric), public.admin_assign_leader(uuid,text,uuid,text), public.admin_end_leader(uuid,text,text),
  public.admin_leader_code(uuid,text,text), public.admin_subsector_upsert(uuid,text,text,text,text,boolean,int),
  public.admin_subsector_regen_code(uuid), public.admin_participant_set(uuid,boolean,uuid), public.admin_proposal_public(uuid,boolean),
  public.admin_public_org(uuid), public.admin_subsector_represent(uuid,uuid) from public, anon;
grant execute on function public.admin_send_joint(uuid,text), public.admin_leader_assessment(uuid,boolean),
  public.admin_leader_score(uuid,text,numeric), public.admin_assign_leader(uuid,text,uuid,text), public.admin_end_leader(uuid,text,text),
  public.admin_leader_code(uuid,text,text), public.admin_subsector_upsert(uuid,text,text,text,text,boolean,int),
  public.admin_subsector_regen_code(uuid), public.admin_participant_set(uuid,boolean,uuid), public.admin_proposal_public(uuid,boolean),
  public.admin_public_org(uuid), public.admin_subsector_represent(uuid,uuid) to authenticated;

commit;
