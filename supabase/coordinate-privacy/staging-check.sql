-- Synthetic staging only. No changes survive this test.
do $$
declare
  f constant uuid := '00000000-0000-0000-0000-000000000091';
  other_user constant uuid := '00000000-0000-0000-0000-000000000092';
  rid uuid;
  inserted record;
  target uuid;
  sample record;
begin
  if not exists(select 1 from public.restaurants where google_place_id='fixture-1') then
    raise exception 'TableRec-Staging fixture is missing';
  end if;
  begin
    select id into strict target from public.restaurants where google_place_id='fixture-1';
    update public.restaurants set latitude=30,longitude=-97 where id=target;
    if not exists(select 1 from private.rating_visit_coordinates where latitude is not null and longitude is not null) then
      raise exception 'Historical synthetic evidence was not migrated';
    end if;
    if exists(select 1 from public.ratings where visit_latitude is not null or visit_longitude is not null) then
      raise exception 'Historical coordinate transport columns are populated';
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',f,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    for sample in select * from (values(30.0,true),(30.02,false),(null,false)) v(lat,expected)
    loop
      insert into public.ratings(restaurant_id,user_id,verified_visit,visit_latitude,visit_longitude)
      values(target,f,true,sample.lat,-97) returning * into inserted;
      if inserted.verified_visit is distinct from sample.expected
        or inserted.visit_latitude is not null or inserted.visit_longitude is not null then
        raise exception 'Legacy returning * or server verification incorrect';
      end if;
      if sample.lat=30 then rid:=inserted.id;end if;
    end loop;
    update public.ratings set visit_latitude=45,visit_longitude=-110,verified_visit=false
    where id=rid returning * into inserted;
    if inserted.verified_visit is distinct from true or inserted.visit_latitude is not null then
      raise exception 'Changing public fields affected original verification';
    end if;
    execute 'reset role';
    if not exists(select 1 from private.rating_visit_coordinates where rating_id=rid and latitude=30 and longitude=-97) then
      raise exception 'Original evidence was lost or changed';
    end if;
    if has_table_privilege('anon','private.rating_visit_coordinates','SELECT') or
       has_table_privilege('authenticated','private.rating_visit_coordinates','SELECT') then
      raise exception 'Protected storage has a client read grant';
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',other_user,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    select * into strict inserted from public.ratings where id=rid;
    if inserted.visit_latitude is not null or inserted.visit_longitude is not null then
      raise exception 'Another authenticated diner saw private evidence';
    end if;
    execute 'reset role';
    perform set_config('request.jwt.claims','{"role":"anon"}',true);
    execute 'set local role anon';
    select * into strict inserted from public.ratings where id=rid;
    if inserted.visit_latitude is not null or inserted.visit_longitude is not null then
      raise exception 'Guest saw private evidence';
    end if;
    execute 'reset role';
    raise sqlstate 'VP001' using message='Discard coordinate privacy fixtures';
  exception when sqlstate 'VP001' then null;
  end;
end $$;
