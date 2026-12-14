-- Super Admins can make people Admins or Super Admins from Manage access.
-- Admin = profiles.role 'admin' + membership_status 'active' (private.is_admin). Super Admin = Admin + hub_super_admins.
-- Someone who has never signed in is saved as pending and promoted when their profile is created (first sign-in).
-- Every change is logged in hub_admin_log. Nobody can change their own level.

create table if not exists public.hub_pending_admins (
  email text primary key check (email = lower(email)),
  level text not null check (level in ('admin', 'super_admin')),
  added_at timestamptz not null default now(),
  added_by text not null default ''
);
alter table public.hub_pending_admins enable row level security;
revoke all on public.hub_pending_admins from anon, authenticated;

create table if not exists public.hub_admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  by_email text not null,
  email text not null,
  level text not null,
  result text not null
);
alter table public.hub_admin_log enable row level security;
revoke all on public.hub_admin_log from anon, authenticated;

-- List of Admins and Super Admins (signed in or pending). Super Admins only.
create or replace function public.hub_admin_list()
returns table (email text, level text, pending boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_super_admin() then raise exception 'super_admins_only' using errcode = '42501'; end if;
  return query
    select p.email, case when s.email is not null then 'super_admin' else 'admin' end, false
      from public.profiles p left join public.hub_super_admins s on s.email = p.email
     where p.role = 'admin' and p.membership_status = 'active'
    union all
    select q.email, q.level, true from public.hub_pending_admins q
     where not exists (select 1 from public.profiles p where p.email = q.email and p.role = 'admin' and p.membership_status = 'active')
    order by 1;
end; $$;
revoke all on function public.hub_admin_list() from public, anon;
grant execute on function public.hub_admin_list() to authenticated;

-- Set someone's admin level: 'none', 'admin' or 'super_admin'. Super Admins only.
-- Returns 'set' (applied now), 'pending' (applies at first sign-in) or 'self' (refused: your own level).
create or replace function public.hub_set_admin(p_email text, p_level text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  me text := private.jwt_email();
  has_profile boolean;
  res text;
begin
  if not private.is_super_admin() then raise exception 'super_admins_only' using errcode = '42501'; end if;
  if p_level not in ('none', 'admin', 'super_admin') then raise exception 'bad_level'; end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad_email'; end if;
  if e = me then return 'self'; end if;

  select exists (select 1 from public.profiles where email = e) into has_profile;

  if p_level = 'none' then
    update public.profiles set role = 'member', updated_at = now() where email = e and role = 'admin';
    delete from public.hub_super_admins where email = e;
    delete from public.hub_pending_admins where email = e;
    res := 'set';
  elsif has_profile then
    update public.profiles set role = 'admin', membership_status = 'active', updated_at = now() where email = e;
    if p_level = 'super_admin' then insert into public.hub_super_admins (email) values (e) on conflict do nothing;
    else delete from public.hub_super_admins where email = e; end if;
    delete from public.hub_pending_admins where email = e;
    res := 'set';
  else
    insert into public.hub_pending_admins (email, level, added_by) values (e, p_level, me)
      on conflict (email) do update set level = excluded.level, added_by = excluded.added_by, added_at = now();
    res := 'pending';
  end if;

  -- An Admin needs to be able to sign in: make sure they are on the access list.
  if p_level <> 'none' then
    insert into public.outlook_access (email, organization, source, role)
    values (e, 'AIA Canada', 'manual', 'member') on conflict (email) do nothing;
  end if;

  insert into public.hub_admin_log (by_email, email, level, result) values (me, e, p_level, res);
  return res;
end; $$;
revoke all on function public.hub_set_admin(text, text) from public, anon;
grant execute on function public.hub_set_admin(text, text) to authenticated;

-- Apply a pending level when the person's profile is created at first sign-in.
create or replace function private.apply_pending_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
declare lvl text;
begin
  select level into lvl from public.hub_pending_admins where email = lower(new.email);
  if lvl is not null then
    new.role := 'admin';
    new.membership_status := 'active';
    if lvl = 'super_admin' then insert into public.hub_super_admins (email) values (lower(new.email)) on conflict do nothing; end if;
    delete from public.hub_pending_admins where email = lower(new.email);
  end if;
  return new;
end; $$;
revoke all on function private.apply_pending_admin() from public, anon, authenticated;

drop trigger if exists apply_pending_admin on public.profiles;
create trigger apply_pending_admin before insert or update of email on public.profiles
  for each row execute function private.apply_pending_admin();
