begin;
create schema if not exists private;
-- Exclude concurrent rating writes while moving sensitive evidence. Fail quickly
-- if the deployment cannot get a quiet maintenance lock.
set local lock_timeout='5s';
lock table public.ratings in access exclusive mode;
create table private.rating_visit_coordinates (
  rating_id uuid primary key references public.ratings(id) on delete cascade deferrable initially deferred,
  latitude double precision,
  longitude double precision
);
alter table private.rating_visit_coordinates enable row level security;
revoke all on private.rating_visit_coordinates from public,anon,authenticated,service_role;
insert into private.rating_visit_coordinates(rating_id,latitude,longitude)
select id,visit_latitude,visit_longitude from public.ratings
where visit_latitude is not null or visit_longitude is not null;

-- Do not UPDATE historical ratings or invoke their content/ownership triggers.
-- RESTRICT makes unexpected schema dependencies fail the entire transaction.
drop trigger tablescore_verified_visit_trigger on public.ratings;
CREATE OR REPLACE FUNCTION public.tablescore_apply_verified_visit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  restaurant_lat double precision;
  restaurant_lon double precision;
  restaurant_place_id text;
  earth_radius_m constant double precision := 6371008.8;
  verify_radius_m constant double precision := 152.4;
  lat1 double precision;
  lat2 double precision;
  dlat double precision;
  dlon double precision;
  a double precision;
  distance_m double precision;
  visit_lat double precision;
  visit_lon double precision;
begin
  if tg_op='INSERT' then
    visit_lat := new.visit_latitude;
    visit_lon := new.visit_longitude;
    if visit_lat is not null or visit_lon is not null then
      insert into private.rating_visit_coordinates(rating_id,latitude,longitude)
      values(new.id,visit_lat,visit_lon);
    end if;
  else
    if new.restaurant_id is distinct from old.restaurant_id or new.user_id is distinct from old.user_id then
      raise exception 'A recorded visit cannot be moved to another restaurant or account' using errcode='42501';
    end if;
    select latitude,longitude into visit_lat,visit_lon from private.rating_visit_coordinates where rating_id=new.id;
  end if;
  -- Keep the legacy request shape and SELECT * responses. The public fields
  -- are transport shims and never contain saved location evidence.
  new.visit_latitude := null;
  new.visit_longitude := null;
  new.verified_visit := false;
  if new.restaurant_id is null or visit_lat is null or visit_lon is null then return new; end if;

  select
    r.latitude::double precision,
    r.longitude::double precision,
    r.google_place_id
  into
    restaurant_lat,
    restaurant_lon,
    restaurant_place_id
  from public.restaurants r
  where r.id = new.restaurant_id;

  -- Only canonical Google-linked restaurants can receive Verified Visit.
  if restaurant_place_id is null
     or restaurant_lat is null
     or restaurant_lon is null then
    return new;
  end if;

  -- Basic coordinate validation.
  if visit_lat::double precision < -90
     or visit_lat::double precision > 90
     or visit_lon::double precision < -180
     or visit_lon::double precision > 180 then
    return new;
  end if;

  lat1 := radians(visit_lat::double precision);
  lat2 := radians(restaurant_lat);
  dlat := radians(restaurant_lat - visit_lat::double precision);
  dlon := radians(restaurant_lon - visit_lon::double precision);

  a :=
    sin(dlat / 2) * sin(dlat / 2)
    + cos(lat1) * cos(lat2)
    * sin(dlon / 2) * sin(dlon / 2);

  -- Protect against floating-point drift slightly outside [0,1].
  a := greatest(0.0, least(1.0, a));

  distance_m := earth_radius_m * 2 * atan2(sqrt(a), sqrt(1 - a));

  new.verified_visit := distance_m <= verify_radius_m;

  return new;
end;
$function$;

do $$
declare
  dependent_trigger record;
  definitions text[] := '{}';
  definition text;
begin
  for dependent_trigger in
    select tgname,pg_get_triggerdef(oid) ddl from pg_trigger
    where tgrelid='public.ratings'::regclass and tgname in
      ('guest_restaurant_pin_before_rating','tr_safety_ratings_update','tr_text_ratings_update')
  loop
    definitions:=array_append(definitions,dependent_trigger.ddl);
    execute format('drop trigger %I on public.ratings',dependent_trigger.tgname);
  end loop;
  alter table public.ratings drop column visit_latitude restrict, drop column visit_longitude restrict;
  alter table public.ratings add column visit_latitude double precision, add column visit_longitude double precision;
  foreach definition in array definitions loop execute definition; end loop;
end $$;
alter table public.ratings add constraint ratings_visit_coordinates_private
  check (visit_latitude is null and visit_longitude is null);
create trigger tablescore_verified_visit_trigger
before insert or update of restaurant_id,user_id,visit_latitude,visit_longitude,verified_visit on public.ratings
for each row execute function public.tablescore_apply_verified_visit();
revoke execute on function public.tablescore_apply_verified_visit() from public,anon,authenticated,service_role;
-- Only the evidence source changes. Preserve the deployed RPC and its ACL.
do $contributor$
declare
  original text:=pg_get_functiondef('public.get_account_contributor_status(uuid[])'::regprocedure);
  revised text:=original;
begin
  if original is null or not exists(select 1 from pg_proc
    where oid='public.get_account_contributor_status(uuid[])'::regprocedure and prosecdef) then
    raise exception 'Expected production contributor RPC is missing';
  end if;
  revised := replace(revised, 'from public.ratings r join targets', 'from public.ratings r join private.rating_visit_coordinates proof on proof.rating_id=r.id join targets');
  revised := replace(revised, 'r.visit_latitude', 'proof.latitude');
  revised := replace(revised, 'r.visit_longitude', 'proof.longitude');
  if position('from public.ratings r join private.rating_visit_coordinates proof on proof.rating_id=r.id join targets' in revised)=0 or position('proof.latitude between -90 and 90' in revised)=0
    or position('proof.longitude between -180 and 180' in revised)=0 then
    raise exception 'Unexpected contributor RPC definition; abort containment';
  end if;
  execute revised;
end $contributor$;

notify pgrst,'reload schema';
commit;
