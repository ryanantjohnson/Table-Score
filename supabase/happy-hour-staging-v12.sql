-- ISOLATED TableRec-Staging only. NOT a production migration.
begin;
create table public.happy_hour_offers (
 id text primary key,
 name text not null,
 address text not null,
 latitude double precision not null check (latitude between -90 and 90),
 longitude double precision not null check (longitude between -180 and 180),
 timezone text not null,
 schedule jsonb not null check (jsonb_typeof(schedule)='array' and jsonb_array_length(schedule)>0),
 offer text not null check (length(trim(offer))>0),
 source_url text not null check (source_url like 'https://%'),
 venue_url text check (venue_url like 'https://%'),
 phone text,
 source_scope text not null check (source_scope in ('brand_published','location_published')),
 review_note text not null,
 coordinate_source text not null,
 checked_on date not null,
 expires_on date not null check (expires_on>=checked_on and expires_on<=checked_on+30),
 closed_dates date[] not null default '{}',
 active boolean not null default false,
 check (latitude<>0 or longitude<>0)
);
create index happy_hour_active_geo_idx on public.happy_hour_offers(latitude,longitude) where active;
create index happy_hour_recheck_idx on public.happy_hour_offers(expires_on) where active;
alter table public.happy_hour_offers enable row level security;
revoke all on public.happy_hour_offers from public, anon, authenticated;
grant select, insert, update, delete on public.happy_hour_offers to service_role;

-- Tester-only grants while store billing and First Round are not yet staged.
create table public.pro_access_grants (
 user_id uuid not null references auth.users(id) on delete cascade,
 source text not null check (source='tester'),
 expires_at timestamptz not null,
 primary key(user_id,source)
);
alter table public.pro_access_grants enable row level security;
revoke all on public.pro_access_grants from public, anon, authenticated;
grant select, insert, update, delete on public.pro_access_grants to service_role;
create function public.has_tablerec_pro() returns boolean
language sql stable security definer set search_path = ''
as $$
 select (select auth.uid()) is not null
 and coalesce((select auth.jwt())->>'is_anonymous','false') <> 'true'
 and exists (select 1 from public.pro_access_grants g where g.user_id=(select auth.uid()) and g.source='tester' and g.expires_at>now());
$$;
revoke all on function public.has_tablerec_pro() from public, anon, authenticated;
grant execute on function public.has_tablerec_pro() to authenticated;
create function public.nearby_happy_hours(p_lat double precision, p_lng double precision, p_miles double precision)
returns table(offer jsonb,distance_miles double precision)
language plpgsql stable security definer set search_path = ''
as $$
begin
 if not public.has_tablerec_pro() then raise exception 'Pro access required' using errcode='42501'; end if;
 if p_lat is null or p_lng is null or p_miles is null
   or not (p_lat between -90 and 90 and p_lng between -180 and 180 and p_miles between 1 and 100)
   or (p_lat=0 and p_lng=0) then raise exception 'Invalid search area' using errcode='22023'; end if;
 return query
 select to_jsonb(h), d.miles
 from public.happy_hour_offers h
 cross join lateral (select 3958.8*2*asin(sqrt(least(1.0,greatest(0.0,
  sin(radians(h.latitude-p_lat)/2)^2+cos(radians(p_lat))*cos(radians(h.latitude))*sin(radians(h.longitude-p_lng)/2)^2)))) as miles) d
 where h.active and h.checked_on<=(now() at time zone h.timezone)::date
 and h.expires_on>=(now() at time zone h.timezone)::date
 and h.latitude between p_lat-p_miles/69.0-0.02 and p_lat+p_miles/69.0+0.02
 and d.miles<=p_miles
 order by d.miles,h.id limit 100;
end;
$$;
revoke all on function public.nearby_happy_hours(double precision,double precision,double precision) from public, anon, authenticated;
grant execute on function public.nearby_happy_hours(double precision,double precision,double precision) to authenticated;
commit;
