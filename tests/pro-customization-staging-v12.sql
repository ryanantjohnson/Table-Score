-- Isolated staging only. All test users, grants and settings rolled back.
begin;
insert into auth.users(id,instance_id,aud,role) values
 ('82000000-0000-4000-8000-000000000022','00000000-0000-0000-0000-000000000000','authenticated','authenticated'),
 ('82000000-0000-4000-8000-000000000023','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
insert into public.pro_access_grants(user_id,source,expires_at) values ('82000000-0000-4000-8000-000000000022','tester',now()+interval '1 hour');
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000022',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000022","role":"authenticated","is_anonymous":false}',true);
do $$ declare s jsonb:='{"badge":"royalty","title":"chief-taste","frame":"copper","accent":"sage","animation":"bounce","show_pro":true}';r jsonb;
begin
 r:=public.get_my_pro_customization_v12();
 if r->>'active'<>'true' or r->'style'->>'badge'<>'none' then raise exception 'Initial default failed';end if;
 r:=public.set_my_pro_customization_v12(s);
 if r->'style'<>s then raise exception 'Save mismatch';end if;
 if public.get_my_pro_customization_v12()->'style'<>s then raise exception 'Read mismatch';end if;
 begin perform public.set_my_pro_customization_v12(s||'{"badge":"verified"}'::jsonb); raise exception 'Invalid badge accepted';exception when check_violation then null;end;
 begin perform public.set_my_pro_customization_v12(s||'{"user_id":"82000000-0000-4000-8000-000000000023"}'::jsonb); raise exception 'Arbitrary user write accepted';exception when invalid_parameter_value then null;end;
 begin perform public.set_my_pro_customization_v12(s||'{"show_pro":"true"}'::jsonb);raise exception 'Invalid boolean accepted';exception when invalid_parameter_value then null;end;
 begin perform * from public.pro_customization_v12;raise exception 'Direct read accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000023',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000023","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if public.get_my_pro_customization_v12()->>'active'<>'false' then raise exception 'Cross-account access';end if;
 begin perform public.set_my_pro_customization_v12('{"badge":"none","title":"none","frame":"none","accent":"none","animation":"none","show_pro":false}');raise exception 'Free write accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.pro_access_grants set expires_at=now()-interval '1 second' where user_id='82000000-0000-4000-8000-000000000022';
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000022',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000022","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if public.get_my_pro_customization_v12()->>'active'<>'false' or public.get_my_pro_customization_v12()->'style'->>'badge'<>'none' then raise exception 'Expired style exposed';end if;
 begin perform public.set_my_pro_customization_v12('{"badge":"none","title":"none","frame":"none","accent":"none","animation":"none","show_pro":false}');raise exception 'Expired write accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.pro_access_grants set expires_at=now()+interval '1 hour' where user_id='82000000-0000-4000-8000-000000000022';
set local role authenticated;
do $$ begin
 if public.get_my_pro_customization_v12()->'style'->>'badge'<>'royalty' then raise exception 'Renewal did not restore style';end if;
end $$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000022","role":"authenticated","is_anonymous":true}',true);
do $$ begin
 begin perform public.get_my_pro_customization_v12();raise exception 'Anonymous read accepted';exception when insufficient_privilege then null;end;
end $$;
rollback;
