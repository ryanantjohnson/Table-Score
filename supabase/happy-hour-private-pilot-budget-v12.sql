-- Private, explicitly limited Happy Hour pilot. Do not reset the counter
-- automatically or enlarge the existing shared monthly allowance.
begin;
create table public.happy_hour_private_pilot_budget_v12 (
 singleton boolean primary key default true check(singleton),
 reserved integer not null default 0 check(reserved between 0 and 30)
);
insert into public.happy_hour_private_pilot_budget_v12(singleton,reserved) values(true,0);
alter table public.happy_hour_private_pilot_budget_v12 enable row level security;
revoke all on public.happy_hour_private_pilot_budget_v12 from public,anon,authenticated;
grant select,update on public.happy_hour_private_pilot_budget_v12 to service_role;
create table public.happy_hour_private_pilot_cells_v12 (
 cell text primary key, reserved_at timestamptz not null default now()
);
alter table public.happy_hour_private_pilot_cells_v12 enable row level security;
revoke all on public.happy_hour_private_pilot_cells_v12 from public,anon,authenticated;
grant select,insert,update on public.happy_hour_private_pilot_cells_v12 to service_role;
create function public.reserve_happy_private_pilot_request_v12(p_user_id uuid,p_cell text)
returns boolean
language plpgsql security invoker set search_path=''
as $$
declare n integer;
begin
 if p_cell is null or p_cell !~ '^-?[0-9]{1,4}:-?[0-9]{1,4}$' or p_user_id is null or not exists(select 1 from public.founder_control_access where user_id=p_user_id) then return false; end if;
 -- Lock the single pilot row across all edge workers. No rolling reset.
 select reserved into n from public.happy_hour_private_pilot_budget_v12 where singleton for update;
 if not found or n>=30 then return false; end if;
 if exists(select 1 from public.happy_hour_private_pilot_cells_v12 where cell=p_cell and reserved_at>now()-interval '24 hours') then return false; end if;
 -- The existing function atomically enforces owner pause and the 1,000 monthly ceiling.
 if public.reserve_happy_staging_monthly_request() is distinct from true then return false; end if;
 insert into public.happy_hour_private_pilot_cells_v12(cell) values(p_cell) on conflict(cell) do update set reserved_at=now();
 update public.happy_hour_private_pilot_budget_v12 set reserved=reserved+1 where singleton;
 return true;
end;
$$;
revoke all on function public.reserve_happy_private_pilot_request_v12(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_happy_private_pilot_request_v12(uuid,text) to service_role;
grant select (user_id) on public.founder_control_access to service_role;
commit;

