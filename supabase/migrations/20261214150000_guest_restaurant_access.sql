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
    and cmd='SELECT')<>3 then
    raise exception 'Install and verify the privacy-aware read policies before this hotfix';
  end if;
end $$;

create index guest_restaurant_cached_places_idx on public.edge_response_cache
using gin ((payload->'restaurants') jsonb_path_ops);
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
  select p.item from public.edge_response_cache c
  cross join lateral jsonb_array_elements(case when jsonb_typeof(c.payload->'restaurants')='array'
    then c.payload->'restaurants' else '[]'::jsonb end) p(item)
  where c.expires_at>now() and c.created_at>=now()-interval '5 minutes'
    and c.payload->>'mode' in ('nearby','search','autocomplete')
    and jsonb_typeof(c.payload->'areas')='array' and jsonb_typeof(c.payload->'searched_points')='number'
    and (c.payload->'restaurants') @> jsonb_build_array(jsonb_build_object('google_place_id',p_place))
    and p.item->>'google_place_id'=p_place and length(btrim(p.item->>'name')) between 1 and 250
    and exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(p.item->'types')='array'
      then p.item->'types' else '[]'::jsonb end) t(kind)
      where kind like '%\_restaurant' escape '\' or kind in
      ('restaurant','bar','pub','cafe','coffee_shop','bakery','food_court','meal_takeaway','meal_delivery',
       'wine_bar','brewery','bar_and_grill','cafeteria','deli','dessert_shop','ice_cream_shop','juice_shop',
       'food','night_club','donut_shop','tea_house','sandwich_shop'))
    and (not p_require_pin or (c.payload->>'mode' in ('search','nearby')
      and jsonb_typeof(p.item->'latitude')='number' and jsonb_typeof(p.item->'longitude')='number'
      and (p.item->'latitude') between '-90'::jsonb and '90'::jsonb
      and (p.item->'longitude') between '-180'::jsonb and '180'::jsonb
      and (p.item->'latitude'<>'0'::jsonb or p.item->'longitude'<>'0'::jsonb)))
  order by (c.payload->>'mode' in ('search','nearby')) desc, c.created_at desc
  limit 1;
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
  place_id text:=btrim(p_google_place_id);
  trusted jsonb;
  pin jsonb;
  rid uuid;
  bucket_start timestamptz:=date_trunc('hour',now());
begin
  if auth.uid() is not null then
    return query select * from private.create_google_restaurant(
      p_name,p_google_place_id,p_address,p_formatted_address,p_city,p_state_region,p_postal_code,
      p_latitude,p_longitude,p_google_primary_type,p_google_primary_type_name,p_google_maps_url);
    return;
  end if;
  if place_id is null or place_id !~ '^[A-Za-z0-9_-]{1,255}$' then
    raise exception 'Choose a restaurant from TableRec search results';
  end if;
  return query select r.id,r.name from public.restaurants r where r.google_place_id=place_id;
  if found then return; end if;

  -- No provider I/O on this path. A guest can only resolve a recently returned
  -- Google food venue, using the search service's canonical values.
  trusted:=private.guest_restaurant_cached_place(place_id,false);
  if trusted is null then
    raise exception 'This place is no longer in recent restaurant results. Search again and reopen it.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(place_id,1415));
  return query select r.id,r.name from public.restaurants r where r.google_place_id=place_id;
  if found then return; end if;

  insert into private.guest_restaurant_create_budget as b values(bucket_start,1)
  on conflict(bucket) do update set creates=b.creates+1 where b.creates<120;
  if not found then raise exception 'New restaurant pages are temporarily limited. Try again later.'; end if;

  pin:=private.guest_restaurant_cached_place(place_id,true);
  insert into public.restaurants as r(name,google_place_id,address,formatted_address,city,state_region,postal_code,
    latitude,longitude,google_primary_type,google_primary_type_name,google_maps_url,place_linked_at)
  values(trusted->>'name',place_id,trusted->>'address',trusted->>'address',trusted->>'city',trusted->>'state_region',
    trusted->>'postal_code',(pin->>'latitude')::double precision,(pin->>'longitude')::double precision,
    trusted->>'primary_type',trusted->>'primary_type_name',trusted->>'google_maps_url',now())
  on conflict(google_place_id) do nothing returning r.id into rid;
  if rid is not null then
    insert into private.guest_restaurant_pins values(rid,case when pin is null then now() else now()+interval '29 days' end);
  end if;
  return query select r.id,r.name from public.restaurants r where r.google_place_id=place_id;
end $$;
revoke all on function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
from public,anon,authenticated,service_role;
grant execute on function public.create_google_restaurant(text,text,text,text,text,text,text,double precision,double precision,text,text,text)
to anon,authenticated;

-- Refresh only guest-created pins on the normal authenticated rating path.
-- Run before the existing verifier. Its radius and logic stay untouched.
create function private.guest_restaurant_pin_before_rating()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  cached_pin jsonb;
  place_id text;
begin
  if new.visit_latitude is null or new.visit_longitude is null then return new; end if;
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
  delete from private.guest_restaurant_create_budget where bucket<now()-interval '2 days';
end $$;
select cron.schedule('tablerec-guest-restaurant-pin-expiry','23 * * * *','select private.guest_restaurant_expire_pins()');
revoke all on function private.guest_restaurant_cached_place(text,boolean),
  private.guest_restaurant_pin_before_rating(),private.guest_restaurant_expire_pins() from public,anon,authenticated,service_role;

-- Permissive policies are ORed; these legacy policies bypass the privacy-aware
-- policies already installed in production.
drop policy "Ratings are viewable by everyone" on public.ratings;
drop policy "Anyone can view rating comments" on public.rating_comments;
drop policy "Anyone can view rating photos" on public.rating_photos;
alter policy "Anyone can view rating digs" on public.rating_digs using (
  exists(select 1 from public.ratings r where r.id=rating_digs.rating_id)
);
commit;
