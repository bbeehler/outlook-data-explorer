-- Used vehicle prices from the Clutch Used Car Pricing Report (Clutch Technologies Inc., used with permission).
-- The clutch-watch edge function checks Clutch's report page every day. A month it has not seen, or a month whose
-- figures Clutch has revised, is saved as a draft. An admin reviews the draft in the hub and publishes it; members
-- only ever see published figures.

create table if not exists public.hub_clutch (
  month        date primary key,               -- first day of the month the report covers
  data         jsonb,                          -- published figures (what members see); null until first publish
  published_at timestamptz,
  published_by text,
  draft        jsonb,                          -- figures waiting for review; null when nothing is waiting
  draft_hash   text,
  draft_at     timestamptz,
  warnings     text[] not null default '{}',   -- parts of the page the parser could not read, for the reviewer
  source_url   text not null,
  updated_at   timestamptz not null default now()
);
alter table public.hub_clutch enable row level security;

-- Members (and buyers with current access) read published months; drafts are not in this grant at all.
revoke all on public.hub_clutch from anon, authenticated;
grant select (month, data, published_at, source_url) on public.hub_clutch to authenticated;
drop policy if exists "Readers see published Clutch months" on public.hub_clutch;
create policy "Readers see published Clutch months" on public.hub_clutch for select to authenticated
  using (data is not null and ((select private.has_any_access()) or (select private.is_admin())));

create table if not exists public.hub_clutch_log (
  id      bigint generated always as identity primary key,
  ran_at  timestamptz not null default now(),
  ok      boolean not null,
  mode    text not null default 'check',
  month   date,
  msg     text
);
alter table public.hub_clutch_log enable row level security;   -- no policies: service role and the admin function below only
revoke all on public.hub_clutch_log from anon, authenticated;

-- Admin: everything, drafts included, plus the recent run log
create or replace function public.hub_clutch_admin() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'months', coalesce((select jsonb_agg(jsonb_build_object('month', c.month, 'data', c.data, 'published_at', c.published_at, 'published_by', c.published_by,
      'draft', c.draft, 'draft_at', c.draft_at, 'warnings', c.warnings, 'source_url', c.source_url) order by c.month desc) from public.hub_clutch c), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('ran_at', l.ran_at, 'ok', l.ok, 'mode', l.mode, 'month', l.month, 'msg', l.msg) order by l.ran_at desc)
      from (select * from public.hub_clutch_log order by ran_at desc limit 15) l), '[]'::jsonb));
end $$;

-- Admin: publish the draft of a month (replaces what members see) or throw it away
create or replace function public.hub_clutch_review(m date, act text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Admins only'; end if;
  if act = 'publish' then
    update public.hub_clutch set data = draft, published_at = now(), published_by = private.jwt_email(), draft = null, draft_at = null, updated_at = now()
      where month = m and draft is not null;
    if not found then raise exception 'No draft for that month'; end if;
  elsif act = 'discard' then
    update public.hub_clutch set draft = null, draft_at = null, updated_at = now() where month = m;
  elsif act = 'unpublish' then
    update public.hub_clutch set data = null, published_at = null, updated_at = now() where month = m;
  else raise exception 'Unknown action';
  end if;
end $$;

revoke all on function public.hub_clutch_admin(), public.hub_clutch_review(date, text) from public, anon;
grant execute on function public.hub_clutch_admin(), public.hub_clutch_review(date, text) to authenticated;

-- Daily check at 10:43 UTC (5:43 a.m. Eastern). The function does nothing when the page has not changed.
-- select cron.schedule('clutch-watch-daily', '43 10 * * *', $$select net.http_post(url := 'https://bbrdihxafpgexnfvkshl.supabase.co/functions/v1/clutch-watch', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb);$$);
