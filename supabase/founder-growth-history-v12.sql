-- Founder-only historical account totals and automatic snapshots.
create table if not exists public.founder_growth_history (
  snapshot_day date primary key,
  captured_at timestamptz not null,
  accounts bigint not null check (accounts >= 0)
);
alter table public.founder_growth_history enable row level security;
revoke all on public.founder_growth_history from public, anon, authenticated;
grant select on public.founder_growth_history to authenticated;
create policy founder_growth_history_read on public.founder_growth_history
  for select to authenticated using (exists (
    select 1 from public.founder_control_access where user_id = (select auth.uid())
  ));
-- Preserve the verified November 30 local-time snapshot, not reconstructed daily values.
insert into public.founder_growth_history(snapshot_day,captured_at,accounts)
values ('2026-12-01','2026-12-01 04:23:49.907684+00',25)
on conflict (snapshot_day) do nothing;
insert into public.founder_growth_history(snapshot_day,captured_at,accounts)
select (captured_at at time zone 'UTC')::date,captured_at,accounts
from public.founder_growth_snapshot where id=true
on conflict (snapshot_day) do nothing;

with metrics as (
  select count(*) as accounts,
    count(*) filter (where created_at >= now()-interval '7 days') as new_7d,
    count(*) filter (where last_sign_in_at >= now()-interval '30 days') as signed_in_30d
  from auth.users
), updated as (
  insert into public.founder_growth_snapshot(id,accounts,new_7d,signed_in_30d,captured_at)
  select true,accounts,new_7d,signed_in_30d,now() from metrics
  on conflict (id) do update set accounts=excluded.accounts,new_7d=excluded.new_7d,
    signed_in_30d=excluded.signed_in_30d,captured_at=excluded.captured_at
  returning accounts,captured_at
)
insert into public.founder_growth_history(snapshot_day,captured_at,accounts)
select (captured_at at time zone 'UTC')::date,captured_at,accounts from updated
on conflict (snapshot_day) do update set captured_at=excluded.captured_at,accounts=excluded.accounts;
select cron.schedule('tablerec-founder-growth-hourly','5 * * * *',$growth$with metrics as (
  select count(*) as accounts,
    count(*) filter (where created_at >= now()-interval '7 days') as new_7d,
    count(*) filter (where last_sign_in_at >= now()-interval '30 days') as signed_in_30d
  from auth.users
), updated as (
  insert into public.founder_growth_snapshot(id,accounts,new_7d,signed_in_30d,captured_at)
  select true,accounts,new_7d,signed_in_30d,now() from metrics
  on conflict (id) do update set accounts=excluded.accounts,new_7d=excluded.new_7d,
    signed_in_30d=excluded.signed_in_30d,captured_at=excluded.captured_at
  returning accounts,captured_at
)
insert into public.founder_growth_history(snapshot_day,captured_at,accounts)
select (captured_at at time zone 'UTC')::date,captured_at,accounts from updated
on conflict (snapshot_day) do update set captured_at=excluded.captured_at,accounts=excluded.accounts;$growth$);
