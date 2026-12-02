-- Report languages: each report is in English or French, and can be linked to its version in the other language.
-- Applied to the live project as migration hub_report_languages (the full text is in the project's migration history):
--   hub_reports.lang ('en' | 'fr', default 'en') and hub_reports.pair_id (the linked report in the other language)
--   public.hub_link_reports(a, b): admin-only; links a and b both ways, or unlinks a when b is null
--   private.entitled(key): buying one language version also opens the linked version
--   public.hub_catalog(): also returns lang and pair (the linked version's key, when published)
--   public.hub_access(): a buyer's reports and end dates include the linked version
alter table public.hub_reports add column if not exists lang text not null default 'en';
do $$ begin
  alter table public.hub_reports add constraint hub_reports_lang_check check (lang in ('en', 'fr'));
exception when duplicate_object then null; end $$;
alter table public.hub_reports add column if not exists pair_id uuid references public.hub_reports (id) on delete set null;
create index if not exists hub_reports_pair on public.hub_reports (pair_id);

create or replace function public.hub_link_reports(a uuid, b uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare la text; lb text;
begin
  if not private.is_admin() then raise exception 'Not allowed'; end if;
  update public.hub_reports set pair_id = null where id = a or pair_id = a;
  if b is not null then
    if a = b then raise exception 'A report cannot be linked to itself'; end if;
    select lang into la from public.hub_reports where id = a;
    select lang into lb from public.hub_reports where id = b;
    if la is null or lb is null then raise exception 'Report not found'; end if;
    if la = lb then raise exception 'Both reports are in the same language'; end if;
    update public.hub_reports set pair_id = null where id = b or pair_id = b;
    update public.hub_reports set pair_id = b where id = a;
    update public.hub_reports set pair_id = a where id = b;
  end if;
end $$;
revoke all on function public.hub_link_reports(uuid, uuid) from public, anon;
grant execute on function public.hub_link_reports(uuid, uuid) to authenticated;

create or replace function private.entitled(key text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.has_outlook_access() or private.has_subscription() or exists (
    select 1 from public.hub_entitlements e
    where e.email = private.jwt_email() and e.kind = 'report' and e.status = 'active'
      and (e.current_period_end is null or e.current_period_end > now())
      and (e.report_key = key or exists (
        select 1 from public.hub_reports r join public.hub_reports p on p.id = r.pair_id
        where 'r:' || r.slug = e.report_key and 'r:' || p.slug = key)));
$$;

drop function if exists public.hub_catalog();
create function public.hub_catalog()
returns table(key text, title text, series text, published_on date, summary text, key_findings jsonb, charts integer, sections integer, has_pdf boolean, source_url text, lang text, pair text)
language sql stable security definer set search_path = '' as $$
  select 'r:' || r.slug, r.title, r.series, r.published_on, r.summary, to_jsonb(r.key_findings),
    (select count(*)::int from public.hub_figures f where f.report_id = r.id and not f.hidden),
    coalesce(jsonb_array_length(r.sections), 0), coalesce(r.file_path, '') <> '', coalesce(r.source_url, ''),
    r.lang, (select 'r:' || p.slug from public.hub_reports p where p.id = r.pair_id and p.status = 'published')
  from public.hub_reports r where r.status = 'published'
  order by r.published_on desc nulls last;
$$;
grant execute on function public.hub_catalog() to anon, authenticated, service_role;
-- hub_access() was replaced in the same migration: see the project's migration history for its full text.
