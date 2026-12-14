begin;
create extension if not exists pg_cron;
create schema if not exists private;

-- The cache is populated by the deployed Google search service. Fail deployment
-- if the cache or the privacy-aware policies do not match the audited baseline.
do $$
begin
  if has_table_privilege('anon','public.edge_response_cache','INSERT,UPDATE,DELETE')
    or has_table_privilege('authenticated','public.edge_response_cache','INSERT,UPDATE,DELETE')
    or has_function_privilege('anon','public.set_edge_cache(text,jsonb,integer)','EXECUTE')
    or has_function_privilege('authenticated','public.set_edge_cache(text,jsonb,integer)','EXECUTE') then
    raise exception 'Restaurant search cache is not server-write-only';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and (tablename,policyname) in
    (('ratings','tr_ratings_safety'),('rating_comments','tr_comments_safety'),('rating_photos','tr_photos_safety'))
    and cmd='SELECT' and permissive='RESTRICTIVE')<>3 then
    raise exception 'Install and verify the restrictive privacy-aware read policies before this hotfix';
  end if;
  if (select count(*) from pg_policies where schemaname='public' and ((tablename,policyname) in
    (('ratings','Ratings are viewable by everyone'),('rating_comments','Anyone can view rating comments'),
     ('rating_photos','Anyone can view rating photos')))
    and cmd='SELECT' and permissive='PERMISSIVE' and roles @> array['public']::name[])<>3 then
    raise exception 'The baseline permissive public read policies are missing';
  end if;
end $$;

create table private.guest_restaurant_evidence (
  place_id text primary key,
  latitude double precision,
  longitude double precision,
  expires_at timestamptz not null
);
alter table private.guest_restaurant_evidence enable row level security;
revoke all on private.guest_restaurant_evidence from public,anon,authenticated,service_role;

-- An approved reviewer maps the exact venue to a name from a source that
-- permits retention and display. The Google evidence remains ID/pin-only.
create table private.restaurant_independent_identity (
  place_id text primary key check(place_id ~ '^[A-Za-z0-9_-]{1,255}$'),
  name text not null check(length(btrim(name)) between 1 and 250 and lower(btrim(name))<>'restaurant on tablerec'),
  source_url text not null check(source_url ~ '^https://[^[:space:]]+$'),
  retention_basis text not null check(length(btrim(retention_basis))>0),
  reviewed_at timestamptz not null default now()
);
alter table private.restaurant_independent_identity enable row level security;
revoke all on private.restaurant_independent_identity from public,anon,authenticated,service_role;

create table private.restaurant_google_search_budget (
  scope text not null, bucket timestamptz not null, calls integer not null,
  primary key(scope,bucket)
);
revoke all on private.restaurant_google_search_budget from public,anon,authenticated,service_role;
create function public.reserve_restaurant_google_search(p_units integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_units is null or p_units not between 1 and 5 then return false; end if;
  insert into private.restaurant_google_search_budget as b values('day',date_trunc('day',now(),'UTC'),p_units)
  on conflict(scope,bucket) do update set calls=b.calls+excluded.calls where b.calls+excluded.calls<=2000;
  if not found then return false; end if;
  insert into private.restaurant_google_search_budget as b values('minute',date_trunc('minute',now()),p_units)
  on conflict(scope,bucket) do update set calls=b.calls+excluded.calls where b.calls+excluded.calls<=60;
  return found;
end $$;
revoke all on function public.reserve_restaurant_google_search(integer) from public,anon,authenticated;
grant execute on function public.reserve_restaurant_google_search(integer) to service_role;

-- Both search endpoints only submit food places already validated by Google.
-- Project the input onto the licensed fields. Never retain names or addresses.
create function public.record_google_food_place_evidence(p_places jsonb)
returns void language sql security definer set search_path='' as $$
  insert into private.guest_restaurant_evidence as e(place_id,latitude,longitude,expires_at)
  select distinct on (p.place_id) p.place_id,
    case when p.latitude between -90 and 90 and p.longitude between -180 and 180
      and (p.latitude<>0 or p.longitude<>0) then p.latitude end,
    case when p.latitude between -90 and 90 and p.longitude between -180 and 180
      and (p.latitude<>0 or p.longitude<>0) then p.longitude end,
    now()+interval '5 minutes'
  from jsonb_to_recordset(case when jsonb_typeof(p_places)='array' then
    case when jsonb_array_length(p_places)<=100 then p_places else '[]'::jsonb end
    else '[]'::jsonb end) p(place_id text,latitude double precision,longitude double precision)
  where p.place_id ~ '^[A-Za-z0-9_-]{1,255}$'
  order by p.place_id,p.latitude nulls last,p.longitude nulls last
  on conflict(place_id) do update set
    latitude=case when excluded.latitude is null and e.expires_at>now() then e.latitude else excluded.latitude end,
    longitude=case when excluded.longitude is null and e.expires_at>now() then e.longitude else excluded.longitude end,
    expires_at=case when excluded.latitude is null and e.latitude is not null and e.expires_at>now()
      then e.expires_at else excluded.expires_at end;
$$;
revoke all on function public.record_google_food_place_evidence(jsonb) from public,anon,authenticated;
grant execute on function public.record_google_food_place_evidence(jsonb) to service_role;

create table private.guest_restaurant_pins (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  expires_at timestamptz not null
);
create table private.guest_restaurant_create_budget (
  bucket timestamptz primary key,
  creates integer not null
);
revoke all on private.guest_restaurant_pins,private.guest_restaurant_create_budget from public,anon,authenticated,service_role;

create function private.guest_restaurant_cached_place(p_place text,p_require_pin boolean)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('latitude',e.latitude,'longitude',e.longitude)
  from private.guest_restaurant_evidence e
  where e.place_id=p_place and e.expires_at>now() and (not p_require_pin or e.latitude is not null);
$$;

-- Keep the released authenticated behavior and its dependency identity intact.
alter function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
  set schema private;
revoke execute on function private.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
  from public,anon,authenticated,service_role;

create function public.create_google_restaurant(
  p_name text,p_google_place_id text,p_address text default null,p_formatted_address text default null,
  p_city text default null,p_state_region text default null,p_postal_code text default null,
  p_latitude double precision default null,p_longitude double precision default null,
  p_google_primary_type text default null,p_google_primary_type_name text default null,p_google_maps_url text default null
) returns table(id uuid,name text)
language plpgsql security definer set search_path='' as $$
declare
  selected_place text:=btrim(p_google_place_id);
  trusted jsonb;
  display_name text;
  pin jsonb;
  rid uuid;
  bucket_start timestamptz:=date_trunc('hour',now());
begin
  if selected_place is null or selected_place !~ '^[A-Za-z0-9_-]{1,255}$' then
    raise exception 'Choose a restaurant from TableRec search results';
  end if;
  return query select r.id,r.name from public.restaurants r where r.google_place_id=selected_place;
  if found then return; end if;

  -- No provider I/O on this path. A guest can only resolve a recently returned
  -- Google food venue, using the search service's canonical values.
  trusted:=private.guest_restaurant_cached_place(selected_place,false);
  if trusted is null then
    raise exception 'This place is no longer in recent restaurant results. Search again and reopen it.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(selected_place,1415));
  return query select r.id,r.name from public.restaurants r where r.google_place_id=selected_place;
  if found then return; end if;

  select i.name into display_name from private.restaurant_independent_identity i where i.place_id=selected_place;
  if display_name is null then
    raise exception 'This restaurant does not have a verified TableRec name yet.';
  end if;
  if auth.uid() is null then
  insert into private.guest_restaurant_create_budget as b values(bucket_start,1)
  on conflict(bucket) do update set creates=b.creates+1 where b.creates<120;
  if not found then raise exception 'New restaurant pages are temporarily limited. Try again later.'; end if;
  end if;

  pin:=private.guest_restaurant_cached_place(selected_place,true);
  insert into public.restaurants as r(name,google_place_id,latitude,longitude,place_linked_at)
  values(display_name,selected_place,(pin->>'latitude')::double precision,(pin->>'longitude')::double precision,now())
  on conflict(google_place_id) do nothing returning r.id into rid;
  if rid is not null then
    insert into private.guest_restaurant_pins values(rid,case when pin is null then now() else now()+interval '29 days' end);
  end if;
  return query select r.id,r.name from public.restaurants r where r.google_place_id=selected_place;
end $$;
revoke all on function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
from public,anon,authenticated,service_role;
grant execute on function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
to anon,authenticated,service_role;

-- Refresh only guest-created pins on the normal authenticated rating path.
-- Run before the existing verifier. Its radius and logic stay untouched.
create function private.guest_restaurant_pin_before_rating()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  cached_pin jsonb;
  place_id text;
begin
  if tg_op='INSERT' and (new.visit_latitude is null or new.visit_longitude is null) then return new; end if;
  if not exists(select 1 from private.guest_restaurant_pins p
    where p.restaurant_id=new.restaurant_id and p.expires_at<=now()) then return new; end if;
  select r.google_place_id into place_id from public.restaurants r
    where r.id=new.restaurant_id for no key update;
  if not exists(select 1 from private.guest_restaurant_pins p
    where p.restaurant_id=new.restaurant_id and p.expires_at<=now()) then return new; end if;
  cached_pin:=private.guest_restaurant_cached_place(place_id,true);
  update public.restaurants set latitude=(cached_pin->>'latitude')::double precision,
    longitude=(cached_pin->>'longitude')::double precision where id=new.restaurant_id;
  if cached_pin is not null then
    update private.guest_restaurant_pins set expires_at=now()+interval '29 days'
    where restaurant_id=new.restaurant_id;
  end if;
  return new;
end $$;
create trigger guest_restaurant_pin_before_rating
before insert or update of restaurant_id,visit_latitude,visit_longitude,verified_visit on public.ratings
for each row execute function private.guest_restaurant_pin_before_rating();

create function private.guest_restaurant_expire_pins()
returns void language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
  for rid in select r.id from public.restaurants r join private.guest_restaurant_pins p on p.restaurant_id=r.id
    where p.expires_at<=now() and (r.latitude is not null or r.longitude is not null)
    for no key update of r skip locked
  loop
    update public.restaurants r set latitude=null,longitude=null where r.id=rid
      and exists(select 1 from private.guest_restaurant_pins p where p.restaurant_id=rid and p.expires_at<=now());
  end loop;
  delete from private.guest_restaurant_evidence where expires_at<=now();
  -- Retire old search-response payloads identified by the deployed writers'
  -- envelope, leaving unrelated cache formats and all restaurant/user rows.
  delete from public.edge_response_cache
  where expires_at<=now() and payload->>'mode' in ('nearby','search','autocomplete')
    and jsonb_typeof(payload->'restaurants')='array'
    and jsonb_typeof(payload->'areas')='array' and jsonb_typeof(payload->'searched_points')='number';
  delete from private.restaurant_google_search_budget where bucket<now()-interval '2 days';
  delete from private.guest_restaurant_create_budget where bucket<now()-interval '2 days';
end $$;
select cron.schedule('tablerec-guest-restaurant-pin-expiry','23 * * * *','select private.guest_restaurant_expire_pins()');
revoke all on function private.guest_restaurant_cached_place(text,boolean),
  private.guest_restaurant_pin_before_rating(),private.guest_restaurant_expire_pins() from public,anon,authenticated,service_role;

-- Keep the baseline permissive SELECT policies. The production safety
-- policies are restrictive and require a permissive policy to admit any rows.
alter policy "Anyone can view rating digs" on public.rating_digs using (
  exists(select 1 from public.ratings r where r.id=rating_digs.rating_id)
);
notify pgrst,'reload schema';
commit;
