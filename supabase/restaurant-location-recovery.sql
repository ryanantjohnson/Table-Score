-- A bounded, temporary cache for map recovery only. Never modifies restaurant/rating rows.
begin;
create table if not exists public.tr_restaurant_location_cache (
  place_id text primary key,
  latitude double precision not null check(latitude between -90 and 90),
  longitude double precision not null check(longitude between -180 and 180),
  expires_at timestamptz not null check(expires_at <= now() + interval '7 days'),
  check(latitude<>0 or longitude<>0)
);
create table if not exists public.tr_restaurant_location_usage (
  month_start date primary key,
  attempts integer not null check(attempts between 0 and 100)
);
alter table public.tr_restaurant_location_cache enable row level security;
alter table public.tr_restaurant_location_usage enable row level security;
revoke all on public.tr_restaurant_location_cache, public.tr_restaurant_location_usage from public,anon,authenticated,service_role;
grant select,insert,update,delete on public.tr_restaurant_location_cache to service_role;
grant select,insert,update on public.tr_restaurant_location_usage to service_role;
create or replace function public.reserve_tr_restaurant_location_request()
returns boolean language plpgsql security invoker set search_path='' as $$
declare b date:=date_trunc('month',now() at time zone 'UTC')::date; n integer; decision text;
begin
  -- The existing owner-controlled Places gate takes precedence once installed.
  if to_regprocedure('public.reserve_tr_google_places_request(boolean)') is not null then
    execute 'select public.reserve_tr_google_places_request(false)' into decision;
    if decision is distinct from 'allowed' then return false; end if;
  end if;
  insert into public.tr_restaurant_location_usage as u(month_start,attempts)
  values(b,1) on conflict(month_start) do update set attempts=u.attempts+1
  where u.attempts<100 returning attempts into n;
  return n is not null;
end;
$$;
revoke all on function public.reserve_tr_restaurant_location_request() from public,anon,authenticated;
grant execute on function public.reserve_tr_restaurant_location_request() to service_role;
-- Expired provider coordinates are physically removed well within the permitted retention window.
select cron.schedule('tr-restaurant-location-cache-cleanup','17 * * * *',
  'delete from public.tr_restaurant_location_cache where expires_at <= now()');
commit;