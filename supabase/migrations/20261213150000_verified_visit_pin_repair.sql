-- Keep the approved client RPC signatures. Only the server may supply a new pin.
begin;
create extension if not exists http with schema extensions;
create extension if not exists pg_cron;
create schema if not exists private;
do $$
begin
  if to_regclass('private.rating_visit_coordinates') is null
    or not exists(select 1 from pg_constraint where conrelid='public.ratings'::regclass
      and conname='ratings_visit_coordinates_private' and convalidated) then
    raise exception 'Deploy the visit-coordinate privacy hotfix first';
  end if;
end $$;

create table private.verified_visit_pin_cache (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  place_id text not null,
  expires_at timestamptz not null
);
create table private.verified_visit_lookup_budget (
  scope text not null,
  bucket timestamptz not null,
  calls integer not null,
  primary key (scope,bucket)
);
revoke all on private.verified_visit_pin_cache, private.verified_visit_lookup_budget
from public, anon, authenticated, service_role;

create function private.verified_visit_lookup(p_place text)
returns table(latitude double precision, longitude double precision)
language plpgsql security definer set search_path='' as $$
declare
  api_key text;
  response extensions.http_response;
  info jsonb;
  lat double precision;
  lon double precision;
  actor text := coalesce(auth.uid()::text,'maintenance');
  hour_start timestamptz := date_trunc('hour',now());
begin
  if p_place is null or p_place !~ '^[A-Za-z0-9_-]{1,255}$' then return; end if;
  select decrypted_secret into api_key from vault.decrypted_secrets
  where name='tablerec_verified_visit_google_places_key';
  if nullif(api_key,'') is null then return; end if;

  -- The user cap remains below
  -- the existing ten-per-hour Edge create cap; maintenance has its own cap.
  insert into private.verified_visit_lookup_budget as b values
    (actor,hour_start,1)
    on conflict (scope,bucket) do update set calls=b.calls+1
      where b.calls < case when actor='maintenance' then 16 else 6 end;
  if not found then return; end if;
  insert into private.verified_visit_lookup_budget as b values
    ('global',hour_start,1)
    on conflict (scope,bucket) do update set calls=b.calls+1 where b.calls<50;
  if not found then return; end if;
  begin
    perform extensions.http_reset_curlopt();
    perform extensions.http_set_curlopt('CURLOPT_CONNECTTIMEOUT_MS','1500');
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS','3000');
    select * into response from extensions.http((
      'GET','https://places.googleapis.com/v1/places/'||p_place,
      array[extensions.http_header('X-Goog-Api-Key',api_key),
            extensions.http_header('X-Goog-FieldMask','id,location,types')],
      null,null)::extensions.http_request);
    if response.status<>200 then return; end if;
    info := response.content::jsonb;
    if info->>'id' is distinct from p_place or not exists (
      select 1 from jsonb_array_elements_text(info->'types') as t(kind)
      where kind like '%\_restaurant' escape '\' or kind in
        ('restaurant','bar','pub','cafe','coffee_shop','bakery','food_court','fast_food_restaurant',
         'meal_takeaway','meal_delivery','sandwich_shop','pizza_restaurant','wine_bar','brewery')
    ) then return; end if;
    lat := (info#>>'{location,latitude}')::double precision;
    lon := (info#>>'{location,longitude}')::double precision;
    if lat between -90 and 90 and lon between -180 and 180 and (lat<>0 or lon<>0) then
      return query select lat,lon;
    end if;
  exception when others then
    -- No provider response, coordinates, or credentials in logs.
    return;
  end;
end $$;

create function private.verified_visit_refresh_pin(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  r public.restaurants%rowtype;
  pin record;
begin
  select * into r from public.restaurants s where s.id=p_id
    for no key update;
  if not found or r.google_place_id is null then return false; end if;
  if r.latitude is not null and r.longitude is not null and not exists(
    select 1 from private.verified_visit_pin_cache c where c.restaurant_id=r.id
      and (c.expires_at<=now() or c.place_id<>r.google_place_id)
  ) then return true; end if;
  select * into pin from private.verified_visit_lookup(r.google_place_id);
  if not found then return false; end if;
  update public.restaurants set latitude=pin.latitude,longitude=pin.longitude where id=r.id;
  insert into private.verified_visit_pin_cache values(r.id,r.google_place_id,now()+interval '29 days')
    on conflict(restaurant_id) do update set place_id=excluded.place_id,expires_at=excluded.expires_at;
  return true;
end $$;

-- Keep the already-installed guest evidence RPC and its grants intact.
do $install$
begin
  if to_regclass('private.guest_restaurant_evidence') is null then
    execute $definition$create or replace function public.create_google_restaurant(
  p_name text,p_google_place_id text,p_address text default null,p_formatted_address text default null,
  p_city text default null,p_state_region text default null,p_postal_code text default null,
  p_latitude double precision default null,p_longitude double precision default null,
  p_google_primary_type text default null,p_google_primary_type_name text default null,p_google_maps_url text default null
) returns table(id uuid,name text)
language plpgsql security definer set search_path='' as $$
declare
  rid uuid;
  place text := btrim(p_google_place_id);
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if nullif(btrim(p_name),'') is null or place is null or place !~ '^[A-Za-z0-9_-]{1,255}$' then
    raise exception 'A Google restaurant name and Place ID are required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(place,941703));
  select r.id into rid from public.restaurants r where r.google_place_id=place;
  if rid is null then
    insert into public.restaurants as r(name,google_place_id,address,formatted_address,city,state_region,
      postal_code,google_primary_type,google_primary_type_name,google_maps_url,place_linked_at)
    values(btrim(p_name),place,p_address,p_formatted_address,p_city,p_state_region,p_postal_code,
      p_google_primary_type,p_google_primary_type_name,p_google_maps_url,now())
    returning r.id into rid;
  end if;
  perform private.verified_visit_refresh_pin(rid);
  return query select r.id,r.name from public.restaurants r where r.id=rid;
end $$;$definition$;
    revoke execute on function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text) from public,anon;
    grant execute on function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text) to authenticated;
  end if;
end $install$;

create or replace function public.link_restaurant_google_place(
  p_restaurant_id uuid,p_google_place_id text,p_address text default null,p_formatted_address text default null,
  p_city text default null,p_state_region text default null,p_postal_code text default null,
  p_latitude double precision default null,p_longitude double precision default null,
  p_google_primary_type text default null,p_google_primary_type_name text default null,p_google_maps_url text default null
) returns table(id uuid,name text)
language plpgsql security definer set search_path='' as $$
declare
  place text := btrim(p_google_place_id);
  previous public.restaurants%rowtype;
  pin record;
begin
  if auth.uid() is null and coalesce(auth.jwt()->>'role','')<>'service_role' then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if p_restaurant_id is null or place is null or place !~ '^[A-Za-z0-9_-]{1,255}$' then
    raise exception 'Restaurant ID and Google Place ID are required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(place,941703));
  select * into previous from public.restaurants r where r.id=p_restaurant_id for no key update;
  if not found or (previous.google_place_id is not null and previous.google_place_id<>place) then
    raise exception 'Restaurant could not be linked';
  end if;
  if exists(select 1 from public.restaurants r where r.google_place_id=place and r.id<>p_restaurant_id) then
    raise exception 'This Google Place is already linked to another restaurant';
  end if;
  if previous.google_place_id is null then
    -- A new identity cannot inherit a pin from an unlinked legacy row.
    select * into pin from private.verified_visit_lookup(place);
    if not found then raise exception 'Google could not confirm the restaurant pin'; end if;
    update public.restaurants as r set latitude=pin.latitude,longitude=pin.longitude where r.id=p_restaurant_id;
    insert into private.verified_visit_pin_cache values(p_restaurant_id,place,now()+interval '29 days')
      on conflict(restaurant_id) do update set place_id=excluded.place_id,expires_at=excluded.expires_at;
  end if;
  update public.restaurants as r set google_place_id=place,
    address=coalesce(p_address,r.address),
    formatted_address=coalesce(p_formatted_address,p_address,r.formatted_address),
    city=coalesce(p_city,r.city),state_region=coalesce(p_state_region,r.state_region),
    postal_code=coalesce(p_postal_code,r.postal_code),
    google_primary_type=coalesce(p_google_primary_type,r.google_primary_type),
    google_primary_type_name=coalesce(p_google_primary_type_name,r.google_primary_type_name),
    google_maps_url=coalesce(p_google_maps_url,r.google_maps_url),
    place_linked_at=coalesce(r.place_linked_at,now())
  where r.id=p_restaurant_id;
  if previous.google_place_id is not null then
    perform private.verified_visit_refresh_pin(p_restaurant_id);
  end if;
  return query select r.id,r.name from public.restaurants r where r.id=p_restaurant_id;
end $$;

create function private.verified_visit_in_range(
  visit_lat double precision,visit_lon double precision,pin_lat double precision,pin_lon double precision
) returns boolean language sql immutable strict set search_path='' as $$
  select case when visit_lat between -90 and 90 and visit_lon between -180 and 180
    and pin_lat between -90 and 90 and pin_lon between -180 and 180 then
    6371008.8*2*atan2(sqrt(a),sqrt(1-a))<=152.4 else false end
  from (select greatest(0.0,least(1.0,
    power(sin(radians(pin_lat-visit_lat)/2),2)
    +cos(radians(visit_lat))*cos(radians(pin_lat))*power(sin(radians(pin_lon-visit_lon)/2),2)
  )) as a) d;
$$;

-- Resolve expired managed pins ahead of the separately deployed privacy
-- verifier. Do not replace the verifier or copy any original visit location.
create function private.verified_visit_prepare_managed_pin()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from private.verified_visit_pin_cache c join public.restaurants r on r.id=c.restaurant_id
    where c.restaurant_id=new.restaurant_id
      and (c.expires_at<=now() or c.place_id is distinct from r.google_place_id)) then return new; end if;
  if tg_op='INSERT' and new.visit_latitude is not null and new.visit_longitude is not null
    and private.verified_visit_refresh_pin(new.restaurant_id) then return new; end if;
  update public.restaurants r set latitude=null,longitude=null
  where r.id=new.restaurant_id and exists(select 1 from private.verified_visit_pin_cache c
    where c.restaurant_id=r.id and (c.expires_at<=now() or c.place_id is distinct from r.google_place_id));
  return new;
end $$;
create trigger repair_verified_visit_prepare_managed_pin
before insert or update of restaurant_id,user_id,visit_latitude,visit_longitude,verified_visit on public.ratings
for each row execute function private.verified_visit_prepare_managed_pin();
revoke execute on function private.verified_visit_prepare_managed_pin() from public,anon,authenticated,service_role;

-- Database-owner maintenance may change only the computed flag. Enumerate
-- non-generated columns because PostgreSQL prohibits NEW generated columns in WHEN.
do $$
declare
  old_fields text;
  new_fields text;
  guard record;
begin
  select string_agg(format('old.%I',attname),',' order by attnum),
         string_agg(format('new.%I',attname),',' order by attnum)
  into old_fields,new_fields
  from pg_attribute where attrelid='public.ratings'::regclass and attnum>0
    and not attisdropped and attgenerated='' and attname<>'verified_visit';

  for guard in select * from (values
    ('tr_safety_ratings','tr_interaction_guard'),('tr_text_ratings','tr_text_guard')
  ) as definitions(trigger_name,function_name) loop
    execute format('drop trigger %I on public.ratings',guard.trigger_name);
    execute format('create trigger %I before insert on public.ratings
      for each row execute function private.%I()',guard.trigger_name,guard.function_name);
    execute format('create trigger %I before update on public.ratings
      for each row when (not (current_user=''postgres'' and row(%s) is not distinct from row(%s)))
      execute function private.%I()',guard.trigger_name||'_update',old_fields,new_fields,guard.function_name);
  end loop;
end $$;

revoke execute on function public.link_restaurant_google_place(uuid,text,text,text,text,text,text,double precision,double precision,text,text,text)
  from public,anon,authenticated;
grant execute on function public.link_restaurant_google_place(uuid,text,text,text,text,text,text,double precision,double precision,text,text,text)
  to service_role;
revoke execute on function public.tablescore_apply_verified_visit() from public,anon,authenticated,service_role;

create function private.verified_visit_expire_pins()
returns void language plpgsql security definer set search_path='' as $$
declare
  expired_id uuid;
begin
  for expired_id in select r.id from public.restaurants r
    join private.verified_visit_pin_cache c on c.restaurant_id=r.id
    where c.expires_at<=now() and (r.latitude is not null or r.longitude is not null)
    for no key update of r skip locked
  loop
    update public.restaurants r set latitude=null,longitude=null
    where r.id=expired_id and exists(select 1 from private.verified_visit_pin_cache c
      where c.restaurant_id=r.id and c.place_id=r.google_place_id and c.expires_at<=now());
  end loop;
  delete from private.verified_visit_lookup_budget where bucket<now()-interval '2 days';
end $$;

revoke all on function private.verified_visit_lookup(text),private.verified_visit_refresh_pin(uuid),
  private.verified_visit_in_range(double precision,double precision,double precision,double precision),
  private.verified_visit_expire_pins() from public,anon,authenticated,service_role;
select cron.schedule('tablerec-verified-visit-pin-expiry','17 * * * *','select private.verified_visit_expire_pins()');
commit;
