-- Data rollback only. Keep the prevention and expiry migration installed.
-- Back up the DB and pause the backfill job before running.
\set ON_ERROR_STOP on
begin;
do $$
declare
  repair private.verified_visit_backfill%rowtype;
begin
  for repair in select * from private.verified_visit_backfill where result='repaired' order by restaurant_id loop
    perform 1 from public.restaurants where id=repair.restaurant_id for no key update;
    -- Skip any pin replaced or re-linked since the backfill.
    if exists(select 1 from private.verified_visit_pin_cache c join public.restaurants r on r.id=c.restaurant_id
      where c.restaurant_id=repair.restaurant_id and c.place_id=repair.place_id
        and r.google_place_id=c.place_id and c.expires_at=repair.cache_expires_at) then
      update public.restaurants set latitude=null,longitude=null where id=repair.restaurant_id;
      delete from private.verified_visit_pin_cache where restaurant_id=repair.restaurant_id;
      update public.ratings set verified_visit=false
      where restaurant_id=repair.restaurant_id and id=any(repair.promoted) and verified_visit is true;
      update private.verified_visit_backfill set result='rolled_back' where restaurant_id=repair.restaurant_id;
    end if;
  end loop;
end $$;
commit;
select result,count(*) from private.verified_visit_backfill group by result;
