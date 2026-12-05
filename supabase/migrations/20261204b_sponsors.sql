-- Our Sponsors: logos managed by admins in the hub, shown to everyone (signed in or not), with click counts.
create table if not exists public.hub_sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  url text not null check (url ~* '^https://[^\s]+$' and char_length(url) <= 500),
  alt text not null check (char_length(alt) between 1 and 200),
  alt_fr text not null default '' check (char_length(alt_fr) <= 200),
  logo_path text not null,
  sort int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.hub_sponsors enable row level security;
drop policy if exists "Everyone sees active sponsors" on public.hub_sponsors;
create policy "Everyone sees active sponsors" on public.hub_sponsors for select to anon, authenticated using (active);
drop policy if exists "Admins see every sponsor" on public.hub_sponsors;
create policy "Admins see every sponsor" on public.hub_sponsors for select to authenticated using ((select private.is_admin()));
drop policy if exists "Admins add sponsors" on public.hub_sponsors;
create policy "Admins add sponsors" on public.hub_sponsors for insert to authenticated with check ((select private.is_admin()));
drop policy if exists "Admins change sponsors" on public.hub_sponsors;
create policy "Admins change sponsors" on public.hub_sponsors for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
drop policy if exists "Admins remove sponsors" on public.hub_sponsors;
create policy "Admins remove sponsors" on public.hub_sponsors for delete to authenticated using ((select private.is_admin()));
revoke all on public.hub_sponsors from anon, authenticated, public;
grant select on public.hub_sponsors to anon, authenticated;
grant insert, update, delete on public.hub_sponsors to authenticated;

-- One row per click. The sponsor's name is kept on the row so totals survive a sponsor being removed.
create table if not exists public.hub_sponsor_clicks (
  id bigint generated always as identity primary key,
  sponsor_id uuid references public.hub_sponsors (id) on delete set null,
  sponsor_name text not null,
  lang text not null default 'en',
  signed_in boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists hub_sponsor_clicks_sponsor on public.hub_sponsor_clicks (sponsor_id, at desc);
create index if not exists hub_sponsor_clicks_at on public.hub_sponsor_clicks (at desc);
alter table public.hub_sponsor_clicks enable row level security;   -- no policies: reached only through the functions below
revoke all on public.hub_sponsor_clicks from anon, authenticated, public;

-- Called by the page when someone follows a sponsor's logo. Anyone may call it; it only ever adds one row for a sponsor that is showing.
create or replace function public.hub_sponsor_click(sponsor uuid, lang text default 'en')
 returns void language plpgsql security definer set search_path = '' as $$
declare n text;
begin
  select s.name into n from public.hub_sponsors s where s.id = sponsor and s.active;
  if n is null then return; end if;
  insert into public.hub_sponsor_clicks (sponsor_id, sponsor_name, lang, signed_in)
  values (sponsor, n, case when lang = 'fr' then 'fr' else 'en' end, coalesce(private.jwt_email(), '') <> '');
end $$;
revoke all on function public.hub_sponsor_click(uuid, text) from public;
grant execute on function public.hub_sponsor_click(uuid, text) to anon, authenticated;

-- Click counts for admins: every sponsor (and any removed sponsor that still has clicks), plus the overall totals.
create or replace function public.hub_sponsor_stats()
 returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Not allowed'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.hub_sponsor_clicks),
    'last30', (select count(*) from public.hub_sponsor_clicks where at > now() - interval '30 days'),
    'last7', (select count(*) from public.hub_sponsor_clicks where at > now() - interval '7 days'),
    'by', coalesce((select jsonb_object_agg(k, v) from (
      select c.sponsor_id::text k, jsonb_build_object('total', count(*), 'last30', count(*) filter (where c.at > now() - interval '30 days'), 'last', max(c.at)) v
      from public.hub_sponsor_clicks c where c.sponsor_id is not null group by c.sponsor_id) x), '{}'::jsonb),
    'removed', coalesce((select jsonb_agg(jsonb_build_object('name', sponsor_name, 'total', n) order by n desc) from (
      select sponsor_name, count(*) n from public.hub_sponsor_clicks where sponsor_id is null group by sponsor_name) y), '[]'::jsonb));
end $$;
revoke all on function public.hub_sponsor_stats() from public, anon;
grant execute on function public.hub_sponsor_stats() to authenticated;

-- Logo files: a public bucket (logos show to people who are not signed in), written only by admins. Images only, 500 KB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hub-sponsors', 'hub-sponsors', true, 512000, array['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "Admins upload sponsor logos" on storage.objects;
create policy "Admins upload sponsor logos" on storage.objects for insert to authenticated with check (bucket_id = 'hub-sponsors' and (select private.is_admin()));
drop policy if exists "Admins replace sponsor logos" on storage.objects;
create policy "Admins replace sponsor logos" on storage.objects for update to authenticated using (bucket_id = 'hub-sponsors' and (select private.is_admin()));
drop policy if exists "Admins delete sponsor logos" on storage.objects;
create policy "Admins delete sponsor logos" on storage.objects for delete to authenticated using (bucket_id = 'hub-sponsors' and (select private.is_admin()));
