-- Run against staging only: all synthetic rows are rolled back.
begin;
insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,raw_app_meta_data,is_anonymous) values
('82000000-0000-4000-8000-000000000101','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-101@example.invalid',now(),'{"tr_account_type":"business"}',false),
('82000000-0000-4000-8000-000000000102','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-102@example.invalid',now(),'{"tr_account_type":"business"}',false),
('82000000-0000-4000-8000-000000000103','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-103@example.invalid',now(),'{}',false);
insert into public.restaurants(id,name) values ('83000000-0000-4000-8000-000000000101','Business fixture one'),('83000000-0000-4000-8000-000000000102','Business fixture two');
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at) values ('84000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000101','totp','verified',now(),now()),('84000000-0000-4000-8000-000000000102','82000000-0000-4000-8000-000000000102','totp','verified',now(),now());
insert into auth.sessions(id,user_id,created_at,updated_at,aal) values ('85000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000101',now(),now(),'aal2'),('85000000-0000-4000-8000-000000000102','82000000-0000-4000-8000-000000000102',now(),now(),'aal2');


insert into tr_business_v12.claims(restaurant_id,account_id) values('83000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000101');
set local role service_role;
do $$begin perform tr_business_v12.approve_claim((select id from tr_business_v12.claims where account_id='82000000-0000-4000-8000-000000000101'),'fixture-verified');end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin
 begin perform public.tr_business_workspace_v12('83000000-0000-4000-8000-000000000101');raise exception 'Unpaid owner read workspace';exception when insufficient_privilege then null;end;
 begin perform public.tr_business_save_profile_v12('83000000-0000-4000-8000-000000000101','Unpaid','#db641e',true,0);raise exception 'Unpaid owner saved';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role service_role;
update tr_business_v12.accounts set access_kind='tester',access_until=now()+interval '1 day' where restaurant_id='83000000-0000-4000-8000-000000000101';
reset role;
set local role authenticated;
do $$declare v jsonb;begin
 v:=public.tr_business_workspace_v12('83000000-0000-4000-8000-000000000101');
 if v->'profile'->>'revision'<>'0' then raise exception 'Wrong initial revision';end if;
 v:=public.tr_business_save_profile_v12('83000000-0000-4000-8000-000000000101','Fresh local food','#295848',false,0);
 if v->>'revision'<>'1' then raise exception 'Creation failed';end if;
 if public.tr_business_guest_storefront_v12('83000000-0000-4000-8000-000000000101') is not null then raise exception 'Draft exposed';end if;
 perform public.tr_business_save_profile_v12('83000000-0000-4000-8000-000000000101','Fresh local food','#295848',true,1);
 begin perform public.tr_business_save_profile_v12('83000000-0000-4000-8000-000000000101','Old tab','#295848',true,1);raise exception 'Stale revision overwrote';exception when serialization_failure then null;end;
 perform public.tr_business_save_post_v12('83000000-0000-4000-8000-000000000101','86000000-0000-4000-8000-000000000101','Special','Lunch special','Test lunch',now()-interval '1 hour',now()+interval '1 hour',true,false,0);
 perform public.tr_business_save_post_v12('83000000-0000-4000-8000-000000000101','86000000-0000-4000-8000-000000000102','Event','Future','Future event',now()+interval '1 hour',now()+interval '2 hours',false,false,0);
 perform public.tr_business_save_post_v12('83000000-0000-4000-8000-000000000101','86000000-0000-4000-8000-000000000103','Special','Expired','Expired deal',now()-interval '2 hours',now()-interval '1 hour',false,false,0);
 perform public.tr_business_save_post_v12('83000000-0000-4000-8000-000000000101','86000000-0000-4000-8000-000000000104','Team spotlight','Archived','Hidden employee post',now()-interval '1 hour',now()+interval '1 hour',false,true,0);
 v:=public.tr_business_workspace_v12('83000000-0000-4000-8000-000000000101');
 if jsonb_array_length(v->'posts')<>4 or v->'profile'->>'bio'<>'Fresh local food' then raise exception 'Changes did not persist';end if;
 begin perform public.tr_business_save_post_v12('83000000-0000-4000-8000-000000000101','86000000-0000-4000-8000-000000000101','Special','Duplicate','Duplicate',now()-interval '1 hour',now()+interval '1 hour',true,false,0);raise exception 'Duplicate post accepted';exception when serialization_failure then null;end;
 begin perform bio from tr_business_v12.storefronts;raise exception 'Direct table access';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000102"}',true);
do $$begin
 begin perform public.tr_business_workspace_v12('83000000-0000-4000-8000-000000000101');raise exception 'Other owner read workspace';exception when insufficient_privilege then null;end;
 begin perform public.tr_business_save_profile_v12('83000000-0000-4000-8000-000000000101','Other account','#295848',true,2);raise exception 'Other owner saved';exception when insufficient_privilege then null;end;
 begin perform public.tr_business_save_post_v12('83000000-0000-4000-8000-000000000101','86000000-0000-4000-8000-000000000101','Special','Overwrite','Overwrite',now()-interval '1 hour',now()+interval '1 hour',true,false,1);raise exception 'Foreign post edit';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$declare v jsonb;begin
 v:=public.tr_business_guest_storefront_v12('83000000-0000-4000-8000-000000000101');
 if v->>'bio'<>'Fresh local food' or jsonb_array_length(v->'posts')<>1 or v->'posts'->0->>'title'<>'Lunch special' or v?'revision' or (v->'posts'->0)?'revision' then raise exception 'Guest content leaked or missing';end if;
 begin perform public.tr_business_workspace_v12('83000000-0000-4000-8000-000000000101');raise exception 'Anonymous owner workspace';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin
 perform public.tr_business_save_post_v12('83000000-0000-4000-8000-000000000101','86000000-0000-4000-8000-000000000101','Special','Lunch special','Test lunch',now()-interval '1 hour',now()+interval '1 hour',true,true,1);
 if jsonb_array_length(public.tr_business_guest_storefront_v12('83000000-0000-4000-8000-000000000101')->'posts')<>0 then raise exception 'Archive still public';end if;
 if not public.tr_business_revoke_sessions_v12('83000000-0000-4000-8000-000000000101') then raise exception 'Revocation failed';end if;
 begin perform public.tr_business_save_profile_v12('83000000-0000-4000-8000-000000000101','Revoked','#295848',true,2);raise exception 'Revoked session saved';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role service_role;
update tr_business_v12.accounts set access_until=now()-interval '1 hour' where restaurant_id='83000000-0000-4000-8000-000000000101';
reset role;
set local role anon;
do $$begin if public.tr_business_guest_storefront_v12('83000000-0000-4000-8000-000000000101') is not null then raise exception 'Expired storefront public';end if;end$$;
reset role;
select 'persistent business storefront staging checks passed' as result;
rollback;
