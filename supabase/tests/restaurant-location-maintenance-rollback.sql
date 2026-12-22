begin;
do $$
declare ticket text:=gen_random_uuid()::text||gen_random_uuid()::text; n int; before_n int; claimed int; synthetic text:='tr-test-'||gen_random_uuid()::text; rid uuid;
begin
  if has_function_privilege('anon','public.claim_tr_location_repair_batch(text)','execute') or has_function_privilege('authenticated','public.claim_tr_location_repair_batch(text)','execute') then raise exception 'public claim permission';end if;
  insert into public.restaurants(name,google_place_id,latitude,longitude) values('Synthetic Maintenance Test',synthetic,30,-97) returning id into rid;
  update public.restaurants set latitude=null,longitude=null where id=rid;
  select count(*) into n from public.claim_tr_location_repair_batch(repeat('a',72));
  if n<>0 then raise exception 'wrong ticket accepted';end if;
  insert into private.tr_location_repair_tickets values(encode(sha256(convert_to(ticket,'UTF8')),'hex'),now()+interval '5 minutes',19,false);
  select count(*) into before_n from private.tr_location_repair_candidates(false);
  select count(*) into n from public.claim_tr_location_repair_batch(ticket);
  claimed:=n;
  if n<1 or n>19 then raise exception 'invalid claimed count %',n;end if;
  select count(*) into n from public.claim_tr_location_repair_batch(ticket);
  if n<>0 then raise exception 'ticket replay accepted';end if;
  select count(*) into n from private.tr_location_repair_candidates(false); if n<>before_n-claimed then raise exception 'daily cooldown not enforced';end if;
  insert into public.tr_restaurant_location_cache values(synthetic,30.5,-97.5,now()+interval '28 days');
  if not exists(select 1 from public.restaurants where id=rid and latitude=30.5 and tr_location_cache_place_id=synthetic) then raise exception '28-day mirror failed';end if;
end $$;rollback;select 'PASS: service-only claim, no replay, bounded batch, cooldown, 28-day cache sync' result;