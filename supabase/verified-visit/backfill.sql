-- psql script. Each restaurant is one transaction so calls cannot stack locks.
-- This script writes data and sends paid Google requests. Run first on isolated staging.
\set ON_ERROR_STOP on
create schema if not exists private;
create table if not exists private.verified_visit_backfill (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  place_id text not null,
  cache_expires_at timestamptz,
  promoted uuid[] not null default '{}',
  result text not null default 'pending',
  candidate_ids uuid[] not null default '{}',
  candidates integer not null default 0
);
revoke all on private.verified_visit_backfill from public,anon,authenticated,service_role;

create or replace function private.verified_visit_backfill_one(p_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare
  target private.verified_visit_backfill%rowtype;
  restaurant public.restaurants%rowtype;
  eligible integer;
  changed uuid[];
  expiry timestamptz;
begin
  select * into target from private.verified_visit_backfill b where b.restaurant_id=p_id for update;
  if not found or target.result='repaired' then return; end if;
  select * into restaurant from public.restaurants r where r.id=p_id for no key update;
  if restaurant.google_place_id is distinct from target.place_id
    or restaurant.latitude is not null or restaurant.longitude is not null then
    update private.verified_visit_backfill set result='changed_since_inventory' where restaurant_id=p_id;
    return;
  end if;
  if not private.verified_visit_refresh_pin(p_id) then
    update private.verified_visit_backfill set result='unresolved' where restaurant_id=p_id;
    return;
  end if;
  select * into restaurant from public.restaurants r where r.id=p_id;
  select c.expires_at into expiry from private.verified_visit_pin_cache c where c.restaurant_id=p_id;
  select count(*) into eligible from public.ratings v join private.rating_visit_coordinates proof on proof.rating_id=v.id where v.restaurant_id=p_id
    and v.id=any(target.candidate_ids) and v.verified_visit is false and proof.latitude is not null and proof.longitude is not null;
  with reevaluated as (
    update public.ratings v set verified_visit=false
    from private.rating_visit_coordinates proof
    where proof.rating_id=v.id and v.restaurant_id=p_id and v.id=any(target.candidate_ids) and v.verified_visit is false
      and private.verified_visit_in_range(proof.latitude,proof.longitude,restaurant.latitude,restaurant.longitude)
    returning v.id,v.verified_visit
  )
  select coalesce(array_agg(id) filter(where verified_visit),'{}') into changed from reevaluated;
  update private.verified_visit_backfill
  set result='repaired', cache_expires_at=expiry,promoted=changed,candidates=eligible
  where restaurant_id=p_id;
end $$;
revoke all on function private.verified_visit_backfill_one(uuid) from public,anon,authenticated,service_role;

-- Freeze the scope on first run. Abort if the approved inventory changed.
do $$
begin
  if not exists(select 1 from private.verified_visit_backfill) then
    if (select count(*) from public.restaurants where latitude is null or longitude is null)<>16
      or (select count(*) from public.restaurants where latitude is null and longitude is null
        and google_place_id ~ '^[A-Za-z0-9_-]{1,255}$')<>16 then
      raise exception 'Inventory changed. Review the current scope before rerunning.';
    end if;
    if not exists(select 1 from vault.decrypted_secrets
      where name='tablerec_verified_visit_google_places_key' and nullif(decrypted_secret,'') is not null) then
      raise exception 'Google Places Vault configuration is missing';
    end if;
    insert into private.verified_visit_backfill(restaurant_id,place_id,candidate_ids)
    select r.id,r.google_place_id,array(select v.id from public.ratings v join private.rating_visit_coordinates proof on proof.rating_id=v.id
      where v.restaurant_id=r.id and v.verified_visit is false
        and proof.latitude is not null and proof.longitude is not null)
    from public.restaurants r where r.latitude is null and r.longitude is null;
  end if;
end $$;

select format('select private.verified_visit_backfill_one(%L);',restaurant_id)
from private.verified_visit_backfill
where result in ('pending','unresolved')
order by restaurant_id
\gexec

select result,count(*) restaurants,sum(candidates) candidate_ratings,
  sum(cardinality(promoted)) promoted_ratings
from private.verified_visit_backfill group by result order by result;
