-- TableRec-Staging only: hard, fail-closed monthly cap; default paused.
-- Never use this to reset or replace production's existing ledger.
begin;
create table public.happy_hour_provider_control_v12(
 singleton boolean primary key default true check(singleton),
 paused boolean not null default true,
 monthly_cap integer not null default 150 check(monthly_cap between 0 and 150)
);
insert into public.happy_hour_provider_control_v12(singleton,paused,monthly_cap) values(true,true,150);
create table public.happy_hour_provider_usage_v12(
 month_start date primary key check(extract(day from month_start)=1),
 request_count integer not null check(request_count between 0 and 150)
);
alter table public.happy_hour_provider_control_v12 enable row level security;
alter table public.happy_hour_provider_usage_v12 enable row level security;
revoke all on public.happy_hour_provider_control_v12,public.happy_hour_provider_usage_v12 from public,anon,authenticated;
grant select,insert,update,delete on public.happy_hour_provider_control_v12,public.happy_hour_provider_usage_v12 to service_role;
create function public.reserve_happy_staging_monthly_request() returns boolean
language plpgsql security invoker set search_path=''
as $$
declare cfg public.happy_hour_provider_control_v12%rowtype; m date:=date_trunc('month',now() at time zone 'UTC')::date; n integer;
begin
 -- Pause and quota reservations serialize through a single control row.
 select * into cfg from public.happy_hour_provider_control_v12 where singleton for update;
 if not found or cfg.paused or cfg.monthly_cap<1 then return false; end if;
 insert into public.happy_hour_provider_usage_v12(month_start,request_count) values(m,1)
 on conflict(month_start) do update set request_count=public.happy_hour_provider_usage_v12.request_count+1
 where public.happy_hour_provider_usage_v12.request_count<cfg.monthly_cap;
 get diagnostics n=row_count;return n=1;
end;
$$;
revoke all on function public.reserve_happy_staging_monthly_request() from public,anon,authenticated;
grant execute on function public.reserve_happy_staging_monthly_request() to service_role;
commit;
