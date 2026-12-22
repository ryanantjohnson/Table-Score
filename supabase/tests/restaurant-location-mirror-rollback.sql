begin;
do $test$
declare rid uuid; other_id uuid; p text:='trtest-'||gen_random_uuid()::text; q text:='trtest-'||gen_random_uuid()::text; r public.restaurants%rowtype; rejected boolean:=false;
begin
  begin
    insert into public.restaurants (name,google_place_id,latitude,longitude) values ('Synthetic Missing Coordinate',p,null,null);
  exception when raise_exception then rejected:=true;
  end;
  if not rejected then raise exception 'incomplete new row accepted';end if;
  insert into public.restaurants(name,google_place_id,latitude,longitude) values ('Synthetic Existing Restaurant',p,30,-97) returning id into rid;
  update public.restaurants set latitude=null,longitude=null where id=rid;
  insert into public.restaurants(name,google_place_id,latitude,longitude) values ('Synthetic Other Branch',q,31,-98) returning id into other_id;
  insert into public.tr_restaurant_location_cache(place_id,latitude,longitude,expires_at) values(p,30.5,-97.5,now()+interval '6 days'),(q,40,-110,now()+interval '6 days');
  select * into r from public.restaurants where id=rid;
  if r.latitude is distinct from 30.5::double precision or r.longitude is distinct from -97.5::double precision or r.tr_location_cache_place_id is distinct from p then raise exception 'recovery failed';end if;
  select * into r from public.restaurants where id=other_id;
  if r.latitude is distinct from 31::double precision or r.longitude is distinct from -98::double precision or r.tr_location_cache_place_id is not null then raise exception 'valid branch was overwritten';end if;
  update public.tr_restaurant_location_cache set latitude=30.6,longitude=-97.6,expires_at=now()+interval '6 days 12 hours' where place_id=p;
  select * into r from public.restaurants where id=rid;
  if r.latitude is distinct from 30.6::double precision or r.tr_location_cache_expires_at<=now()+interval '6 days' then raise exception 'refresh failed';end if;
  delete from public.tr_restaurant_location_cache where place_id in(p,q);
  select * into r from public.restaurants where id=rid;
  if r.latitude is not null or r.longitude is not null or r.tr_location_cache_place_id is not null then raise exception 'expiration failed';end if;
  select * into r from public.restaurants where id=other_id;
  if r.latitude is distinct from 31::double precision or r.longitude is distinct from -98::double precision then raise exception 'expiry erased valid canonical coordinates';end if;
end $test$;
rollback;
select 'PASS: new incomplete row rejected; repair, refresh and expiry work; independently saved locations unchanged' result;