-- Execute only in TableRec-Staging after loading the Dec 22 catalog.
-- The synthetic tester is rolled back; the reviewed Phoenix catalog venue remains.
begin;
insert into auth.users(id,instance_id,aud,role) values ('82000000-0000-4000-8000-000000000022','00000000-0000-0000-0000-000000000000','authenticated','authenticated');
insert into public.pro_access_grants(user_id,source,expires_at) values ('82000000-0000-4000-8000-000000000022','tester',now()+interval '1 hour');
set local role authenticated;
select set_config('request.jwt.claim.sub','82000000-0000-4000-8000-000000000022',true),set_config('request.jwt.claims','{"sub":"82000000-0000-4000-8000-000000000022","role":"authenticated","is_anonymous":false}',true);
do $$ begin
 if not exists(select 1 from public.nearby_happy_hours(33.4484,-112.074,35) where offer->>'id'='north-italia-phoenix-arcadia') then raise exception 'Phoenix listing missing'; end if;
 if exists(select 1 from public.nearby_happy_hours(30.2672,-97.7431,35) where offer->>'id'='north-italia-phoenix-arcadia') then raise exception 'Incorrect location filtering'; end if;
end $$;
rollback;
