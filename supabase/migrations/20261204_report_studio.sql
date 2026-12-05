-- Report Studio: each person collects charts ("clips") from the hub and builds their own reports from them.
-- A clip is a frozen copy of a chart as it looked when it was added. Reports hold their pages (with the clips placed on them) as JSON.
-- Rows are private to the person who made them.

create table if not exists public.hub_studio_clips (
  id uuid primary key default gen_random_uuid(),
  email text not null default private.jwt_email(),
  snap jsonb not null check (pg_column_size(snap) < 400000),
  created_at timestamptz not null default now()
);
create index if not exists hub_studio_clips_email on public.hub_studio_clips (email, created_at desc);

create table if not exists public.hub_studio_reports (
  id uuid primary key default gen_random_uuid(),
  email text not null default private.jwt_email(),
  title text not null default '' check (char_length(title) <= 200),
  subtitle text not null default '' check (char_length(subtitle) <= 300),
  pages jsonb not null default '[]'::jsonb check (pg_column_size(pages) < 3000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hub_studio_reports_email on public.hub_studio_reports (email, updated_at desc);

alter table public.hub_studio_clips enable row level security;
alter table public.hub_studio_reports enable row level security;
drop policy if exists "Own clips" on public.hub_studio_clips;
create policy "Own clips" on public.hub_studio_clips for all to authenticated
  using (email = (select private.jwt_email())) with check (email = (select private.jwt_email()) and (select private.has_any_access()));
drop policy if exists "Own custom reports" on public.hub_studio_reports;
create policy "Own custom reports" on public.hub_studio_reports for all to authenticated
  using (email = (select private.jwt_email())) with check (email = (select private.jwt_email()) and (select private.has_any_access()));

revoke all on public.hub_studio_clips, public.hub_studio_reports from anon, public;
grant select, insert, update, delete on public.hub_studio_clips, public.hub_studio_reports to authenticated;

-- keep one person from filling the tables: 300 collected charts and 100 reports each
create or replace function private.studio_cap() returns trigger language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if tg_table_name = 'hub_studio_clips' then
    select count(*) into n from public.hub_studio_clips where email = new.email;
    if n >= 300 then raise exception 'You have reached the limit of 300 collected charts. Remove some to add more.'; end if;
  else
    select count(*) into n from public.hub_studio_reports where email = new.email;
    if n >= 100 then raise exception 'You have reached the limit of 100 reports. Delete one to add another.'; end if;
  end if;
  return new;
end $$;
drop trigger if exists hub_studio_clips_cap on public.hub_studio_clips;
create trigger hub_studio_clips_cap before insert on public.hub_studio_clips for each row execute function private.studio_cap();
drop trigger if exists hub_studio_reports_cap on public.hub_studio_reports;
create trigger hub_studio_reports_cap before insert on public.hub_studio_reports for each row execute function private.studio_cap();
