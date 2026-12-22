-- Isolated Run It website lookup control for the live 1.1 backend.
-- Does not change the legacy search functions, Pro or location budgets.
begin;
create schema run_it_website_private;
revoke all on schema run_it_website_private from public,anon,authenticated;
grant usage on schema run_it_website_private to service_role;
create table run_it_website_private.control(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 monthly_cap integer not null default 100 check(monthly_cap between 0 and 100)
);
insert into run_it_website_private.control(singleton) values(true);
create table run_it_website_private.usage(
 month_start date primary key check(extract(day from month_start)=1),
 attempts integer not null check(attempts between 0 and 100)
);
alter table run_it_website_private.control enable row level security;
alter table run_it_website_private.usage enable row level security;
revoke all on all tables in schema run_it_website_private from public,anon,authenticated;
grant select, update on run_it_website_private.control to service_role;
grant select, insert, update on run_it_website_private.usage to service_role;
create function public.reserve_run_it_website_live_lookup(p_user_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 cfg run_it_website_private.control%rowtype;
 m date:=date_trunc('month',now() at time zone 'UTC')::date;
 n integer;
 permitted boolean;
begin
 if p_user_id is null then return false; end if;
 select * into cfg from run_it_website_private.control where singleton for update;
 if not found or not cfg.enabled or cfg.monthly_cap<1 then return false; end if;
 if coalesce((select u.attempts from run_it_website_private.usage u where u.month_start=m),0)>=cfg.monthly_cap then return false; end if;
 select r.allowed into permitted from public.consume_edge_rate_limit(
   'run-it-website-live',md5('run-it-website-live:'||p_user_id::text),10,3600) r;
 if permitted is distinct from true then return false; end if;
 insert into run_it_website_private.usage as u(month_start,attempts) values(m,1)
 on conflict(month_start) do update set attempts=u.attempts+1 where u.attempts<cfg.monthly_cap;
 get diagnostics n=row_count;
 return n=1;
end;
$$;
revoke all on function public.reserve_run_it_website_live_lookup(uuid) from public,anon,authenticated;
grant execute on function public.reserve_run_it_website_live_lookup(uuid) to service_role;
commit;
