-- Bounded automatic recovery of exact Google Place IDs. No rating writes.
-- The 28-day refresh interval reduces recurring calls while staying below 30 days.
alter table public.tr_restaurant_location_cache drop constraint tr_restaurant_location_cache_expires_at_check;
alter table public.tr_restaurant_location_cache add constraint tr_restaurant_location_cache_expires_at_check check(expires_at<=now()+interval '29 days');
create table private.tr_location_repair_tickets (
  token_hash text primary key, expires_at timestamptz not null,
  max_count integer not null check(max_count between 1 and 19),
  refresh_expiring boolean not null
);
create table private.tr_location_repair_attempts (
  place_id text primary key, attempted_at timestamptz not null
);
alter table private.tr_location_repair_tickets enable row level security;
alter table private.tr_location_repair_attempts enable row level security;
revoke all on private.tr_location_repair_tickets,private.tr_location_repair_attempts from public,anon,authenticated,service_role;

create or replace function private.tr_location_repair_candidates(p_refresh boolean)
returns table(place_id text, rating_count bigint) language sql stable security definer set search_path='' as $$
select r.google_place_id, (select count(*) from private.ratings rt where rt.restaurant_id=r.id)
from public.restaurants r
where nullif(btrim(r.google_place_id),'') is not null
  and (not private.tr_valid_restaurant_coordinates(r.latitude,r.longitude)
       or (p_refresh and r.tr_location_cache_place_id=r.google_place_id and r.tr_location_cache_expires_at<=now()+interval '1 day'))
  and not exists(select 1 from private.tr_location_repair_attempts a where a.place_id=r.google_place_id and a.attempted_at>now()-interval '24 hours')
order by 2 desc, r.google_place_id
$$;
revoke all on function private.tr_location_repair_candidates(boolean) from public,anon,authenticated,service_role;

create or replace function public.claim_tr_location_repair_batch(p_ticket text)
returns table(place_id text) language plpgsql security definer set search_path='' as $$
declare max_n integer; refresh boolean;
begin
  if p_ticket is null or length(p_ticket)<>72 then return; end if;
  perform pg_advisory_xact_lock(495018723);
  delete from private.tr_location_repair_tickets t
  where t.token_hash=encode(sha256(convert_to(p_ticket,'UTF8')),'hex') and t.expires_at>now()
  returning t.max_count,t.refresh_expiring into max_n,refresh;
  if max_n is null then return; end if;
  return query
  with candidates as (select c.place_id from private.tr_location_repair_candidates(refresh) c limit max_n),
  marked as (
    insert into private.tr_location_repair_attempts as a(place_id,attempted_at)
    select c.place_id,now() from candidates c
    on conflict on constraint tr_location_repair_attempts_pkey do update set attempted_at=excluded.attempted_at
    where a.attempted_at<=now()-interval '24 hours' returning a.place_id
  )
  select m.place_id from marked m;
end $$;
revoke all on function public.claim_tr_location_repair_batch(text) from public,anon,authenticated;
grant execute on function public.claim_tr_location_repair_batch(text) to service_role;

create or replace function private.tr_dispatch_location_repair(p_url text,p_max integer,p_refresh boolean)
returns bigint language plpgsql security definer set search_path='' as $$
declare ticket text; request_id bigint;
begin
  if p_url !~ '^https://[a-z0-9]+\.supabase\.co$' or p_max is null or p_max not between 1 and 19 then raise exception 'invalid repair dispatch'; end if;
  if coalesce((select attempts from public.tr_restaurant_location_usage where month_start=date_trunc('month',now() at time zone 'UTC')::date),0)>=100 then return null;end if;
  if not exists(select 1 from private.tr_location_repair_candidates(p_refresh)) then return null;end if;
  delete from private.tr_location_repair_tickets where expires_at<=now();
  ticket:=gen_random_uuid()::text||gen_random_uuid()::text;
  insert into private.tr_location_repair_tickets values(encode(sha256(convert_to(ticket,'UTF8')),'hex'),now()+interval '5 minutes',p_max,p_refresh);
  select net.http_post(url:=p_url||'/functions/v1/restaurant-location-maintenance',body:=jsonb_build_object('ticket',ticket),headers:='{"Content-Type":"application/json"}'::jsonb,timeout_milliseconds:=60000) into request_id;
  return request_id;
end $$;
revoke all on function private.tr_dispatch_location_repair(text,integer,boolean) from public,anon,authenticated,service_role;