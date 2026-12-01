-- Applied 2026-11-30; requires existing happy_staging_monthly_budget.
begin;
create table if not exists public.happy_staging_control (id boolean primary key default true check(id), enabled boolean not null default true);
alter table public.happy_staging_control enable row level security;
revoke all on public.happy_staging_control from public,anon,authenticated,service_role;
grant select,update on public.happy_staging_control to service_role;
insert into public.happy_staging_control values(true,true) on conflict(id) do nothing;
create or replace function public.reserve_happy_staging_monthly_request() returns boolean language plpgsql security invoker set search_path='' as $function$ declare n integer; active boolean; begin select enabled into active from public.happy_staging_control where id=true for share; if active is distinct from true then return false; end if; insert into public.happy_staging_monthly_budget as e (month_start,request_count) values (date_trunc('month',now() at time zone 'UTC')::date,1) on conflict (month_start) do update set request_count=e.request_count+1 where e.request_count<1000 returning request_count into n; return n is not null; end; $function$;
revoke all on function public.reserve_happy_staging_monthly_request() from public,anon,authenticated;
grant execute on function public.reserve_happy_staging_monthly_request() to service_role;
commit;
-- Administrative stop: update public.happy_staging_control set enabled=false where id=true;
-- Already reserved or in-flight requests may finish.
