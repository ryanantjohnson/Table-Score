-- Run against staging only: all synthetic rows are rolled back.
begin;
insert into auth.users(id,instance_id,aud,role,email,email_confirmed_at,raw_app_meta_data,is_anonymous) values
('82000000-0000-4000-8000-000000000101','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-101@example.invalid',now(),'{"tr_account_type":"business"}',false),
('82000000-0000-4000-8000-000000000102','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-102@example.invalid',now(),'{"tr_account_type":"business"}',false),
('82000000-0000-4000-8000-000000000103','00000000-0000-0000-0000-000000000000','authenticated','authenticated','business-test-103@example.invalid',now(),'{}',false);
insert into public.restaurants(id,name) values ('83000000-0000-4000-8000-000000000101','Business fixture one'),('83000000-0000-4000-8000-000000000102','Business fixture two');
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at) values ('84000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000101','totp','verified',now(),now()),('84000000-0000-4000-8000-000000000102','82000000-0000-4000-8000-000000000102','totp','verified',now(),now());
insert into auth.sessions(id,user_id,created_at,updated_at,aal) values ('85000000-0000-4000-8000-000000000101','82000000-0000-4000-8000-000000000101',now(),now(),'aal2'),('85000000-0000-4000-8000-000000000102','82000000-0000-4000-8000-000000000102',now(),now(),'aal2');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal1","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin
 if public.tr_business_request_claim_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'MFA bypass';end if;
 if public.tr_business_claim_status_v12()->>'state'<>'denied' then raise exception 'Status MFA bypass';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000103","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin if public.tr_business_request_claim_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'Personal or mismatched session allowed';end if;end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin
 if public.tr_business_claim_status_v12()->>'state'<>'not_started' then raise exception 'Wrong initial status';end if;
 if public.tr_business_request_claim_v12(gen_random_uuid())<>'location_unavailable' then raise exception 'Noncanonical location accepted';end if;
 if public.tr_business_request_claim_v12('83000000-0000-4000-8000-000000000101')<>'pending' then raise exception 'Intake failed';end if;
 if public.tr_business_request_claim_v12('83000000-0000-4000-8000-000000000101')<>'pending' then raise exception 'Idempotency failed';end if;
 if public.tr_business_request_claim_v12('83000000-0000-4000-8000-000000000102')<>'pending_elsewhere' then raise exception 'Multiple pending requests allowed';end if;
 if public.tr_business_claim_status_v12()->>'state'<>'pending' then raise exception 'Wrong pending status';end if;
 if public.tr_business_access_v12('83000000-0000-4000-8000-000000000101')<>'denied' then raise exception 'Pending claim unlocked access';end if;
 begin perform tr_business_v12.deny_claim(gen_random_uuid(),'forged');raise exception 'Client denied claim';exception when insufficient_privilege then null;end;
 begin perform tr_business_v12.approve_claim(gen_random_uuid(),'forged');raise exception 'Client approved claim';exception when insufficient_privilege then null;end;
 begin perform review_case from tr_business_v12.claims;raise exception 'Private claims exposed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000102","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000102"}',true);
do $$begin
 if public.tr_business_claim_status_v12()->>'state'<>'not_started' then raise exception 'Other claim exposed';end if;
 if public.tr_business_request_claim_v12('83000000-0000-4000-8000-000000000101')<>'pending' then raise exception 'Conflicting claim should be privately reviewed';end if;
end$$;
reset role;
set local role service_role;
do $$declare first_id uuid;other_id uuid;begin
 if (select count(*) from tr_business_v12.claims where account_id='82000000-0000-4000-8000-000000000101')<>1 then raise exception 'Duplicate intake';end if;
 select id into first_id from tr_business_v12.claims where account_id='82000000-0000-4000-8000-000000000101';
 select id into other_id from tr_business_v12.claims where account_id='82000000-0000-4000-8000-000000000102';
 perform tr_business_v12.approve_claim(first_id,'fixture-approved');
 begin perform tr_business_v12.approve_claim(other_id,'fixture-conflict');raise exception 'Duplicate owner approved';exception when unique_violation then null;end;
 if not tr_business_v12.deny_claim(other_id,'fixture-denied') then raise exception 'Review denial failed';end if;
 if tr_business_v12.deny_claim(other_id,'fixture-repeat') then raise exception 'Repeated denial changed state';end if;
 if (select count(*) from tr_business_v12.activity where event='claim_requested')<>2 then raise exception 'Request audit duplicated';end if;
 if (select count(*) from tr_business_v12.activity where event='claim_denied')<>1 then raise exception 'Denial audit duplicated';end if;
end$$;
reset role;
set local role authenticated;
do $$begin
 if public.tr_business_claim_status_v12()->>'state'<>'denied' then raise exception 'Wrong denied state';end if;
 if public.tr_business_claim_status_v12() ? 'review_case' then raise exception 'Review case leaked';end if;
 if public.tr_business_request_claim_v12('83000000-0000-4000-8000-000000000102')<>'retry_later' then raise exception 'Retry cooldown missing';end if;
end$$;
select set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2","session_id":"85000000-0000-4000-8000-000000000101"}',true);
do $$begin
 if public.tr_business_claim_status_v12()->>'state'<>'approved' or public.tr_business_claim_status_v12()->>'access'<>'subscription_required' then raise exception 'Approval and subscription not separate';end if;
 if public.tr_business_request_claim_v12('83000000-0000-4000-8000-000000000102')<>'already_linked' then raise exception 'Another location accepted';end if;
 if not public.tr_business_revoke_sessions_v12('83000000-0000-4000-8000-000000000101') then raise exception 'Session revocation failed';end if;
 if public.tr_business_claim_status_v12() ? 'restaurant_id' then raise exception 'Revoked session revealed location';end if;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform public.tr_business_claim_status_v12();raise exception 'Anonymous status allowed';exception when insufficient_privilege then null;end;
 begin perform public.tr_business_request_claim_v12(gen_random_uuid());raise exception 'Anonymous intake allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
select 'business claim intake staging checks passed' as result;
rollback;
