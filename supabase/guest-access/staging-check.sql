-- Run only on the TableRec-Staging synthetic baseline. Fixture changes roll back.
do $$
declare
  page_id uuid;
  repeat_id uuid;
  quick_id uuid;
  signed_in_id uuid;
  visible_rating uuid;
  hidden_rating uuid;
  actual boolean;
  forbidden text;
  guest_place constant text := 'fixture-guest-hotfix-nearby';
  quick_place constant text := 'fixture-guest-hotfix-autocomplete';
  public_user constant uuid := '00000000-0000-0000-0000-000000000091';
  private_user constant uuid := '00000000-0000-0000-0000-000000000099';
begin
  if to_regprocedure('private.verified_visit_lookup(text)') is null
    or not exists(select 1 from public.restaurants where google_place_id='fixture-1') then
    raise exception 'Synthetic TableRec-Staging baseline required';
  end if;
  begin
    insert into private.restaurant_independent_identity(place_id,name,source_url,retention_basis)
    values (guest_place,'Synthetic Nearby Grill','https://example.test/grill','Synthetic owner-supplied name'),
      (quick_place,'Synthetic Suggestion Cafe','https://example.test/cafe','Synthetic owner-supplied name'),
      ('fixture-guest-hotfix-signed-in','Synthetic Signed In','https://example.test/signed-in','Synthetic owner-supplied name'),
      ('fixture-guest-hotfix-budget','Synthetic Capped Cafe','https://example.test/capped','Synthetic owner-supplied name');
    perform public.record_google_food_place_evidence(jsonb_build_array(
      jsonb_build_object('place_id',guest_place,'name','Provider name must not persist','latitude',30,'longitude',-97),
      jsonb_build_object('place_id',quick_place),
      jsonb_build_object('place_id','fixture-guest-hotfix-signed-in','latitude',30,'longitude',-97)
    ));
    insert into private.guest_restaurant_evidence values
      ('fixture-guest-hotfix-expired',30,-97,now()-interval '1 second');
    perform set_config('request.jwt.claims','{"role":"anon"}',true);
    execute 'set local role anon';
    select id into strict page_id from public.create_google_restaurant(
      p_name=>'Client fake',p_google_place_id=>guest_place,p_address=>'Client fake street',p_latitude=>10,p_longitude=>10);
    select id into strict repeat_id from public.create_google_restaurant('Changed',guest_place);
    select id into strict quick_id from public.create_google_restaurant('Suggestion',quick_place,p_latitude=>60,p_longitude=>60);
    if page_id<>repeat_id or not exists(select 1 from public.restaurants where id=page_id
      and name='Synthetic Nearby Grill' and address is null and latitude=30 and longitude=-97)
      or not exists(select 1 from public.restaurant_stats where id=page_id and rating_count=0)
      or not exists(select 1 from public.restaurants where id=quick_id and latitude is null and longitude is null) then
      raise exception 'Guest page, canonical fields, deduplication, or pinless autocomplete failed';
    end if;
    execute 'reset role';
    perform public.record_google_food_place_evidence('[{"place_id":"fixture-guest-no-independent-name"}]');
    execute 'set local role anon';
    begin
      perform public.create_google_restaurant('Google-only Name','fixture-guest-no-independent-name');
      raise exception 'Google-only title unexpectedly persisted';
    exception when raise_exception then
      if SQLERRM not like 'This restaurant does not have a verified TableRec name yet.%' then raise; end if;
    end;
    foreach forbidden in array array['fixture-guest-hotfix-nonfood','fixture-guest-hotfix-expired','fixture-guest-hotfix-unknown'] loop
      begin
        perform public.create_google_restaurant('Forged',forbidden,p_latitude=>30,p_longitude=>-97);
        raise exception 'Guest created a record without an eligible fresh cache result';
      exception when raise_exception then
        if SQLERRM not like 'This place is no longer in recent restaurant results.%' then raise; end if;
      end;
    end loop;
    foreach forbidden in array array['ratings','rating_comments','rating_digs','rating_photos','saved_restaurants','restaurants','edge_response_cache'] loop
      if has_table_privilege(current_user,'public.'||forbidden,'INSERT,UPDATE,DELETE') then
        -- Release may retain table grants; check that anon has no matching write policy.
        if exists(select 1 from pg_policies where schemaname='public' and tablename=forbidden and cmd<>'SELECT'
          and (roles @> array['anon']::name[] or roles @> array['public']::name[])) then
          raise exception 'Guest write policy: %',forbidden;
        end if;
      end if;
    end loop;
    if has_function_privilege(current_user,'public.set_edge_cache(text,jsonb,integer)','EXECUTE')
      or has_function_privilege(current_user,'public.record_google_food_place_evidence(jsonb)','EXECUTE')
      or has_function_privilege(current_user,'public.reserve_restaurant_google_search(integer)','EXECUTE') then
      raise exception 'Guest can seed cache';
    end if;
    execute 'reset role';

    perform set_config('request.jwt.claims',jsonb_build_object('sub',public_user,'role','authenticated')::text,true);
    execute 'set local role authenticated';
    select id into strict signed_in_id from public.create_google_restaurant('Synthetic Signed In','fixture-guest-hotfix-signed-in');
    if signed_in_id is null then raise exception 'Signed-in legacy path did not work'; end if;
    insert into public.ratings(restaurant_id,user_id,visit_latitude,visit_longitude,verified_visit)
      values(page_id,public_user,30,-97,false) returning id,verified_visit into strict visible_rating,actual;
    if not actual then raise exception 'Existing verification rejected the trusted guest-created pin'; end if;
    insert into public.saved_restaurants(restaurant_id,user_id) values(page_id,public_user);
    insert into public.rating_comments(rating_id,user_id,body) values(visible_rating,public_user,'Public fixture');
    insert into public.rating_digs(rating_id,user_id) values(visible_rating,public_user);
    execute 'reset role';
    insert into public.rating_photos(rating_id,uri) values(visible_rating,'synthetic-public-photo');
    perform set_config('request.jwt.claims',jsonb_build_object('sub',private_user,'role','authenticated')::text,true);
    insert into public.ratings(restaurant_id,user_id,verified_visit) values(page_id,private_user,false) returning id into hidden_rating;
    insert into public.rating_comments(rating_id,user_id,body) values(hidden_rating,private_user,'Private fixture');
    insert into public.rating_digs(rating_id,user_id) values(hidden_rating,private_user);
    insert into public.rating_photos(rating_id,uri) values(hidden_rating,'synthetic-private-photo');

    perform set_config('request.jwt.claims','{"role":"anon"}',true);
    execute 'set local role anon';
    if not exists(select 1 from public.ratings where id=visible_rating) or
      not exists(select 1 from public.rating_comments where rating_id=visible_rating) or
      not exists(select 1 from public.rating_digs where rating_id=visible_rating) or
      exists(select 1 from public.ratings where id=hidden_rating) or
      exists(select 1 from public.rating_comments where rating_id=hidden_rating) or
      exists(select 1 from public.rating_digs where rating_id=hidden_rating) or
      exists(select 1 from public.rating_photos where rating_id=hidden_rating) then
      raise exception 'Public or private rating visibility failed';
    end if;
    execute 'reset role';
    update private.guest_restaurant_pins set expires_at=now()-interval '1 minute' where restaurant_id=page_id;
    perform private.guest_restaurant_expire_pins();
    if not exists(select 1 from public.restaurants where id=page_id and latitude is null and longitude is null) then
      raise exception 'Expiry did not remove pin';
    end if;
    perform set_config('request.jwt.claims',jsonb_build_object('sub',public_user,'role','authenticated')::text,true);
    insert into public.ratings(restaurant_id,user_id,visit_latitude,visit_longitude,verified_visit)
      values(page_id,public_user,30,-97,false) returning verified_visit into strict actual;
    if not actual then raise exception 'Fresh trusted search did not restore an expired guest pin'; end if;
    update private.guest_restaurant_create_budget set creates=120 where bucket=date_trunc('hour',now());
    perform set_config('request.jwt.claims','{"role":"anon"}',true);
    execute 'set local role anon';
    if not exists(select 1 from public.create_google_restaurant('Existing',guest_place)) then
      raise exception 'Cap incorrectly blocked existing page read';
    end if;
    execute 'reset role';
    perform public.record_google_food_place_evidence('[{"place_id":"fixture-guest-hotfix-budget"}]'::jsonb);
    execute 'set local role anon';
    begin
      perform public.create_google_restaurant('New capped','fixture-guest-hotfix-budget');
      raise exception 'New guest creation exceeded hourly cap';
    exception when raise_exception then
      if SQLERRM not like 'New restaurant pages are temporarily limited.%' then raise; end if;
    end;
    execute 'reset role';
    if exists(select 1 from private.guest_restaurant_evidence where place_id='fixture-guest-hotfix-expired') then
      raise exception 'Expired evidence was not deleted';
    end if;
    raise sqlstate 'GV001' using message='Discard isolated test fixtures after all assertions pass';
  exception when sqlstate 'GV001' then
    null;
  end;
end $$;
