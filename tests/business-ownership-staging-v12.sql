-- Run against staging only: all synthetic rows are rolled back.
begin;
insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,raw_app_meta_data,is_anonymous) values
('82000000-0000-4000-8000-000000000101','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-101@example.invalid',now(),'{"tr_account_type":"business"}',false),
('82000000-0000-4000-8000-000000000102','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-102@example.invalid',now(),'{"tr_account_type":"business"}',false),
('82000000-0000-4000-8000-000000000103','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-103@example.invalid',now(),'{}',false);
insert into public.restaurants(id,name) values ('83000000-0000-4000-8000-000000000101','Business fixture one'),('83000000-0000-4000-8000-000000000102','Business fixture two');
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at) values ('84000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000101','totp','verified',now(),now()),('84000000-0000-4000-8000-000000000102','82000000-0000-4000-8000-000000000102','totp','verified',now(),now());
insert into auth.sessions(id,user_id,created_at,updated_at,aal) values ('85000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000101',now(),now(),'aal2'),('85000000-0000-4000-8000-000000000102','82000000-0000-4000-8000-000000000102',now(),now(),'aal2');
-- Privileged synthetic fixtures only; service intake grants are revoked by the later claim-intake migration.
insert into tr_business_v12.claims(restaurant_id,account_id) values
 ('83000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000101'),
 ('83000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000102'),
 ('83000000-0000-4000-8000-000000000102','82000000-0000-4000-8000-000000000103');
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin
 if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'Pending claim allowed';end if;
 begin perform tr_business_v12.approve_claim(gen_random_uuid(),'forged');raise exception 'Client approved claim';exception when insufficient_privilege then null;end;
 begin perform account_id from tr_business_v12.accounts;raise exception 'Client read private accounts';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role service_role;
do $$declare first_id uuid;other_id uuid;duplicate_id uuid;regular_id uuid;begin
 select id into first_id from tr_business_v12.claims where restaurant_id='83000000-0000-4000-8000-000000000101' and account_id='82000000-0000-4000-8000-000000000101';
 perform tr_business_v12.approve_claim(first_id,'fixture-verified');
 select id into other_id from tr_business_v12.claims where restaurant_id='83000000-0000-4000-8000-000000000101' and account_id='82000000-0000-4000-8000-000000000102';
 begin perform tr_business_v12.approve_claim(other_id,'fixture-conflict');raise exception 'Duplicate location approved';exception when unique_violation then null;end;
 select id into regular_id from tr_business_v12.claims where account_id='82000000-0000-4000-8000-000000000103';
 begin perform tr_business_v12.approve_claim(regular_id,'fixture-regular');raise exception 'Personal account approved';exception when insufficient_privilege then null;end;
end$$;
reset role;
-- After the first claim is approved, simulate a privileged duplicate-claim fixture.
insert into tr_business_v12.claims(restaurant_id,account_id) values('83000000-0000-4000-8000-000000000102','82000000-0000-4000-8000-000000000101');
set local role service_role;
do $$declare duplicate_id uuid;begin
 select id into duplicate_id from tr_business_v12.claims where restaurant_id='83000000-0000-4000-8000-000000000102' and account_id='82000000-0000-4000-8000-000000000101';
 begin perform tr_business_v12.approve_claim(duplicate_id,'fixture-conflict');raise exception 'Duplicate account approved';exception when unique_violation then null;end;
end$$;
reset role;
set local role authenticated;
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'subscription_required' then raise exception 'Verified unpaid account access not separated';end if;
 begin update tr_business_v12.accounts set access_until=now()+interval '1 day';raise exception 'Client modified entitlement';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role service_role;
update tr_business_v12.accounts set access_kind='tester',access_until=now()+interval '1 hour' where restaurant_id='83000000-0000-4000-8000-000000000101';
reset role;
set local role authenticated;
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'active' then raise exception 'Active verified tester blocked';end if;if public.tr_business_access_v12('83000000-0000-4000-8000-000000000102')<>'denied' then raise exception 'Cross-location access';end if;end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000102"}',true);
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' or public.tr_business_revoke_sessions_v12('83000000-0000-4000-8000-000000000101') then raise exception 'Foreign access or revocation allowed';end if;end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'MFA bypass';end if;end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"not-a-uuid"}',true);
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'Malformed session allowed';end if;end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000102"}',true);
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'Foreign session allowed';end if;end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin if not public.tr_business_revoke_sessions_v12('83000000-0000-4000-8000-000000000101') then raise exception 'Owner revocation failed';end if;if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'Revoked login still active';end if;end$$;
reset role;
insert into auth.sessions(id,user_id,created_at,updated_at,aal) values ('85000000-0000-4000-8000-000000000103','82000000-0000-4000-8000-000000000101',clock_timestamp()+interval '1 second',clock_timestamp(),'aal2');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000103"}',true);
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'active' then raise exception 'Fresh MFA session denied';end if;end$$;
reset role;
set local role service_role;
update tr_business_v12.accounts set access_until=now()-interval '1 second' where restaurant_id='83000000-0000-4000-8000-000000000101';
reset role;
set local role authenticated;
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'subscription_required' then raise exception 'Expired plan granted';end if;end$$;
reset role;
set local role service_role;
update tr_business_v12.accounts set access_until=now()+interval '1 hour', suspended=true where restaurant_id='83000000-0000-4000-8000-000000000101';
reset role;
set local role authenticated;
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'Suspended account granted';end if;end$$;
reset role;
set local role service_role;
update tr_business_v12.accounts set suspended=false where restaurant_id='83000000-0000-4000-8000-000000000101';
reset role;
update auth.sessions set not_after=now()-interval '1 second' where id='85000000-0000-4000-8000-000000000103';
set local role authenticated;
do $$begin if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'Expired auth session granted';end if;end$$;
reset role;
set local role anon;
do $$begin begin perform public.tr_business_access_v12('83000000-0000-4000-8000-000000000101');raise exception 'Anon access accepted';exception when insufficient_privilege then null;end;end$$;
reset role;
select 'business ownership staging checks passed' as result;
rollback;
