-- Execute in isolated staging only, after seed dated 2026-12-21.
-- Synthetic auth account, grant and expired fixture rolled back.
begin;
insert into auth.users(id,instance_id,aud,role) values ('82000000-0000-4000-8000-000000000012','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
insert into public.pro_access_grants(user_id,source,expires_at) values ('82000000-0000-4000-8000-000000000012','tester',now()+interval '1 hour');
insert into public.happy_hour_offers select 'expired-test-v12',name,address,latitude,longitude,timezone,schedule,offer,source_url,venue_url,phone,source_scope,review_note,coordinate_source,current_date-2,current_date-1,closed_dates,true from public.happy_hour_offers where id='fish-city-georgetown';
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000012',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000012","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if not public.has_tablerec_pro() then raise exception 'Tester incorrectly denied'; end if;
 if (select count(*) from public.nearby_happy_hours(30.2672,-97.7431,50))<>56 then raise exception 'Austin count mismatch'; end if;
 if (select count(*) from public.nearby_happy_hours(29.7604,-95.3698,50))<>1 then raise exception 'Houston scope mismatch'; end if;
 if exists(select 1 from public.nearby_happy_hours(30.2672,-97.7431,50) where offer->>'id'='expired-test-v12') then raise exception 'Expired offer returned'; end if;
 begin perform public.nearby_happy_hours(91,0,25); raise exception 'Invalid latitude accepted'; exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000012","role":"authenticated","is_anonymous":true}',true);
do $$ begin
 if public.has_tablerec_pro() then raise exception 'Anonymous grant incorrectly allowed'; end if;
end $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000013',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000013","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if public.has_tablerec_pro() then raise exception 'Non-tester incorrectly allowed'; end if;
 begin perform public.nearby_happy_hours(30.2672,-97.7431,50); raise exception 'Unauthorized catalog access'; exception when insufficient_privilege then null; end;
end $$;
rollback;
