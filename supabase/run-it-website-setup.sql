-- Release 1.1 / staging first. No provider credentials, calls, or enablement here.
-- The owner spending-control work must allocate this cap from the approved $150
-- total monthly target. It is deliberately zero and disabled until then.
create table if not exists private.run_it_website_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  monthly_max_calls integer not null default 0 check(monthly_max_calls between 0 and 1000000)
);
insert into private.run_it_website_control(singleton) values(true) on conflict do nothing;
create table if not exists private.run_it_website_monthly_budget (
  bucket date primary key,
  calls integer not null check(calls >= 0)
);
alter table private.run_it_website_control enable row level security;
alter table private.run_it_website_monthly_budget enable row level security;
revoke all on private.run_it_website_control, private.run_it_website_monthly_budget from public, anon, authenticated;
create or replace function public.reserve_run_it_website_lookup(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  enabled_now boolean;
  cap int;
  month_start date := date_trunc('month', now() at time zone 'UTC')::date;
  used int;
  rate_allowed boolean;
begin
  if p_user_id is null then return false; end if;
  -- Serialize reservations and owner changes, including concurrent edge invocations.
  select c.enabled,c.monthly_max_calls into enabled_now,cap
    from private.run_it_website_control c where c.singleton for update;
  if not coalesce(enabled_now,false) or coalesce(cap,0)<=0 then return false; end if;
  select b.calls into used from private.run_it_website_monthly_budget b where b.bucket=month_start;
  if coalesce(used,0)>=cap then return false; end if;
  select r.allowed into rate_allowed from public.consume_edge_rate_limit(
    'run-it-website',p_user_id::text,10,3600) as r;
  if not coalesce(rate_allowed,false) then return false; end if;
  -- Same project-wide Google call reservation used by signed/guest search.
  -- If that protection is absent or unavailable, the RPC errors and the endpoint fails closed.
  if not coalesce(public.reserve_restaurant_google_search(1),false) then return false; end if;
  insert into private.run_it_website_monthly_budget as b(bucket,calls) values(month_start,1)
    on conflict(bucket) do update set calls=b.calls+1;
  return true;
end;
$$;
revoke all on function public.reserve_run_it_website_lookup(uuid) from public, anon, authenticated;
grant execute on function public.reserve_run_it_website_lookup(uuid) to service_role;
