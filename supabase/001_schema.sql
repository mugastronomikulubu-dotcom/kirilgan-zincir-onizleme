-- Kırılgan Zincir – veritabanı şeması
create extension if not exists pgcrypto;

-- ---------- Ayarlar ve yöneticiler ----------
create table if not exists app_settings (key text primary key, value text not null);
create table if not exists admins (user_id uuid primary key references auth.users on delete cascade, created_at timestamptz default now());

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

-- Yetkili e-posta adresi kayıt olduğunda kendini yönetici yapar
create or replace function claim_admin() returns boolean
language plpgsql security definer set search_path = public, auth as $$
declare v_email text; v_ok boolean;
begin
  if auth.uid() is null then return false; end if;
  select lower(email), email_confirmed_at is not null into v_email, v_ok from auth.users where id = auth.uid();
  if v_ok and exists (select 1 from app_settings where key = 'admin_email'
       and v_email = any (string_to_array(lower(replace(value,' ','')), ','))) then
    insert into admins(user_id) values (auth.uid()) on conflict do nothing;
    return true;
  end if;
  return is_admin();
end $$;

-- ---------- Simülasyonlar ----------
create table if not exists simulations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  status text not null default 'draft' check (status in ('draft','approved','published','archived')),
  scenario jsonb not null default '{}'::jsonb,
  source_filename text, source_path text, source_text text,
  generation_method text,
  join_slug text unique not null default substr(replace(gen_random_uuid()::text,'-',''),1,8),
  approved_at timestamptz, approved_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists scenario_versions (
  id bigserial primary key,
  simulation_id uuid not null references simulations on delete cascade,
  scenario jsonb not null, note text, created_by uuid,
  created_at timestamptz not null default now()
);

-- Senaryo değişirse onay düşer (onaysız yayın engeli)
create or replace function trg_sim_update() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if new.scenario is distinct from old.scenario and old.status in ('approved','published')
     and new.status = old.status then
    new.status := 'draft'; new.approved_at := null; new.approved_by := null;
  end if;
  return new;
end $$;
drop trigger if exists sim_update on simulations;
create trigger sim_update before update on simulations for each row execute function trg_sim_update();

-- ---------- Oturumlar (canlı / prova) ----------
create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  simulation_id uuid not null references simulations on delete cascade,
  mode text not null check (mode in ('live','test')),
  scenario jsonb not null,
  status text not null default 'ready' check (status in ('ready','running','paused','finished')),
  current_stage int not null default -1,
  stage_status text not null default 'idle' check (stage_status in ('idle','open','closed')),
  stage_deadline timestamptz,
  paused_remaining_sec int,
  report jsonb,
  report_approved boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  started_at timestamptz, ended_at timestamptz
);

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  role text not null,
  code text not null,
  unique (session_id, role)
);

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  group_id uuid not null references groups on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  display_name text not null,
  is_rep boolean not null default false,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table if not exists decisions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions on delete cascade,
  stage_key text not null,
  role text not null,
  option_key text not null,
  status text not null check (status in ('pending_approval','final','rejected_revote','void')),
  outcome text,
  submitted_by uuid references participants on delete set null,
  via text not null default 'participant',
  created_at timestamptz not null default clock_timestamp(),
  finalized_at timestamptz
);
create unique index if not exists decisions_active on decisions(session_id, stage_key, role)
  where status in ('pending_approval','final');

create table if not exists approvals (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references decisions on delete cascade,
  session_id uuid not null references sessions on delete cascade,
  stage_key text not null,
  requester_role text not null,
  approver_role text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','expired','cancelled')),
  deadline timestamptz,
  responded_at timestamptz,
  responded_by uuid references participants on delete set null,
  via text,
  created_at timestamptz not null default clock_timestamp()
);

create table if not exists score_events (
  seq bigserial primary key,
  session_id uuid not null references sessions on delete cascade,
  stage_key text,
  decision_id uuid references decisions on delete set null,
  kind text not null check (kind in ('country','group')),
  role text,
  metric text not null,
  delta numeric not null,
  before_val numeric,
  after_val numeric,
  reason text,
  created_at timestamptz not null default clock_timestamp()
);

create table if not exists audit_log (
  id bigserial primary key,
  simulation_id uuid references simulations on delete cascade,
  session_id uuid references sessions on delete cascade,
  actor text not null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default clock_timestamp()
);

-- Gerçek zamanlı sinyal: yalnızca sürüm sayacı içerir, gizli veri yok
create table if not exists signals (
  session_id uuid primary key references sessions on delete cascade,
  simulation_id uuid not null,
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_sessions_sim on sessions(simulation_id);
create index if not exists idx_groups_session on groups(session_id);
create index if not exists idx_part_group on participants(group_id);
create index if not exists idx_dec_session on decisions(session_id);
create index if not exists idx_appr_session on approvals(session_id);
create index if not exists idx_appr_decision on approvals(decision_id);
create index if not exists idx_score_session on score_events(session_id);
create index if not exists idx_audit_sim on audit_log(simulation_id);
create index if not exists idx_audit_session on audit_log(session_id);

-- ---------- RLS ----------
alter table app_settings enable row level security;
alter table admins enable row level security;
alter table simulations enable row level security;
alter table scenario_versions enable row level security;
alter table sessions enable row level security;
alter table groups enable row level security;
alter table participants enable row level security;
alter table decisions enable row level security;
alter table approvals enable row level security;
alter table score_events enable row level security;
alter table audit_log enable row level security;
alter table signals enable row level security;

do $$
declare t text;
begin
  foreach t in array array['simulations','scenario_versions','sessions','groups','participants','decisions','approvals','score_events','audit_log','app_settings']
  loop
    execute format('drop policy if exists admin_all on %I', t);
    execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t);
  end loop;
end $$;
drop policy if exists admin_self on admins;
create policy admin_self on admins for select to authenticated using (user_id = auth.uid());
drop policy if exists signals_read on signals;
create policy signals_read on signals for select to anon, authenticated using (true);

-- Kayıt defterinin silinmesini/değiştirilmesini engelle
create or replace function trg_no_change() returns trigger language plpgsql as $$
begin raise exception 'Kayıtlar değiştirilemez veya silinemez'; end $$;
drop trigger if exists audit_immutable on audit_log;
create trigger audit_immutable before update on audit_log for each row execute function trg_no_change();
drop trigger if exists score_immutable on score_events;
create trigger score_immutable before update on score_events for each row execute function trg_no_change();

-- Realtime
do $$ begin
  alter publication supabase_realtime add table signals;
exception when others then null; end $$;

-- Depolama: kurgu belgeleri (özel)
insert into storage.buckets (id, name, public) values ('kurgular','kurgular', false) on conflict do nothing;
drop policy if exists kurgular_admin on storage.objects;
create policy kurgular_admin on storage.objects for all to authenticated
  using (bucket_id = 'kurgular' and is_admin()) with check (bucket_id = 'kurgular' and is_admin());
