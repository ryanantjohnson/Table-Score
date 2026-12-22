-- Staging-only synthetic accounts. All test rows are rolled back.
begin;
insert into auth.users(id,instance_id,aud,role) values
 ('82000000-0000-4000-8000-000000000024','00000000-0000-0000-0000-000000000000','authenticated','authenticated'),
 ('82000000-0000-4000-8000-000000000025','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
insert into public.pro_access_grants(user_id,source,expires_at) values ('82000000-0000-4000-8000-000000000024','tester',now()+interval '1 hour');
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000024',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000024","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if public.get_my_pro_early_access_v12()->>'opted_in'<>'false' then raise exception 'Default opt-out failed';end if;
 if public.set_my_pro_early_access_v12(true)->>'eligible'<>'true' then raise exception 'Opt-in failed';end if;
 if public.get_my_pro_early_access_v12()->>'eligible'<>'true' then raise exception 'Persistence failed';end if;
 begin insert into public.pro_early_access_v12 values('82000000-0000-4000-8000-000000000025',true);raise exception 'Foreign write accepted';exception when insufficient_privilege then null;end;
 begin update public.pro_early_access_v12 set user_id='82000000-0000-4000-8000-000000000025';raise exception 'Identity reassignment accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000025',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000025","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if public.get_my_pro_early_access_v12()->>'active'<>'false' or exists(select 1 from public.pro_early_access_v12) then raise exception 'Cross account disclosure';end if;
 begin perform public.set_my_pro_early_access_v12(true);raise exception 'Free opt-in accepted';exception when insufficient_privilege then null;end;
 begin insert into public.pro_early_access_v12 values('82000000-0000-4000-8000-000000000025',true);raise exception 'Direct free opt-in accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.pro_access_grants set expires_at=now()-interval '1 second' where user_id='82000000-0000-4000-8000-000000000024';
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000024',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000024","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if public.get_my_pro_early_access_v12()->>'eligible'<>'false' or public.get_my_pro_early_access_v12()->>'opted_in'<>'true' then raise exception 'Expiry gate failed';end if;
 if public.set_my_pro_early_access_v12(false)->>'opted_in'<>'false' then raise exception 'Expired opt-out failed';end if;
 begin update public.pro_early_access_v12 set opted_in=true;raise exception 'Expired direct opt-in accepted';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000024","role":"authenticated","is_anonymous":true}',true);
do $$ begin
 begin perform public.get_my_pro_early_access_v12();raise exception 'Anonymous read accepted';exception when insufficient_privilege then null;end;
 if exists (select 1 from public.pro_early_access_v12) then raise exception 'Anonymous table read accepted';end if;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.get_my_pro_early_access_v12();raise exception 'Anon RPC accepted';exception when insufficient_privilege then null;end;
end $$;
rollback;
