begin;
insert into auth.users(id,instance_id,aud,role,is_anonymous) values ('82000000-0000-4000-8000-000000000028','00000000-0000-0000-0000-000000000000','authenticated','authenticated',false),('82000000-0000-4000-8000-000000000029','00000000-0000-0000-0000-000000000000','authenticated','authenticated',true);
insert into public.pro_access_grants(user_id,source,expires_at) values ('82000000-0000-4000-8000-000000000028','tester',now()+interval '1 hour');
set local role service_role;
do $$ declare u uuid:='82000000-0000-4000-8000-000000000028'; g uuid:='82000000-0000-4000-8000-000000000029'; a uuid:='82000000-0000-4000-8000-000000000030'; b uuid:='82000000-0000-4000-8000-000000000031';e text:='tablerec-staging-fixture'; begin
if public.resolve_pro_webhook_users_v12(array[u,g])<>array[u] then raise exception 'User resolution failed';end if;
if public.claim_pro_webhook_v12(e,a)<>'claimed' or public.claim_pro_webhook_v12(e,b)<>'busy' then raise exception 'Claim failed';end if;
if not public.retry_pro_webhook_v12(e,a) or public.claim_pro_webhook_v12(e,b)<>'claimed' then raise exception 'Retry failed';end if;
if public.finish_pro_webhook_v12(e,a) or not public.finish_pro_webhook_v12(e,b) or public.claim_pro_webhook_v12(e,a)<>'duplicate' then raise exception 'Duplicate or lease failed';end if;
if not public.sync_pro_subscription_v12(u,now()-interval '5 seconds',now()+interval '30 days') then raise exception 'Grant failed';end if;
if not exists(select 1 from public.pro_subscription_state where user_id=u and access_until=now()+interval '6 hours'-interval '5 seconds') then raise exception 'Lease failed';end if;
if not public.sync_pro_subscription_v12(u,now()-interval '1 second',null) then raise exception 'Refund failed';end if;
if public.sync_pro_subscription_v12(u,now()-interval '3 seconds',now()+interval '30 days') then raise exception 'Stale write allowed';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000028',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000028","role":"authenticated","is_anonymous":false}',true);
do $$ begin
if not public.has_tablerec_pro() or public.get_my_pro_access_v12()->>'source'<>'tester' then raise exception 'Independent tester grant lost';end if;
begin perform public.claim_pro_webhook_v12('fake','82000000-0000-4000-8000-000000000030');raise exception 'Client claim allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000029',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000029","role":"authenticated","is_anonymous":true}',true);
do $$ begin if public.has_tablerec_pro() then raise exception 'Guest had Pro';end if;end$$;
select 'PASS: user identity, claim/duplicate/retry, subscription lease, refund, stale guard, tester independence, guest denied' as payments;
rollback;
