-- Exact-place location repair. Existing review content is never modified.
alter table public.restaurants add column if not exists tr_location_cache_place_id text;
alter table public.restaurants add column if not exists tr_location_cache_expires_at timestamptz;

create or replace function private.tr_valid_restaurant_coordinates(lat double precision,lng double precision)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(lat between -90 and 90 and lng between -180 and 180 and not(lat=0 and lng=0),false)
$$;

create or replace function private.tr_guard_restaurant_coordinates()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op='INSERT' then
    if nullif(btrim(new.google_place_id),'') is not null and not private.tr_valid_restaurant_coordinates(new.latitude,new.longitude) then
      raise exception 'A new Google-linked restaurant requires its exact coordinates';
    end if;
  elsif old.tr_location_cache_place_id is not null
        and new.tr_location_cache_place_id is not distinct from old.tr_location_cache_place_id
        and new.tr_location_cache_expires_at is not distinct from old.tr_location_cache_expires_at
        and (new.google_place_id is distinct from old.google_place_id
             or new.latitude is distinct from old.latitude or new.longitude is distinct from old.longitude) then
    -- A legitimate relink/manual location change must not inherit the old cached identity.
    if new.google_place_id is distinct from old.google_place_id
       and new.latitude is not distinct from old.latitude and new.longitude is not distinct from old.longitude then
      new.latitude:=null; new.longitude:=null;
    end if;
    new.tr_location_cache_place_id:=null; new.tr_location_cache_expires_at:=null;
  end if;
  return new;
end $$;
revoke all on function private.tr_guard_restaurant_coordinates() from public,anon,authenticated;
create trigger tr_guard_restaurant_coordinates before insert or update on public.restaurants
for each row execute function private.tr_guard_restaurant_coordinates();

create or replace function private.tr_mirror_restaurant_location()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    update public.restaurants r
       set latitude=null, longitude=null, tr_location_cache_place_id=null, tr_location_cache_expires_at=null
     where r.google_place_id=old.place_id and r.tr_location_cache_place_id=old.place_id
       and r.tr_location_cache_expires_at=old.expires_at
       and r.latitude=old.latitude and r.longitude=old.longitude;
    return old;
  end if;
  if tg_op='UPDATE' and old.place_id is distinct from new.place_id then
    update public.restaurants r
       set latitude=null, longitude=null, tr_location_cache_place_id=null, tr_location_cache_expires_at=null
     where r.google_place_id=old.place_id and r.tr_location_cache_place_id=old.place_id
       and r.tr_location_cache_expires_at=old.expires_at
       and r.latitude=old.latitude and r.longitude=old.longitude;
  end if;
  if new.expires_at>now() and new.expires_at<=now()+interval '29 days'
     and private.tr_valid_restaurant_coordinates(new.latitude,new.longitude) then
    update public.restaurants r
       set latitude=new.latitude, longitude=new.longitude,
           tr_location_cache_place_id=new.place_id, tr_location_cache_expires_at=new.expires_at
     where r.google_place_id=new.place_id
       and (not private.tr_valid_restaurant_coordinates(r.latitude,r.longitude)
            or r.tr_location_cache_place_id=new.place_id);
  elsif tg_op='UPDATE' then
    update public.restaurants r
       set latitude=null, longitude=null, tr_location_cache_place_id=null, tr_location_cache_expires_at=null
     where r.google_place_id=old.place_id and r.tr_location_cache_place_id=old.place_id
       and r.tr_location_cache_expires_at=old.expires_at
       and r.latitude=old.latitude and r.longitude=old.longitude;
  end if;
  return new;
end $$;
revoke all on function private.tr_mirror_restaurant_location() from public,anon,authenticated;
create trigger tr_mirror_restaurant_location after insert or update or delete on public.tr_restaurant_location_cache
for each row execute function private.tr_mirror_restaurant_location();

-- Reuse only live exact-Place-ID coordinates, with their original expiry.
update public.restaurants r
   set latitude=c.latitude, longitude=c.longitude,
       tr_location_cache_place_id=c.place_id, tr_location_cache_expires_at=c.expires_at
  from public.tr_restaurant_location_cache c
 where r.google_place_id=c.place_id
   and not private.tr_valid_restaurant_coordinates(r.latitude,r.longitude)
   and private.tr_valid_restaurant_coordinates(c.latitude,c.longitude)
   and c.expires_at>now() and c.expires_at<=now()+interval '29 days';