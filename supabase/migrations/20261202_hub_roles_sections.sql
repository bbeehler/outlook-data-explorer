-- Role-based access to hub sections.
-- Roles: super_admin, admin, member, affiliate, advertiser (and buyer, for people who bought a report).
-- hub_sections says which roles can see each section; super admins always can. A section not listed is unchanged.
-- First section: studio (Benchmarking Studio), open to super admins only.

-- Advertiser joins member and affiliate as a role on the access list
alter table public.outlook_access drop constraint if exists outlook_access_role_check;
alter table public.outlook_access add constraint outlook_access_role_check check (role in ('member', 'affiliate', 'advertiser'));

-- Super admins: admins who are also on this list. Nobody can read or change it from the app.
create table if not exists public.hub_super_admins (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
alter table public.hub_super_admins enable row level security;
revoke all on public.hub_super_admins from anon, authenticated;
insert into public.hub_super_admins (email) values ('brian.beehler@aiacanada.com') on conflict do nothing;

create or replace function private.is_super_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() and exists (select 1 from public.hub_super_admins s where s.email = private.jwt_email());
$$;
revoke all on function private.is_super_admin() from public, anon;
grant execute on function private.is_super_admin() to authenticated;

create or replace function private.hub_role() returns text language sql stable security definer set search_path = '' as $$
  select case
    when private.is_super_admin() then 'super_admin'
    when private.is_admin() then 'admin'
    when exists (select 1 from public.outlook_access a where a.email = private.jwt_email() and a.role = 'member') then 'member'
    when exists (select 1 from public.outlook_access a where a.email = private.jwt_email() and a.role = 'affiliate') then 'affiliate'
    when exists (select 1 from public.outlook_access a where a.email = private.jwt_email() and a.role = 'advertiser') then 'advertiser'
    when private.has_any_access() then 'buyer'
    else null end;
$$;

-- Which roles can see each section
create table if not exists public.hub_sections (
  section text primary key check (section ~ '^[a-z][a-z0-9_]{1,40}$'),
  label text not null,
  roles text[] not null default '{}' check (roles <@ array['admin', 'member', 'affiliate', 'advertiser', 'buyer']::text[]),
  updated_at timestamptz not null default now()
);
alter table public.hub_sections enable row level security;
revoke all on public.hub_sections from anon;
grant select, update on public.hub_sections to authenticated;
drop policy if exists "Super admins read section access" on public.hub_sections;
create policy "Super admins read section access" on public.hub_sections for select to authenticated using ((select private.is_super_admin()));
drop policy if exists "Super admins change section access" on public.hub_sections;
create policy "Super admins change section access" on public.hub_sections for update to authenticated
  using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
insert into public.hub_sections (section, label, roles) values ('studio', 'Benchmarking Studio', '{}') on conflict do nothing;

create or replace function private.can_see(sec text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_super_admin()
      or coalesce((select coalesce(private.hub_role(), '') = any (s.roles) from public.hub_sections s where s.section = sec), true);
$$;
revoke all on function private.can_see(text) from public, anon;
grant execute on function private.can_see(text) to authenticated;

-- Benchmarking Studio: every read and write also needs the studio section
create or replace function private.dataset_open(d public.hub_datasets) returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_see('studio')
     and (private.is_admin() or (d.status = 'published' and private.has_any_access() and not (coalesce(private.hub_role(), '') = any (d.hidden_from))));
$$;

drop policy if exists "Admins add datasets" on public.hub_datasets;
create policy "Admins add datasets" on public.hub_datasets for insert to authenticated with check ((select private.is_admin()) and (select private.can_see('studio')));
drop policy if exists "Admins change datasets" on public.hub_datasets;
create policy "Admins change datasets" on public.hub_datasets for update to authenticated
  using ((select private.is_admin()) and (select private.can_see('studio'))) with check ((select private.is_admin()) and (select private.can_see('studio')));
drop policy if exists "Admins delete datasets" on public.hub_datasets;
create policy "Admins delete datasets" on public.hub_datasets for delete to authenticated using ((select private.is_admin()) and (select private.can_see('studio')));

drop policy if exists "Admins read all data files" on storage.objects;
create policy "Admins read all data files" on storage.objects for select to authenticated
  using (bucket_id = 'hub-data' and (select private.is_admin()) and (select private.can_see('studio')));
drop policy if exists "Admins upload data files" on storage.objects;
create policy "Admins upload data files" on storage.objects for insert to authenticated
  with check (bucket_id = 'hub-data' and (select private.is_admin()) and (select private.can_see('studio')));
drop policy if exists "Admins replace data files" on storage.objects;
create policy "Admins replace data files" on storage.objects for update to authenticated
  using (bucket_id = 'hub-data' and (select private.is_admin()) and (select private.can_see('studio')));
drop policy if exists "Admins delete data files" on storage.objects;
create policy "Admins delete data files" on storage.objects for delete to authenticated
  using (bucket_id = 'hub-data' and (select private.is_admin()) and (select private.can_see('studio')));

drop policy if exists "Read KPIs you can use" on public.hub_kpis;
create policy "Read KPIs you can use" on public.hub_kpis for select to authenticated using (
  (select private.can_see('studio')) and (
    (select private.is_admin())
    or (status = 'published' and (select private.has_any_access()) and not (coalesce((select private.hub_role()), '') = any (hidden_from)))));
drop policy if exists "Admins add KPIs" on public.hub_kpis;
create policy "Admins add KPIs" on public.hub_kpis for insert to authenticated with check ((select private.is_admin()) and (select private.can_see('studio')));
drop policy if exists "Admins change KPIs" on public.hub_kpis;
create policy "Admins change KPIs" on public.hub_kpis for update to authenticated
  using ((select private.is_admin()) and (select private.can_see('studio'))) with check ((select private.is_admin()) and (select private.can_see('studio')));
drop policy if exists "Admins delete KPIs" on public.hub_kpis;
create policy "Admins delete KPIs" on public.hub_kpis for delete to authenticated using ((select private.is_admin()) and (select private.can_see('studio')));

drop policy if exists "Own saved reports" on public.hub_saved_reports;
create policy "Own saved reports" on public.hub_saved_reports for all to authenticated
  using (email = (select private.jwt_email()) and (select private.can_see('studio')))
  with check (email = (select private.jwt_email()) and (select private.has_any_access()) and (select private.can_see('studio')));

-- hub_access() also says whether the person is a super admin and which listed sections they can see
create or replace function public.hub_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'member', exists (select 1 from public.outlook_access a where a.email = private.jwt_email()),
    'role', private.hub_role(),
    'admin', private.is_admin(),
    'super', private.is_super_admin(),
    'sections', coalesce((select jsonb_object_agg(s.section, private.can_see(s.section)) from public.hub_sections s), '{}'::jsonb),
    'subscription', (select jsonb_build_object('status', e.status, 'until', e.current_period_end, 'portal', e.stripe_customer is not null)
                     from public.hub_entitlements e where e.email = private.jwt_email() and e.kind = 'subscription'
                     order by (e.status in ('active', 'trialing', 'past_due')) desc, e.created_at desc limit 1),
    'subscribed', private.has_subscription(),
    'reports', coalesce((select jsonb_agg(distinct e.report_key) from public.hub_entitlements e
                         where e.email = private.jwt_email() and e.kind = 'report' and e.status = 'active'
                           and (e.current_period_end is null or e.current_period_end > now())), '[]'::jsonb),
    'until', coalesce((select jsonb_object_agg(k, u) from (select e.report_key k, max(e.current_period_end) u from public.hub_entitlements e
                         where e.email = private.jwt_email() and e.kind = 'report' and e.status = 'active'
                           and e.current_period_end > now() group by e.report_key) x), '{}'::jsonb),
    'receipts', exists (select 1 from public.hub_entitlements e where e.email = private.jwt_email() and e.stripe_customer is not null));
$$;
