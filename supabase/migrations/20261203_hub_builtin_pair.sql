-- A French uploaded report can be the French version of the built-in (English) Outlook Study 2025.
-- pair_builtin holds the built-in report's key ('outlook'). Access bought for either version covers both.

alter table public.hub_reports add column if not exists pair_builtin text check (pair_builtin in ('outlook'));
create unique index if not exists hub_reports_pair_builtin_one on public.hub_reports (pair_builtin) where pair_builtin is not null;

create or replace function public.hub_link_reports(a uuid, b uuid default null::uuid)
 returns void language plpgsql security definer set search_path to ''
as $function$
declare la text; lb text;
begin
  if not private.is_admin() then raise exception 'Not allowed'; end if;
  update public.hub_reports set pair_id = null where id = a or pair_id = a;
  update public.hub_reports set pair_builtin = null where id = a;
  if b is not null then
    if a = b then raise exception 'A report cannot be linked to itself'; end if;
    select lang into la from public.hub_reports where id = a;
    select lang into lb from public.hub_reports where id = b;
    if la is null or lb is null then raise exception 'Report not found'; end if;
    if la = lb then raise exception 'Both reports are in the same language'; end if;
    update public.hub_reports set pair_id = null where id = b or pair_id = b;
    update public.hub_reports set pair_builtin = null where id = b;
    update public.hub_reports set pair_id = b where id = a;
    update public.hub_reports set pair_id = a where id = b;
  end if;
end $function$;

create or replace function public.hub_link_builtin(a uuid, key text default 'outlook')
 returns void language plpgsql security definer set search_path to ''
as $function$
declare la text;
begin
  if not private.is_admin() then raise exception 'Not allowed'; end if;
  if key <> 'outlook' then raise exception 'Unknown built-in report'; end if;
  select lang into la from public.hub_reports where id = a;
  if la is null then raise exception 'Report not found'; end if;
  if la <> 'fr' then raise exception 'The built-in Outlook Study is in English, so only a French report can be linked to it'; end if;
  update public.hub_reports set pair_id = null where id = a or pair_id = a;
  update public.hub_reports set pair_builtin = null where pair_builtin = key;
  update public.hub_reports set pair_builtin = key where id = a;
end $function$;

revoke all on function public.hub_link_builtin(uuid, text) from public, anon;
grant execute on function public.hub_link_builtin(uuid, text) to authenticated;

create or replace function private.entitled(key text)
 returns boolean language sql stable security definer set search_path to ''
as $function$
  select private.has_outlook_access() or private.has_subscription() or exists (
    select 1 from public.hub_entitlements e
    where e.email = private.jwt_email() and e.kind = 'report' and e.status = 'active'
      and (e.current_period_end is null or e.current_period_end > now())
      and (e.report_key = key
        or exists (
          select 1 from public.hub_reports r join public.hub_reports p on p.id = r.pair_id
          where 'r:' || r.slug = e.report_key and 'r:' || p.slug = key)
        or exists (
          select 1 from public.hub_reports b where b.pair_builtin is not null
            and ((e.report_key = b.pair_builtin and 'r:' || b.slug = key)
              or ('r:' || b.slug = e.report_key and b.pair_builtin = key)))));
$function$;

create or replace function public.hub_access()
 returns jsonb language sql stable security definer set search_path to ''
as $function$
  with mine as (
    select e.report_key k, e.current_period_end u from public.hub_entitlements e
    where e.email = private.jwt_email() and e.kind = 'report' and e.status = 'active'
      and (e.current_period_end is null or e.current_period_end > now())
  ), keys as (
    select k, u from mine
    union all
    select 'r:' || p.slug, m.u from mine m join public.hub_reports r on 'r:' || r.slug = m.k join public.hub_reports p on p.id = r.pair_id
    union all
    select 'r:' || b.slug, m.u from mine m join public.hub_reports b on b.pair_builtin = m.k
    union all
    select b.pair_builtin, m.u from mine m join public.hub_reports b on 'r:' || b.slug = m.k where b.pair_builtin is not null
  )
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
    'reports', coalesce((select jsonb_agg(distinct k) from keys), '[]'::jsonb),
    'until', coalesce((select jsonb_object_agg(k, u) from (select k, max(u) u from keys where u is not null group by k) x), '{}'::jsonb),
    'receipts', exists (select 1 from public.hub_entitlements e where e.email = private.jwt_email() and e.stripe_customer is not null));
$function$;

create or replace function public.hub_catalog()
 returns table(key text, title text, series text, published_on date, summary text, key_findings jsonb, charts integer, sections integer, has_pdf boolean, source_url text, lang text, pair text)
 language sql stable security definer set search_path to ''
as $function$
  select 'r:' || r.slug, r.title, r.series, r.published_on, r.summary, to_jsonb(r.key_findings),
    (select count(*)::int from public.hub_figures f where f.report_id = r.id and not f.hidden),
    coalesce(jsonb_array_length(r.sections), 0), coalesce(r.file_path, '') <> '', coalesce(r.source_url, ''),
    r.lang, coalesce((select 'r:' || p.slug from public.hub_reports p where p.id = r.pair_id and p.status = 'published'), r.pair_builtin)
  from public.hub_reports r where r.status = 'published'
  order by r.published_on desc nulls last;
$function$;
