-- Research Hub reporting: what gets used, by which organization. Admin-only, and never per person:
-- the page shows totals and organization-level figures. A user id is kept on each row only so the
-- report can count distinct people and returning people; it is never returned by any function.

create table if not exists public.hub_usage (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null,
  page text not null default '',
  item text not null default '',
  lang text not null default 'en',
  user_id uuid,
  org_id bigint,
  org text not null default '',
  role text not null default '',
  sid text not null default ''
);
create index if not exists hub_usage_at on public.hub_usage (at desc);
create index if not exists hub_usage_kind_at on public.hub_usage (kind, at desc);
create index if not exists hub_usage_user_at on public.hub_usage (user_id, at desc);
alter table public.hub_usage enable row level security;   -- no policies: reached only through the functions below
revoke all on public.hub_usage from anon, authenticated, public;

-- Called by the pages. Anyone may call it; it only ever adds one short row of a known kind.
-- Visitors who are not signed in can only record welcome-page and landing-page events.
create or replace function public.hub_track(kind text, page text default '', item text default '', lang text default 'en', sid text default '')
 returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  em text := private.jwt_email();
  o_name text := ''; o_id bigint; r text := '';
begin
  if kind is null or kind not in ('session', 'page', 'chart_csv', 'chart_copy', 'chart_ai', 'chart_pop', 'chart_explain', 'report_pdf', 'builder_export', 'builder_add',
      'help_video', 'search', 'welcome_view', 'welcome_play', 'welcome_done', 'welcome_cta', 'welcome_demo', 'landing_view') then return; end if;
  if uid is null then
    if kind not in ('welcome_view', 'welcome_play', 'welcome_done', 'welcome_cta', 'welcome_demo', 'landing_view') then return; end if;
    if (select count(*) from public.hub_usage u where u.user_id is null and u.at > now() - interval '1 minute') >= 300 then return; end if;
  else
    if (select count(*) from public.hub_usage u where u.user_id = uid and u.at > now() - interval '1 minute') >= 90 then return; end if;
    select coalesce(a.organization, ''), a.insightly_org_id into o_name, o_id from public.outlook_access a where a.email = em;
    r := coalesce(private.hub_role(), '');
  end if;
  insert into public.hub_usage (kind, page, item, lang, user_id, org_id, org, role, sid)
  values (kind, left(coalesce(page, ''), 120), left(coalesce(item, ''), 160), case when lang = 'fr' then 'fr' else 'en' end,
          uid, o_id, left(coalesce(o_name, ''), 200), r, left(coalesce(sid, ''), 40));
end $$;
revoke all on function public.hub_track(text, text, text, text, text) from public;
grant execute on function public.hub_track(text, text, text, text, text) to anon, authenticated;

-- The whole reporting page in one call. Admins only. Dates are days in Eastern time, both included.
-- AIA Canada staff (hub admins) are left out unless include_staff is true.
create or replace function public.hub_usage_report(d_from date, d_to date, include_staff boolean default false)
 returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  t0 timestamptz; t1 timestamptz; res jsonb;
begin
  if not private.is_admin() then raise exception 'Not allowed'; end if;
  if d_from is null or d_to is null or d_to < d_from or d_to - d_from > 800 then raise exception 'Bad date range'; end if;
  t0 := (d_from::timestamp at time zone 'America/Toronto');
  t1 := ((d_to + 1)::timestamp at time zone 'America/Toronto');

  with staff as (
    select p.id from public.profiles p where p.role = 'admin'
  ), ev as (
    select u.*, (u.at at time zone 'America/Toronto')::date d
    from public.hub_usage u
    where u.at >= t0 and u.at < t1 and (include_staff or u.role not in ('admin', 'super_admin'))
  ), sx as (   -- signed-in activity
    select e.*, coalesce(nullif(e.org, ''), case when e.role = 'buyer' then '(Report buyers)' else '(No organization on file)' end) og
    from ev e where e.user_id is not null
  ), ppl as (  -- people who may sign in, with their organization (staff left out unless asked)
    select a.email, nullif(a.organization, '') org, a.role, au.id uid, au.last_sign_in_at, au.created_at
    from public.outlook_access a left join auth.users au on lower(au.email) = a.email
    where include_staff or au.id is null or au.id not in (select id from staff)
  ), accounts as (   -- everyone with an account, including report buyers
    select au.id, au.created_at, au.last_sign_in_at from auth.users au
    where include_staff or au.id not in (select id from staff)
  ), per_user as (
    select user_id, count(distinct d) days from sx group by user_id
  ), weeks as (
    select generate_series(date_trunc('week', d_from::timestamp), date_trunc('week', d_to::timestamp), interval '1 week')::date wk
  ), org_rows as (
    select s.og org, count(distinct s.user_id) people, count(*) filter (where s.kind = 'session') visits,
           count(*) filter (where s.kind = 'page') views, max(s.at) last_at,
           (select x.item from sx x where x.kind = 'page' and x.item <> '' and x.og = s.og group by x.item order by count(*) desc, x.item limit 1) top_report
    from sx s group by s.og
  ), org_access as (
    select org, count(*) n from ppl where org is not null group by org
  ), ai as (
    select l.*, a.organization org from public.outlook_ai_log l
    left join auth.users au on au.id = l.user_id left join public.outlook_access a on a.email = lower(au.email)
    where l.asked_at >= t0 and l.asked_at < t1 and (include_staff or l.user_id is null or l.user_id not in (select id from staff))
  ), reg as (
    select * from public.outlook_registrations r where r.requested_at >= t0 and r.requested_at < t1
  ), ent as (
    select * from public.hub_entitlements e where e.created_at >= t0 and e.created_at < t1
  ), clicks as (
    select * from public.hub_sponsor_clicks c where c.at >= t0 and c.at < t1
  )
  select jsonb_build_object(
    'from', d_from, 'to', d_to, 'include_staff', include_staff,
    'tracking_since', (select min(at) from public.hub_usage),
    'now', jsonb_build_object(
      'people_with_access', (select count(*) from ppl),
      'orgs_with_access', (select count(distinct org) from ppl where org is not null),
      'member_orgs', (select count(*) from public.outlook_member_orgs m where m.status = 'current'),
      'accounts', (select count(*) from accounts),
      'signed_in_ever', (select count(*) from accounts where last_sign_in_at is not null),
      'orgs_signed_in_ever', (select count(distinct org) from ppl where org is not null and last_sign_in_at is not null),
      'active_subscriptions', (select count(*) from public.hub_entitlements e where e.kind = 'subscription' and e.status in ('active', 'trialing', 'past_due')),
      'saved_builder_reports', (select count(*) from public.hub_studio_reports)),
    'range', jsonb_build_object(
      'active_people', (select count(distinct user_id) from sx),
      'active_orgs', (select count(distinct org) from sx where org <> ''),
      'returning_people', (select count(*) from per_user where days >= 2),
      'visits', (select count(*) from sx where kind = 'session'),
      'page_views', (select count(*) from sx where kind = 'page'),
      'first_sign_ins', (select count(*) from accounts where created_at >= t0 and created_at < t1 and last_sign_in_at is not null)),
    'weekly', coalesce((select jsonb_agg(jsonb_build_object('week', w.wk,
        'people', (select count(distinct user_id) from sx where d >= w.wk and d < w.wk + 7),
        'orgs', (select count(distinct org) from sx where org <> '' and d >= w.wk and d < w.wk + 7),
        'views', (select count(*) from sx where kind = 'page' and d >= w.wk and d < w.wk + 7),
        'first_sign_ins', (select count(*) from accounts a where a.last_sign_in_at is not null and (a.created_at at time zone 'America/Toronto')::date >= w.wk and (a.created_at at time zone 'America/Toronto')::date < w.wk + 7),
        'questions', (select count(*) from ai where (asked_at at time zone 'America/Toronto')::date >= w.wk and (asked_at at time zone 'America/Toronto')::date < w.wk + 7)
      ) order by w.wk) from weeks w), '[]'::jsonb),
    'orgs', coalesce((select jsonb_agg(jsonb_build_object('org', o.org, 'with_access', coalesce(oa.n, 0), 'people', o.people, 'visits', o.visits, 'views', o.views,
        'last', (o.last_at at time zone 'America/Toronto')::date, 'top_report', coalesce(o.top_report, '')) order by o.views desc, o.visits desc, o.org)
      from (select * from org_rows order by views desc, visits desc limit 500) o left join org_access oa on oa.org = o.org), '[]'::jsonb),
    'reports', coalesce((select jsonb_agg(x order by (x ->> 'views')::int desc) from (
      select jsonb_build_object('report', item, 'views', count(*), 'people', count(distinct user_id), 'orgs', count(distinct nullif(org, ''))) x
      from sx where kind = 'page' and item <> '' group by item) q), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(x order by (x ->> 'views')::int desc) from (
      select jsonb_build_object('page', page, 'views', count(*), 'people', count(distinct user_id), 'orgs', count(distinct nullif(org, ''))) x
      from sx where kind = 'page' and item = '' group by page order by count(*) desc limit 40) q), '[]'::jsonb),
    'features', coalesce((select jsonb_object_agg(kind, jsonb_build_object('n', n, 'people', p, 'orgs', o)) from (
      select kind, count(*) n, count(distinct user_id) p, count(distinct nullif(org, '')) o from sx
      where kind in ('chart_csv', 'chart_copy', 'chart_ai', 'chart_pop', 'chart_explain', 'report_pdf', 'builder_export', 'builder_add', 'help_video', 'search') group by kind) q), '{}'::jsonb),
    'help_videos', coalesce((select jsonb_agg(jsonb_build_object('video', item, 'lang', lang, 'plays', n) order by n desc) from (
      select item, lang, count(*) n from ev where kind in ('help_video', 'welcome_demo') group by item, lang) q), '[]'::jsonb),
    'language', coalesce((select jsonb_object_agg(lang, n) from (select lang, count(distinct user_id) n from sx group by lang) q), '{}'::jsonb),
    'welcome', coalesce((select jsonb_object_agg(lang, v) from (
      select lang, jsonb_build_object(
        'visits', count(*) filter (where kind = 'welcome_view'),
        'visitors', count(distinct sid) filter (where kind = 'welcome_view' and sid <> ''),
        'plays', count(distinct sid) filter (where kind = 'welcome_play'),
        'finished', count(distinct sid) filter (where kind = 'welcome_done'),
        'demo_plays', count(*) filter (where kind = 'welcome_demo'),
        'sign_in_clicks', count(distinct sid) filter (where kind = 'welcome_cta')) v
      from ev where kind like 'welcome\_%' group by lang) q), '{}'::jsonb),
    'landing_views', (select count(*) from ev where kind = 'landing_view'),
    'ask', jsonb_build_object(
      'questions', (select count(*) from ai),
      'people', (select count(distinct user_id) from ai),
      'orgs', (select count(distinct nullif(org, '')) from ai),
      'failed', (select count(*) from ai where not ok)),
    'access', jsonb_build_object(
      'by_result', coalesce((select jsonb_object_agg(result, n) from (select result, count(*) n from reg group by result) q), '{}'::jsonb),
      'refused_orgs', coalesce((select jsonb_agg(jsonb_build_object('org', org, 'result', result, 'n', n) order by n desc, org) from (
        select coalesce(nullif(organization, ''), '(No organization found)') org, result, count(*) n from reg where result like 'denied%' group by 1, 2 order by count(*) desc limit 100) q), '[]'::jsonb)),
    'sales', jsonb_build_object(
      'by_kind', coalesce((select jsonb_object_agg(kind, jsonb_build_object('n', n, 'cents', c)) from (
        select kind, count(*) n, coalesce(sum(amount_cents), 0) c from ent where coalesce(amount_cents, 0) > 0 group by kind) q), '{}'::jsonb),
      'granted_free', (select count(*) from ent where coalesce(amount_cents, 0) = 0),
      'by_report', coalesce((select jsonb_agg(jsonb_build_object('report', report_key, 'n', n, 'cents', c) order by n desc) from (
        select report_key, count(*) n, coalesce(sum(amount_cents), 0) c from ent where kind = 'report' and coalesce(amount_cents, 0) > 0 group by report_key) q), '[]'::jsonb)),
    'sponsors', coalesce((select jsonb_agg(jsonb_build_object('sponsor', sponsor_name, 'clicks', n, 'fr', f, 'signed_in', s) order by n desc, sponsor_name) from (
      select sponsor_name, count(*) n, count(*) filter (where lang = 'fr') f, count(*) filter (where signed_in) s from clicks group by sponsor_name) q), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.hub_usage_report(date, date, boolean) from public, anon;
grant execute on function public.hub_usage_report(date, date, boolean) to authenticated;
