
begin;
insert into auth.users(id,instance_id,aud,role,is_anonymous) values ('82000000-0000-4000-8000-000000000032','00000000-0000-0000-0000-000000000000','authenticated','authenticated',false);
set local role service_role;
select public.sync_pro_subscription_v12('82000000-0000-4000-8000-000000000032',now()-interval '5 seconds',now()+interval '30 days');
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000032',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000032","role":"authenticated","is_anonymous":false}',true);
do $$ begin if not public.has_tablerec_pro() or public.get_my_pro_access_v12()->>'source'<>'subscription' then raise exception 'Paid access failed';end if;end$$;
set local role service_role;
select public.sync_pro_subscription_v12('82000000-0000-4000-8000-000000000032',now()-interval '1 second',null);
set local role authenticated;
do $$ begin if public.has_tablerec_pro() or public.get_my_pro_access_v12()->>'source'<>'free' then raise exception 'Paid revocation failed';end if;end$$;
select 'PASS: staged paid membership grants and revokes' as result;
rollback;
