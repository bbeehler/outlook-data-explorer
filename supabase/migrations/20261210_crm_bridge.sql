-- Insightly -> HubSpot bridge (language, IEN category, provinces, opt-outs). Service role only; see functions/crm-bridge.
create table if not exists public.crm_bridge_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null default '',
  ok boolean,
  note text not null default '',
  data jsonb
);
alter table public.crm_bridge_log enable row level security;
revoke all on public.crm_bridge_log from anon, authenticated, public;

create table if not exists public.crm_bridge_contacts (
  email text primary key,
  insightly_contact_id bigint,
  full_name text not null default '',
  org_id bigint,
  org_name text not null default '',
  last_membership_year int,
  industry_category text not null default '',
  billing_province text not null default '',
  org_address_province text not null default '',
  contact_province text not null default '',
  language text not null default '',
  do_not_email boolean not null default false,
  opted_out boolean not null default false,
  synced_at timestamptz not null default now(),
  pushed_hash text not null default '',
  pushed_at timestamptz
);
alter table public.crm_bridge_contacts enable row level security;
revoke all on public.crm_bridge_contacts from anon, authenticated, public;

-- Saves push progress in one call per batch (used by crm-bridge).
create or replace function public.crm_bridge_mark_pushed(rows jsonb, at timestamptz)
 returns void language sql security definer set search_path = '' as $$
  update public.crm_bridge_contacts c set pushed_hash = r.hash, pushed_at = at
  from jsonb_to_recordset(rows) as r(email text, hash text) where c.email = r.email;
$$;
revoke all on function public.crm_bridge_mark_pushed(jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.crm_bridge_mark_pushed(jsonb, timestamptz) to service_role;

-- Nightly (UTC): snapshot 07:27, push 07:37, second push 07:57 to finish anything the first one left.
-- select cron.schedule('crm-bridge-snapshot-nightly', '27 7 * * *', ...);
-- select cron.schedule('crm-bridge-push-nightly', '37 7 * * *', ...);
-- select cron.schedule('crm-bridge-push-finish-nightly', '57 7 * * *', ...);
